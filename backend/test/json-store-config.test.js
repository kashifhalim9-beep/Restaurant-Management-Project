const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const test = require('node:test');

const backendDirectory = path.resolve(__dirname, '..');
const relativeDataDirectory = `.test-data-${randomUUID()}`;
const resolvedDataDirectory = path.join(backendDirectory, relativeDataDirectory);
process.env.RMS_DATA_DIR = relativeDataDirectory;
process.env.RMS_INITIAL_ADMIN_SETUP_KEY = 'test-json-store-setup-key-123456789';
process.env.JWT_SECRET = 'test-json-store-jwt-secret-12345678901';
process.env.NODE_ENV = 'test';

const store = require('../src/services/json-store');
const { start } = require('../server');

async function request(baseUrl, route, { method = 'GET', body, token } = {}) {
  const response = await fetch(`${baseUrl}/api${route}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  return { status: response.status, body: await response.json() };
}

test('rejects an unresolved Promise value before creating a data directory', () => {
  const result = spawnSync(process.execPath, ['-e', "require('./src/services/json-store')"], {
    cwd: backendDirectory,
    encoding: 'utf8',
    env: { ...process.env, RMS_DATA_DIR: '[object Promise]' },
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /RMS_DATA_DIR cannot be "\[object Promise\]"/);
  assert.equal(result.stdout, '');
});

test('uses backend-relative JSON storage for registration and role logins across restart', async (t) => {
  let server = await start(0, { seedDemoAccounts: false });
  t.after(async () => {
    if (server?.listening) {
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
    await fs.rm(resolvedDataDirectory, { recursive: true, force: true });
  });

  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const setup = await request(baseUrl, '/auth/setup', {
    method: 'POST',
    body: {
      setupKey: process.env.RMS_INITIAL_ADMIN_SETUP_KEY,
      name: 'JSON Store Admin',
      email: 'json-admin@example.test',
      password: 'secure-admin-password-123',
    },
  });
  assert.equal(setup.status, 201);

  const staff = await request(baseUrl, '/users', {
    method: 'POST',
    token: setup.body.data.token,
    body: {
      name: 'JSON Store Waiter',
      email: 'json-waiter@example.test',
      role: 'waiter',
      password: 'secure-staff-password-123',
    },
  });
  assert.equal(staff.status, 201);

  const customerRegistration = await request(baseUrl, '/auth/register-customer', {
    method: 'POST',
    body: {
      name: 'JSON Store Customer',
      email: 'json-customer@example.test',
      password: 'customer-password-123',
    },
  });
  assert.equal(customerRegistration.status, 201);

  const usersFile = path.join(resolvedDataDirectory, 'users.json');
  const savedUsers = JSON.parse(await fs.readFile(usersFile, 'utf8'));
  assert.equal(savedUsers.length, 3);
  assert.ok(savedUsers.every((user) => user.passwordHash.startsWith('$2')));

  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  server = await start(0, { seedDemoAccounts: false });
  const restartedBaseUrl = `http://127.0.0.1:${server.address().port}`;

  for (const [email, role, password] of [
    ['json-admin@example.test', 'admin', 'secure-admin-password-123'],
    ['json-waiter@example.test', 'waiter', 'secure-staff-password-123'],
    ['json-customer@example.test', 'customer', 'customer-password-123'],
  ]) {
    const login = await request(restartedBaseUrl, '/auth/login', {
      method: 'POST',
      body: { email, role, password },
    });
    assert.equal(login.status, 200, `${role} should authenticate after restart`);
    assert.equal(login.body.data.user.role, role);
    assert.equal('passwordHash' in login.body.data.user, false);
  }
});
