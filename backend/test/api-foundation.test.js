const assert = require('node:assert/strict');
const test = require('node:test');
const store = require('../src/services/json-store');
const { pickAndValidate } = require('../src/middleware/validate');

const tableSchema = {
  name: { type: 'string', required: true, minLength: 1, maxLength: 30 },
  capacity: { type: 'number', required: true, min: 1, max: 30 },
  status: { type: 'enum', required: true, values: ['available', 'occupied', 'reserved', 'billed'] },
};

test('validates required fields and rejects unknown properties', () => {
  assert.throws(
    () => pickAndValidate({ capacity: 4, status: 'available' }, tableSchema),
    (error) => error.status === 400 && /name is required/.test(error.message),
  );
  assert.throws(
    () => pickAndValidate({ name: '01', capacity: 4, status: 'available', unexpected: true }, tableSchema),
    (error) => error.status === 400 && /Unsupported field/.test(error.message),
  );
});

test('validates numeric ranges and enum values', () => {
  assert.throws(
    () => pickAndValidate({ name: '01', capacity: 0, status: 'available' }, tableSchema),
    (error) => error.status === 400 && /capacity must be a valid number/.test(error.message),
  );
  assert.throws(
    () => pickAndValidate({ name: '01', capacity: 4, status: 'cleaning' }, tableSchema),
    (error) => error.status === 400 && /status must be one of/.test(error.message),
  );
});

test('JSON repository serializes concurrent work for the same key', async () => {
  let value = 0;
  await Promise.all(Array.from({ length: 10 }, () => store.withLock('test-counter', async () => {
    const current = value;
    await new Promise((resolve) => setTimeout(resolve, 2));
    value = current + 1;
  })));
  assert.equal(value, 10);
});

test('reads the seeded menu records from JSON storage', async () => {
  const items = await store.list('menu-items');
  assert.ok(items.length >= 1);
  assert.ok(items.every((item) => typeof item.id === 'string' && typeof item.price === 'number'));
});
