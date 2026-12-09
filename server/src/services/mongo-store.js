const fs = require('node:fs/promises');
const path = require('node:path');
const { AsyncLocalStorage } = require('node:async_hooks');
const { randomUUID } = require('node:crypto');
const { MongoClient } = require('mongodb');

const BACKEND_DIR = path.resolve(__dirname, '..', '..');
const DATA_DIR = process.env.RMS_DATA_DIR?.trim()
  ? path.resolve(BACKEND_DIR, process.env.RMS_DATA_DIR.trim())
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

const sessionContext = new AsyncLocalStorage();
const lockQueues = new Map();
let client;
let database;
let connection;
let supportsTransactions = false;

function mongoUri() {
  const uri = process.env.MONGODB_URI?.trim();
  if (process.env.NODE_ENV === 'production' && !uri) {
    throw new Error('MONGODB_URI must be configured in production.');
  }
  return uri || 'mongodb://127.0.0.1:27017/restaurant_management';
}

async function connect() {
  if (database) return database;
  if (connection) return connection;
  connection = (async () => {
    const activeClient = new MongoClient(mongoUri());
    await activeClient.connect();
    const activeDatabase = activeClient.db(process.env.MONGODB_DB_NAME?.trim() || undefined);
    await activeDatabase.command({ ping: 1 });
    const hello = await activeDatabase.command({ hello: 1 });
    supportsTransactions = Boolean(hello.setName || hello.msg === 'isdbgrid');
    if (!supportsTransactions && process.env.MONGODB_REQUIRE_TRANSACTIONS === 'true') {
      await activeClient.close();
      throw new Error('MongoDB transactions require a replica set or mongos deployment.');
    }
    if (!supportsTransactions) {
      console.warn('MongoDB is running standalone; multi-document transactions are unavailable.');
    }
    client = activeClient;
    database = activeDatabase;
    return database;
  })();
  try {
    return await connection;
  } catch (error) {
    connection = undefined;
    database = undefined;
    client = undefined;
    supportsTransactions = false;
    throw error;
  }
}

function getCollection(name) {
  if (!files[name]) throw new Error(`Unknown data collection: ${name}`);
  if (!database) throw new Error('MongoDB storage is not connected.');
  return database.collection(name);
}

function currentSession() {
  return sessionContext.getStore();
}

function sessionOptions() {
  const session = currentSession();
  return session ? { session } : {};
}

async function withLocalLock(key, operation) {
  const previous = lockQueues.get(key) || Promise.resolve();
  let release;
  const current = new Promise((resolve) => { release = resolve; });
  const queued = previous.then(() => current);
  lockQueues.set(key, queued);
  await previous;
  try {
    return await operation();
  } finally {
    release();
    if (lockQueues.get(key) === queued) lockQueues.delete(key);
  }
}

async function withLock(key, operation) {
  return withLocalLock(key, async () => {
    const activeSession = currentSession();
    if (activeSession) return operation();
    if (!supportsTransactions) return operation();

    const session = client.startSession();
    try {
      let result;
      await session.withTransaction(async () => {
        result = await sessionContext.run(session, operation);
      });
      return result;
    } finally {
      await session.endSession();
    }
  });
}

async function create(collection, value) {
  const id = value.id || randomUUID();
  const record = { ...value, id };
  await getCollection(collection).insertOne({ ...record, _id: id }, sessionOptions());
  return record;
}

async function find(collection, id) {
  const record = await getCollection(collection).findOne({ _id: id }, sessionOptions());
  if (!record) return null;
  const { _id, ...value } = record;
  return { ...value, id: value.id || _id };
}

async function list(collection) {
  const records = await getCollection(collection).find({}, sessionOptions()).toArray();
  return records.map(({ _id, ...record }) => ({ ...record, id: record.id || _id }));
}

async function update(collection, id, changes) {
  const result = await getCollection(collection).findOneAndUpdate(
    { _id: id },
    { $set: changes },
    { ...sessionOptions(), returnDocument: 'after' },
  );
  const record = result && (result.value || result);
  if (!record) return null;
  const { _id, ...value } = record;
  return { ...value, id: value.id || _id };
}

async function remove(collection, id) {
  const record = await getCollection(collection).findOneAndDelete({ _id: id }, sessionOptions());
  const removed = record && (record.value || record);
  if (!removed) return null;
  const { _id, ...value } = removed;
  return { ...value, id: value.id || _id };
}

async function importJsonData() {
  const publicCollections = new Set(['categories', 'menu-items', 'tables']);
  const importAll = process.env.RMS_MONGODB_IMPORT_JSON === 'true';
  for (const [collectionName, fileName] of Object.entries(files)) {
    if (!importAll && !publicCollections.has(collectionName)) continue;
    const collection = getCollection(collectionName);
    if (await collection.estimatedDocumentCount() > 0) continue;
    let records;
    try {
      records = JSON.parse(await fs.readFile(path.join(DATA_DIR, fileName), 'utf8'));
    } catch (error) {
      if (error.code === 'ENOENT') continue;
      throw error;
    }
    if (!Array.isArray(records)) throw new Error(`${fileName} must contain a JSON array to import into MongoDB.`);
    if (records.length) {
      await collection.insertMany(records.map((record) => ({ ...record, _id: record.id || randomUUID() })), { ordered: true });
    }
  }
}

async function ensureDataFiles() {
  await connect();
  await importJsonData();
}

async function close() {
  const activeClient = client;
  client = undefined;
  database = undefined;
  connection = undefined;
  if (activeClient) await activeClient.close();
}

module.exports = { close, create, ensureDataFiles, find, list, remove, update, withLock };
