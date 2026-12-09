const assert = require('node:assert/strict');
const bcrypt = require('bcrypt');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const test = require('node:test');

const dataDirectory = path.join(os.tmpdir(), `rms-backend-audit-${randomUUID()}`);
process.env.RMS_DATA_DIR = dataDirectory;
process.env.JWT_SECRET = 'test-backend-audit-jwt-secret-123456789';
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

async function createUser(role, email) {
  return store.create('users', {
    name: role,
    email,
    role,
    active: true,
    passwordHash: await bcrypt.hash('test-password-123', 4),
    tokenVersion: 0,
  });
}

test('enforces order ownership, role transitions, and invoice integrity', async (t) => {
  const server = await start(0, { seedDemoAccounts: false });
  t.after(async () => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const users = {};
  for (const [role, email] of [
    ['admin', 'audit-admin@example.test'],
    ['waiter', 'audit-waiter-one@example.test'],
    ['waiter', 'audit-waiter-two@example.test'],
    ['kitchen', 'audit-kitchen@example.test'],
  ]) {
    users[email] = await createUser(role, email);
  }
  const login = async (email, role) => {
    const result = await request(baseUrl, '/auth/login', {
      method: 'POST',
      body: { email, password: 'test-password-123', role },
    });
    assert.equal(result.status, 200);
    return result.body.data.token;
  };
  const adminToken = await login('audit-admin@example.test', 'admin');
  const waiterOneToken = await login('audit-waiter-one@example.test', 'waiter');
  const waiterTwoToken = await login('audit-waiter-two@example.test', 'waiter');
  const kitchenToken = await login('audit-kitchen@example.test', 'kitchen');

  const category = await store.create('categories', { name: 'Test category' });
  const menuItem = await store.create('menu-items', {
    name: 'Test item',
    categoryId: category.id,
    price: 10,
    taxRate: 0.1,
    available: true,
  });
  const tableOne = await store.create('tables', {
    name: 'Audit 1',
    capacity: 2,
    status: 'available',
    section: 'Test',
    assignedTo: users['audit-waiter-one@example.test'].id,
  });
  const tableTwo = await store.create('tables', {
    name: 'Audit 2',
    capacity: 2,
    status: 'available',
    section: 'Test',
    assignedTo: users['audit-waiter-two@example.test'].id,
  });
  const thirdTable = await store.create('tables', {
    name: 'Audit 3',
    capacity: 2,
    status: 'available',
    section: 'Test',
    assignedTo: users['audit-waiter-one@example.test'].id,
  });
  const orderBody = (table) => ({
    tableId: table.id,
    tableName: table.name,
    items: [{ menuItemId: menuItem.id, quantity: 1 }],
  });

  const firstOrder = await request(baseUrl, '/orders', {
    method: 'POST',
    token: waiterOneToken,
    body: orderBody(tableOne),
  });
  assert.equal(firstOrder.status, 201);
  const otherWaiterOrder = await request(baseUrl, '/orders', {
    method: 'POST',
    token: waiterTwoToken,
    body: orderBody(tableTwo),
  });
  assert.equal(otherWaiterOrder.status, 201);

  const concurrentOrders = await Promise.all([
    request(baseUrl, '/orders', { method: 'POST', token: waiterOneToken, body: orderBody(thirdTable) }),
    request(baseUrl, '/orders', { method: 'POST', token: waiterOneToken, body: orderBody(thirdTable) }),
  ]);
  assert.deepEqual(concurrentOrders.map((result) => result.status).sort(), [201, 400]);

  const waiterOrders = await request(baseUrl, '/orders', { token: waiterOneToken });
  assert.equal(waiterOrders.status, 200);
  assert.equal(waiterOrders.body.data.length, 2);
  assert.ok(waiterOrders.body.data.every((order) => order.tableId !== tableTwo.id));
  assert.equal((await request(baseUrl, `/orders/${otherWaiterOrder.body.data.id}`, { token: waiterOneToken })).status, 403);
  assert.equal((await request(baseUrl, `/orders/${otherWaiterOrder.body.data.id}`, {
    method: 'PUT',
    token: waiterOneToken,
    body: { notes: 'unauthorized' },
  })).status, 403);
  assert.equal((await request(baseUrl, `/orders/${firstOrder.body.data.id}`, {
    method: 'PUT',
    token: waiterOneToken,
    body: { status: 'preparing' },
  })).status, 403);
  assert.equal((await request(baseUrl, `/tables/${tableOne.id}`, {
    method: 'PUT',
    token: waiterOneToken,
    body: { status: 'reserved' },
  })).status, 409);

  const reservation = await store.create('reservations', {
    guestName: 'Test Guest',
    phone: '5551234567',
    date: new Date().toISOString(),
    partySize: 2,
    status: 'confirmed',
  });
  assert.equal((await request(baseUrl, `/reservations/${reservation.id}`, { token: waiterOneToken })).status, 403);

  const orderId = firstOrder.body.data.id;
  assert.equal((await request(baseUrl, `/orders/${orderId}`, {
    method: 'PUT',
    token: kitchenToken,
    body: { status: 'preparing' },
  })).status, 200);
  assert.equal((await request(baseUrl, `/orders/${orderId}`, {
    method: 'PUT',
    token: kitchenToken,
    body: { status: 'ready' },
  })).status, 200);
  assert.equal((await request(baseUrl, `/orders/${orderId}`, {
    method: 'PUT',
    token: kitchenToken,
    body: { status: 'served' },
  })).status, 403);
  assert.equal((await request(baseUrl, `/orders/${orderId}`, {
    method: 'PUT',
    token: waiterOneToken,
    body: { status: 'served' },
  })).status, 200);

  const invoice = await request(baseUrl, '/invoices', {
    method: 'POST',
    token: adminToken,
    body: { orderId },
  });
  assert.equal(invoice.status, 201);
  const firstPayment = await request(baseUrl, '/payments', {
    method: 'POST',
    token: adminToken,
    body: { invoiceId: invoice.body.data.id, amount: invoice.body.data.total - 0.01, method: 'cash' },
  });
  assert.equal(firstPayment.status, 201);
  assert.equal((await store.find('invoices', invoice.body.data.id)).status, 'partial');
  const finalCentPayment = await request(baseUrl, '/payments', {
    method: 'POST',
    token: adminToken,
    body: { invoiceId: invoice.body.data.id, amount: 0.01, method: 'cash' },
  });
  assert.equal(finalCentPayment.status, 201);
  assert.equal((await store.find('invoices', invoice.body.data.id)).status, 'paid');
  assert.equal((await store.find('tables', tableOne.id)).status, 'available');
  assert.equal((await request(baseUrl, `/orders/${orderId}`, {
    method: 'PUT',
    token: adminToken,
    body: { notes: 'changed after invoicing' },
  })).status, 409);
  assert.equal((await request(baseUrl, `/orders/${orderId}`, {
    method: 'DELETE',
    token: adminToken,
  })).status, 409);
  assert.equal((await request(baseUrl, `/tables/${tableOne.id}`, {
    method: 'DELETE',
    token: adminToken,
  })).status, 409);
});

test('does not provision known demo credentials in production', async (t) => {
  const previousNodeEnv = process.env.NODE_ENV;
  const previousJwtSecret = process.env.JWT_SECRET;
  process.env.NODE_ENV = 'production';
  process.env.JWT_SECRET = 'short';
  try {
    await assert.rejects(start(0), /JWT_SECRET must contain at least 32 bytes/);
    process.env.JWT_SECRET = 'production-test-jwt-secret-with-at-least-32-bytes';
    const server = await start(0);
    t.after(async () => new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    }));
    const demoAdmin = (await store.list('users')).find((user) => user.email === 'admin@rms.local');
    assert.equal(demoAdmin, undefined);
  } finally {
    process.env.NODE_ENV = previousNodeEnv;
    process.env.JWT_SECRET = previousJwtSecret;
  }
});

test.after(async () => {
  await fs.rm(dataDirectory, { recursive: true, force: true });
});
