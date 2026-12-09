const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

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

test('customers can book available tables and only see their own reservations', async (t) => {
  const dataDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'rms-customer-reservations-'));
  process.env.RMS_DATA_DIR = dataDirectory;
  process.env.JWT_SECRET = 'test-only-jwt-secret-for-reservations';
  process.env.NODE_ENV = 'test';

  const { start } = require('../server');
  const store = require('../src/services/json-store');
  const server = await start(0, { seedDemoAccounts: false });
  t.after(async () => {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await fs.rm(dataDirectory, { recursive: true, force: true });
  });
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const table = await store.create('tables', {
    name: '01', capacity: 2, status: 'available', section: 'Main room', assignedTo: 'staff-id',
  });
  await store.create('tables', { name: '02', capacity: 4, status: 'occupied', section: 'Window' });

  const firstCustomer = await request(baseUrl, '/auth/register-customer', {
    method: 'POST',
    body: { name: 'Asha Guest', email: 'asha@example.com', password: 'secure-password-123' },
  });
  const secondCustomer = await request(baseUrl, '/auth/register-customer', {
    method: 'POST',
    body: { name: 'Ravi Guest', email: 'ravi@example.com', password: 'secure-password-456' },
  });
  const firstToken = firstCustomer.body.data.token;
  const secondToken = secondCustomer.body.data.token;

  const availableTables = await request(baseUrl, '/customer/tables', { token: firstToken });
  assert.equal(availableTables.status, 200);
  assert.deepEqual(availableTables.body.data, [{
    id: table.id, name: '01', capacity: 2, section: 'Main room', status: 'available',
  }]);

  const bookingDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const booking = await request(baseUrl, '/customer/reservations', {
    method: 'POST',
    token: firstToken,
    body: {
      date: bookingDate.toISOString(),
      partySize: 2,
      tableId: table.id,
      phone: '9876543210',
    },
  });
  assert.equal(booking.status, 201);
  assert.equal(booking.body.data.guestName, 'Asha Guest');
  assert.equal(booking.body.data.tableName, '01');
  assert.equal(booking.body.data.customerId, firstCustomer.body.data.user.id);

  const ownReservations = await request(baseUrl, '/customer/reservations', { token: firstToken });
  assert.equal(ownReservations.status, 200);
  assert.equal(ownReservations.body.data.length, 1);
  assert.equal(ownReservations.body.data[0].tableName, '01');
  const otherReservations = await request(baseUrl, '/customer/reservations', { token: secondToken });
  assert.deepEqual(otherReservations.body.data, []);

  const overlappingBooking = await request(baseUrl, '/customer/reservations', {
    method: 'POST',
    token: secondToken,
    body: {
      date: new Date(bookingDate.getTime() + 60 * 60 * 1000).toISOString(),
      partySize: 2,
      tableId: table.id,
      phone: '9876543211',
    },
  });
  assert.equal(overlappingBooking.status, 409);

  const oversizedParty = await request(baseUrl, '/customer/reservations', {
    method: 'POST',
    token: secondToken,
    body: {
      date: new Date(bookingDate.getTime() + 4 * 60 * 60 * 1000).toISOString(),
      partySize: 3,
      tableId: table.id,
      phone: '9876543211',
    },
  });
  assert.equal(oversizedParty.status, 400);
});
