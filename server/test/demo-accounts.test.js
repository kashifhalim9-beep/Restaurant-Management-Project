const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

process.env.JWT_SECRET = 'test-demo-jwt-secret-12345678901234567890';

const demoAccounts = [
  { role: 'admin', email: 'admin@rms.local' },
  { role: 'manager', email: 'manager@rms.local' },
  { role: 'waiter', email: 'waiter@rms.local' },
  { role: 'kitchen', email: 'kitchen@rms.local' },
  { role: 'cashier', email: 'cashier@rms.local' },
];
const temporaryPassword = 'RmsDemo!2345';

async function request(baseUrl, route, body) {
  const response = await fetch(`${baseUrl}/api${route}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

test('provisions and authenticates all five demo staff roles without exposing hashes', async (t) => {
  const dataDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'rms-demo-accounts-'));
  process.env.RMS_DATA_DIR = dataDirectory;
  const store = require('../src/services/json-store');
  const { start } = require('../server');
  const server = await start(0);
  t.after(async () => {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await fs.rm(dataDirectory, { recursive: true, force: true });
  });

  const users = await store.list('users');
  assert.equal(users.length, demoAccounts.length);
  assert.ok(users.every((user) => user.active && user.systemDemo));
  assert.ok(users.every((user) => user.passwordHash.startsWith('$2')));

  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  for (const { role, email } of demoAccounts) {
    const login = await request(baseUrl, '/auth/login', { email, password: temporaryPassword, role });
    assert.equal(login.status, 200, `${role} should authenticate`);
    assert.equal(login.body.data.user.role, role);
    assert.equal(login.body.data.user.accountType, role === 'admin' ? 'admin' : 'staff');
    assert.equal('passwordHash' in login.body.data.user, false);
    assert.equal('password' in login.body.data.user, false);

    if (role === 'admin') {
      const usersResponse = await fetch(`${baseUrl}/api/users`, {
        headers: { Authorization: `Bearer ${login.body.data.token}` },
      });
      const publicUsers = await usersResponse.json();
      assert.equal(usersResponse.status, 200);
      assert.ok(publicUsers.data.every((user) => !('passwordHash' in user) && !('password' in user)));
    }
  }

  await require('../src/routes').seedDemoStaffAccounts();
  assert.equal((await store.list('users')).length, demoAccounts.length);
});
