const assert = require('node:assert/strict');
const bcrypt = require('bcrypt');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const jwt = require('jsonwebtoken');

const dataDirectoryPromise = fs.mkdtemp(path.join(os.tmpdir(), 'rms-user-accounts-'));
process.env.RMS_DATA_DIR = '';
process.env.RMS_INITIAL_ADMIN_SETUP_KEY = 'test-only-setup-key-12345678901234567890';
process.env.JWT_SECRET = 'test-only-jwt-secret-12345678901234567890';

const roles = [
  ['admin', 'admin@rms.local'],
  ['manager', 'manager@rms.local'],
  ['waiter', 'waiter@rms.local'],
  ['kitchen', 'kitchen@rms.local'],
  ['cashier', 'cashier@rms.local'],
  ['customer', 'customer@rms.local'],
];

async function request(baseUrl, route, { method = 'GET', body, token } = {}) {
  const response = await fetch(`${baseUrl}/api${route}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { status: response.status, body: await response.json() };
}

test('migrates demo accounts and supports secure admin-managed account lifecycle', async (t) => {
  const dataDirectory = await dataDirectoryPromise;
  process.env.RMS_DATA_DIR = dataDirectory;
  const demoPasswordHash = await bcrypt.hash('RmsDemo!234', 4);
  const legacyUsers = roles.map(([role, email]) => ({
    id: `legacy-${role}`,
    name: `Legacy ${role}`,
    email,
    role,
    active: true,
    passwordHash: demoPasswordHash,
  }));
  await fs.writeFile(path.join(dataDirectory, 'users.json'), `${JSON.stringify(legacyUsers)}\n`);
  await fs.writeFile(path.join(dataDirectory, 'tables.json'), JSON.stringify([
    { id: 'legacy-table', assignedTo: 'legacy-waiter' },
  ]));
  await fs.writeFile(path.join(dataDirectory, 'menu-items.json'), JSON.stringify([
    { id: 'customer-item', name: 'Test dish', price: 10, taxRate: 0.1, available: true },
  ]));
  const legacyToken = jwt.sign({ sub: 'legacy-admin' }, process.env.JWT_SECRET, { expiresIn: '8h' });

  const store = require('../src/services/json-store');
  const { start } = require('../server');
  const server = await start(0, { seedDemoAccounts: false });
  t.after(async () => {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await fs.rm(dataDirectory, { recursive: true, force: true });
  });
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const legacyRows = await store.list('users');
  assert.ok(legacyRows.every((user) => !user.active && user.systemDemo));
  assert.ok(legacyRows.every((user) => !bcrypt.compareSync('RmsDemo!234', user.passwordHash)));
  assert.equal((await store.find('tables', 'legacy-table')).assignedTo, '');
  assert.ok(await store.find('migrations', 'legacy-demo-accounts-v1'));
  assert.equal((await request(baseUrl, '/auth/login', {
    method: 'POST',
    body: { email: 'admin@rms.local', password: 'RmsDemo!234', role: 'admin' },
  })).status, 401);

  assert.equal((await request(baseUrl, '/auth/setup', {
    method: 'POST',
    body: { setupKey: 'incorrect-setup-key', name: 'Owner Admin', email: 'admin@rms.local', password: 'secure-password-123' },
  })).status, 403);
  const initialAdmin = await request(baseUrl, '/auth/setup', {
    method: 'POST',
    body: { setupKey: process.env.RMS_INITIAL_ADMIN_SETUP_KEY, name: 'Owner Admin', email: 'ADMIN@RMS.LOCAL', password: 'secure-password-123' },
  });
  assert.equal(initialAdmin.status, 201);
  assert.equal(initialAdmin.body.data.user.id, 'legacy-admin');
  assert.equal(initialAdmin.body.data.user.accountType, 'admin');
  assert.equal('passwordHash' in initialAdmin.body.data.user, false);
  assert.ok(await store.find('migrations', 'initial-admin-setup-v1'));
  assert.equal((await request(baseUrl, '/auth/setup', {
    method: 'POST',
    body: { setupKey: process.env.RMS_INITIAL_ADMIN_SETUP_KEY, name: 'Second Admin', email: 'another-admin@example.com', password: 'secure-password-456' },
  })).status, 409);

  const adminToken = initialAdmin.body.data.token;
  assert.equal((await request(baseUrl, '/users', { token: legacyToken })).status, 401);
  const listedUsers = await request(baseUrl, '/users', { token: adminToken });
  assert.equal(listedUsers.status, 200);
  assert.ok(listedUsers.body.data.every((user) => !('passwordHash' in user)));
  const newManager = await request(baseUrl, '/users', {
    method: 'POST',
    token: adminToken,
    body: { name: 'Floor Manager', email: 'floor@example.com', role: 'manager', active: true, password: 'manager-password-123' },
  });
  assert.equal(newManager.status, 201);
  assert.equal((await store.find('users', newManager.body.data.id)).passwordHash.startsWith('$2'), true);

  const mismatch = await request(baseUrl, '/auth/login', {
    method: 'POST',
    body: { email: 'floor@example.com', password: 'manager-password-123', role: 'cashier' },
  });
  assert.equal(mismatch.status, 403);
  const managerLogin = await request(baseUrl, '/auth/login', {
    method: 'POST',
    body: { email: 'floor@example.com', password: 'manager-password-123', role: 'manager' },
  });
  assert.equal(managerLogin.status, 200);
  const managerToken = managerLogin.body.data.token;
  assert.equal((await request(baseUrl, '/users', { token: managerToken })).status, 403);
  assert.equal((await request(baseUrl, '/menu-items', { token: managerToken })).status, 200);

  for (const [role, email, permittedRoute] of [
    ['waiter', 'floor-waiter@example.com', '/tables'],
    ['kitchen', 'line-kitchen@example.com', '/orders'],
    ['cashier', 'front-cashier@example.com', '/invoices'],
  ]) {
    const account = await request(baseUrl, '/users', {
      method: 'POST',
      token: adminToken,
      body: { name: `Test ${role}`, email, role, active: true, password: `${role}-password-1234` },
    });
    assert.equal(account.status, 201);
    assert.equal(account.body.data.accountType, 'staff');
    assert.equal(account.body.data.staffRole, role);
    const login = await request(baseUrl, '/auth/login', {
      method: 'POST',
      body: { email, password: `${role}-password-1234`, role },
    });
    assert.equal(login.status, 200);
    assert.equal((await request(baseUrl, permittedRoute, { token: login.body.data.token })).status, 200);
    assert.equal((await request(baseUrl, '/users', { token: login.body.data.token })).status, 403);
  }

  const nameUpdate = await request(baseUrl, `/users/${newManager.body.data.id}`, {
    method: 'PUT',
    token: adminToken,
    body: { name: 'Updated Manager' },
  });
  assert.equal(nameUpdate.status, 200);
  assert.equal((await request(baseUrl, '/menu-items', { token: managerToken })).status, 401);
  assert.equal((await request(baseUrl, `/users/${newManager.body.data.id}`, {
    method: 'PUT',
    token: adminToken,
    body: { email: 'floor-reset@example.com', password: 'changed-manager-password-567' },
  })).status, 200);
  assert.equal((await request(baseUrl, '/auth/login', {
    method: 'POST',
    body: { email: 'floor@example.com', password: 'manager-password-123', role: 'manager' },
  })).status, 401);
  const oldStaffEmailLogin = await request(baseUrl, '/auth/login', {
    method: 'POST',
    body: { email: 'floor@example.com', password: 'changed-manager-password-567', role: 'manager' },
  });
  assert.equal(oldStaffEmailLogin.status, 401);
  const updatedManagerLogin = await request(baseUrl, '/auth/login', {
    method: 'POST',
    body: { email: 'floor-reset@example.com', password: 'changed-manager-password-567', role: 'manager' },
  });
  const updatedManagerToken = updatedManagerLogin.body.data.token;
  assert.equal((await request(baseUrl, '/auth/me', {
    method: 'PATCH',
    token: updatedManagerToken,
    body: { newPassword: 'new-manager-password-789' },
  })).status, 400);
  const changedManagerAccount = await request(baseUrl, '/auth/me', {
    method: 'PATCH',
    token: updatedManagerToken,
    body: {
      email: 'floor-updated@example.com',
      currentPassword: 'changed-manager-password-567',
      newPassword: 'new-manager-password-789',
    },
  });
  assert.equal(changedManagerAccount.status, 200);
  assert.equal(changedManagerAccount.body.data.user.email, 'floor-updated@example.com');
  assert.equal('passwordHash' in changedManagerAccount.body.data.user, false);
  assert.equal((await request(baseUrl, '/menu-items', { token: updatedManagerToken })).status, 401);
  assert.equal((await request(baseUrl, '/menu-items', { token: changedManagerAccount.body.data.token })).status, 200);
  assert.equal((await request(baseUrl, '/auth/login', {
    method: 'POST',
    body: { email: 'floor-updated@example.com', password: 'new-manager-password-789', role: 'manager' },
  })).status, 200);
  assert.equal((await request(baseUrl, '/auth/me', {
    method: 'PATCH',
    token: changedManagerAccount.body.data.token,
    body: { email: 'admin@rms.local' },
  })).status, 409);

  const customer = await request(baseUrl, '/users', {
    method: 'POST',
    token: adminToken,
    body: { name: 'Guest Account', email: 'guest@example.com', role: 'customer', active: true, password: 'customer-password-123' },
  });
  assert.equal(customer.status, 201);
  const customerLogin = await request(baseUrl, '/auth/login', {
    method: 'POST',
    body: { email: 'guest@example.com', password: 'customer-password-123', role: 'customer' },
  });
  assert.equal(customerLogin.status, 200);
  assert.equal((await request(baseUrl, '/menu-items', { token: customerLogin.body.data.token })).status, 200);
  assert.equal((await request(baseUrl, '/users', { token: customerLogin.body.data.token })).status, 403);

  const invalidCustomerRegistration = await request(baseUrl, '/auth/register-customer', {
    method: 'POST',
    body: { name: 'New Guest', email: 'new-guest@example.com', password: 'Guest123', role: 'admin' },
  });
  assert.equal(invalidCustomerRegistration.status, 400);
  assert.match(invalidCustomerRegistration.body.error.message, /unsupported field.*role/i);
  const missingPassword = await request(baseUrl, '/auth/register-customer', {
    method: 'POST',
    body: { name: 'New Guest', email: 'missing-password@example.com' },
  });
  assert.equal(missingPassword.status, 400);
  assert.match(missingPassword.body.error.message, /password.*string/i);
  const nullPassword = await request(baseUrl, '/auth/register-customer', {
    method: 'POST',
    body: { name: 'New Guest', email: 'null-password@example.com', password: null },
  });
  assert.equal(nullPassword.status, 400);
  assert.match(nullPassword.body.error.message, /password.*string/i);
  const shortPassword = await request(baseUrl, '/auth/register-customer', {
    method: 'POST',
    body: { name: 'New Guest', email: 'short-password@example.com', password: 'short7' },
  });
  assert.equal(shortPassword.status, 400);
  assert.match(shortPassword.body.error.message, /at least 8 characters/i);
  const registration = await request(baseUrl, '/auth/register-customer', {
    method: 'POST',
    body: { name: 'New Guest', email: 'new-guest@example.com', password: 'Guest123' },
  });
  assert.equal(registration.status, 201);
  assert.equal(registration.body.message, 'Customer account created successfully.');
  assert.equal(registration.body.data.user.role, 'customer');
  assert.equal(registration.body.data.user.accountType, 'customer');
  const registeredUser = await store.find('users', registration.body.data.user.id);
  assert.equal(registeredUser.passwordHash.startsWith('$2'), true);
  assert.equal(await bcrypt.compare('Guest123', registeredUser.passwordHash), true);
  assert.equal('passwordHash' in registration.body.data.user, false);
  const duplicateRegistration = await request(baseUrl, '/auth/register-customer', {
    method: 'POST',
    body: { name: 'Duplicate Guest', email: 'NEW-GUEST@example.com', password: 'Guest123' },
  });
  assert.equal(duplicateRegistration.status, 409);
  assert.match(duplicateRegistration.body.error.message, /already exists/i);
  const registeredLogin = await request(baseUrl, '/auth/login', {
    method: 'POST',
    body: { email: 'new-guest@example.com', password: 'Guest123', role: 'customer' },
  });
  assert.equal(registeredLogin.status, 200);
  assert.equal(registeredLogin.body.data.user.id, registration.body.data.user.id);

  const placedOrder = await request(baseUrl, '/customer/orders', {
    method: 'POST',
    token: registration.body.data.token,
    body: { items: [{ menuItemId: 'customer-item', quantity: 2 }], supplyStateCode: '29' },
  });
  assert.equal(placedOrder.status, 201);
  assert.equal(placedOrder.body.data.order.customerId, registration.body.data.user.id);
  assert.equal(placedOrder.body.data.order.total, 24);
  assert.equal(placedOrder.body.data.order.gstType, 'IGST');
  assert.equal(placedOrder.body.data.order.igst, 2);
  assert.equal(placedOrder.body.data.invoice.gstBreakdown[0].taxableValue, 20);
  const customerOrders = await request(baseUrl, '/customer/orders', { token: registration.body.data.token });
  assert.equal(customerOrders.body.data.orders.length, 1);
  assert.equal(customerOrders.body.data.invoices.length, 1);
  assert.equal((await request(baseUrl, '/customer/orders', { token: customerLogin.body.data.token })).body.data.orders.length, 0);
  assert.equal((await request(baseUrl, '/orders', { token: registration.body.data.token })).status, 403);
  assert.equal((await request(baseUrl, `/customer/invoices/${placedOrder.body.data.invoice.id}/payments`, {
    method: 'POST',
    token: customerLogin.body.data.token,
    body: { method: 'card' },
  })).status, 404);
  const customerPayment = await request(baseUrl, `/customer/invoices/${placedOrder.body.data.invoice.id}/payments`, {
    method: 'POST',
    token: registration.body.data.token,
    body: { method: 'upi' },
  });
  assert.equal(customerPayment.status, 201);
  assert.equal(customerPayment.body.data.payment.method, 'upi');
  assert.equal(customerPayment.body.data.payment.demo, true);
  assert.equal(customerPayment.body.data.invoice.status, 'paid');
  assert.match(customerPayment.body.message, /No money was transferred/);
  for (const method of ['cash', 'qr_code', 'debit_card', 'credit_card', 'net_banking']) {
    const newOrder = await request(baseUrl, '/customer/orders', {
      method: 'POST',
      token: registration.body.data.token,
      body: { items: [{ menuItemId: 'customer-item', quantity: 1 }] },
    });
    const payment = await request(baseUrl, `/customer/invoices/${newOrder.body.data.invoice.id}/payments`, {
      method: 'POST',
      token: registration.body.data.token,
      body: { method },
    });
    assert.equal(payment.status, 201, `${method} should be accepted`);
    assert.equal(payment.body.data.payment.method, method);
    assert.equal(payment.body.data.payment.demo, true);
    assert.match(payment.body.message, /No money was transferred/);
  }
  const customerProfileUpdate = await request(baseUrl, '/auth/me', {
    method: 'PATCH',
    token: registration.body.data.token,
    body: { name: 'Updated Guest', email: 'updated-guest@example.com' },
  });
  assert.equal(customerProfileUpdate.status, 200);
  assert.equal(customerProfileUpdate.body.data.user.name, 'Updated Guest');
  assert.equal(customerProfileUpdate.body.data.user.email, 'updated-guest@example.com');
  const customerPasswordChange = await request(baseUrl, '/auth/me', {
    method: 'PATCH',
    token: customerProfileUpdate.body.data.token,
    body: { currentPassword: 'wrong-password', newPassword: 'updated-customer-password-123' },
  });
  assert.equal(customerPasswordChange.status, 403);
  const changedCustomerPassword = await request(baseUrl, '/auth/me', {
    method: 'PATCH',
    token: customerProfileUpdate.body.data.token,
    body: { currentPassword: 'Guest123', newPassword: 'updated-customer-password-123' },
  });
  assert.equal(changedCustomerPassword.status, 200);
  const updatedCustomerRecord = await store.find('users', registration.body.data.user.id);
  assert.equal(await bcrypt.compare('updated-customer-password-123', updatedCustomerRecord.passwordHash), true);
  assert.equal((await request(baseUrl, '/customer/orders', { token: customerProfileUpdate.body.data.token })).status, 401);
  assert.equal((await request(baseUrl, '/customer/orders', { token: changedCustomerPassword.body.data.token })).status, 200);
  assert.equal((await request(baseUrl, '/auth/login', {
    method: 'POST',
    body: { email: 'updated-guest@example.com', password: 'Guest123', role: 'customer' },
  })).status, 401);
  assert.equal((await request(baseUrl, '/auth/login', {
    method: 'POST',
    body: { email: 'updated-guest@example.com', password: 'updated-customer-password-123', role: 'customer' },
  })).status, 200);

  assert.equal((await request(baseUrl, '/users/legacy-admin', {
    method: 'PUT',
    token: adminToken,
    body: { active: false },
  })).status, 400);
  assert.equal((await request(baseUrl, '/users/legacy-admin', {
    method: 'DELETE',
    token: adminToken,
  })).status, 400);
  assert.equal((await request(baseUrl, `/users/${newManager.body.data.id}`, {
    method: 'PUT',
    token: adminToken,
    body: { active: false },
  })).status, 200);
  assert.equal((await request(baseUrl, '/auth/login', {
    method: 'POST',
    body: { email: 'floor@example.com', password: 'changed-manager-password-567', role: 'manager' },
  })).status, 401);
  assert.equal((await request(baseUrl, `/users/${newManager.body.data.id}`, {
    method: 'DELETE',
    token: adminToken,
  })).status, 200);
  assert.equal(await store.find('users', newManager.body.data.id), null);
  const adminAccountUpdate = await request(baseUrl, '/auth/me', {
    method: 'PATCH',
    token: adminToken,
    body: { name: 'Updated Owner', email: 'owner-updated@example.com' },
  });
  assert.equal(adminAccountUpdate.status, 200);
  assert.equal(adminAccountUpdate.body.data.user.role, 'admin');
  assert.equal((await request(baseUrl, '/users', { token: adminAccountUpdate.body.data.token })).status, 200);
  assert.equal((await request(baseUrl, '/users', { token: adminToken })).status, 401);
});
