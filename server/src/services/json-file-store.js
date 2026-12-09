const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const configuredDataDir = process.env.RMS_DATA_DIR?.trim();
if (configuredDataDir === '[object Promise]') {
  throw new Error('RMS_DATA_DIR cannot be "[object Promise]"; set it to a resolved filesystem path.');
}
const BACKEND_DIR = path.resolve(__dirname, '..', '..');
const DATA_DIR = configuredDataDir
  ? path.resolve(BACKEND_DIR, configuredDataDir)
  : path.join(__dirname, '..', 'data');
const files = Object.freeze({
  users: 'users.json',
  'menu-items': 'menu-items.json',
  categories: 'categories.json',
  tables: 'tables.json',
  reservations: 'reservations.json',
  orders: 'orders.json',
  invoices: 'invoices.json',
  payments: 'payments.json',
  migrations: 'migrations.json',
});
const queues = new Map();

function dataPath(collection) {
  const file = files[collection];
  if (!file) throw new Error(`Unknown data collection: ${collection}`);
  return path.join(DATA_DIR, file);
}

async function read(collection) {
  try {
    const content = await fs.readFile(dataPath(collection), 'utf8');
    const parsed = JSON.parse(content);
    if (!Array.isArray(parsed)) throw new Error(`${collection} data must be a JSON array.`);
    return parsed;
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

async function write(collection, records) {
  const destination = dataPath(collection);
  const temporary = `${destination}.${process.pid}.${randomUUID()}.tmp`;
  await fs.writeFile(temporary, `${JSON.stringify(records, null, 2)}\n`, 'utf8');
  await fs.rename(temporary, destination);
}

async function withLock(key, operation) {
  const previous = queues.get(key) || Promise.resolve();
  let release;
  const current = new Promise((resolve) => { release = resolve; });
  const queued = previous.then(() => current);
  queues.set(key, queued);
  await previous;
  try {
    return await operation();
  } finally {
    release();
    if (queues.get(key) === queued) queues.delete(key);
  }
}

async function transact(collection, operation) {
  return withLock(`collection:${collection}`, async () => {
    const records = await read(collection);
    const result = await operation(records);
    return result;
  });
}

async function list(collection) {
  return read(collection);
}

async function find(collection, id) {
  return (await read(collection)).find((record) => record.id === id) || null;
}

async function create(collection, value) {
  return transact(collection, async (records) => {
    const record = { id: randomUUID(), ...value };
    records.push(record);
    await write(collection, records);
    return record;
  });
}

async function update(collection, id, changes) {
  return transact(collection, async (records) => {
    const index = records.findIndex((record) => record.id === id);
    if (index < 0) return null;
    records[index] = { ...records[index], ...changes, id };
    await write(collection, records);
    return records[index];
  });
}

async function remove(collection, id) {
  return transact(collection, async (records) => {
    const index = records.findIndex((record) => record.id === id);
    if (index < 0) return null;
    const [removed] = records.splice(index, 1);
    await write(collection, records);
    return removed;
  });
}

async function ensureDataFiles() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await Promise.all(Object.keys(files).map(async (collection) => {
    try {
      await fs.access(dataPath(collection));
      await read(collection);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      await write(collection, []);
    }
  }));
}

module.exports = {
  create,
  ensureDataFiles,
  find,
  list,
  remove,
  update,
  withLock,
  close: async () => {},
};
