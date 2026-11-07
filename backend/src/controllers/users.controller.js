const bcrypt = require('bcrypt');
const asyncHandler = require('../middleware/async-handler');
const { pickAndValidate, fail } = require('../middleware/validate');
const store = require('../services/json-store');

const schema = {
  name: { type: 'string', required: true, minLength: 2, maxLength: 80 },
  email: { type: 'string', required: true, minLength: 3, maxLength: 160 },
  role: { type: 'enum', required: true, values: ['admin', 'manager', 'waiter', 'kitchen', 'cashier', 'customer'] },
  active: { type: 'boolean' },
  password: { type: 'string', minLength: 12, maxLength: 128, trim: false },
};
const publicUser = ({ id, name, email, role, active }) => ({
  id, name, email, role, active,
  accountType: role === 'admin' ? 'admin' : role === 'customer' ? 'customer' : 'staff',
  ...(['manager', 'waiter', 'kitchen', 'cashier'].includes(role) ? { staffRole: role } : {}),
});

const list = asyncHandler(async (_req, res) => {
  res.json({ data: (await store.list('users')).map(publicUser) });
});

const get = asyncHandler(async (req, res) => {
  const user = await store.find('users', req.params.id);
  if (!user) throw Object.assign(new Error('User was not found.'), { status: 404 });
  res.json({ data: publicUser(user) });
});

const create = asyncHandler(async (req, res) => {
  const input = pickAndValidate(req.body, schema);
  if (!input.password || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)) {
    throw fail('A valid email and a password of at least 12 characters are required.');
  }
  const user = await store.withLock('user-management', async () => {
    const exists = (await store.list('users')).some((record) => record.email.toLowerCase() === input.email.toLowerCase());
    if (exists) {
      const error = new Error('A user with this email already exists.');
      error.status = 409;
      throw error;
    }
    return store.create('users', {
      name: input.name,
      email: input.email.toLowerCase(),
      role: input.role,
      active: input.active ?? true,
      passwordHash: await bcrypt.hash(input.password, 12),
      tokenVersion: 0,
    });
  });
  res.status(201).json({ data: publicUser(user) });
});

const update = asyncHandler(async (req, res) => {
  const input = pickAndValidate(req.body, schema, { partial: true });
  if (!Object.keys(input).length) throw fail('Provide at least one field to update.');
  if (input.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)) throw fail('A valid email is required.');
  let existingRole;
  const updated = await store.withLock('user-management', async () => {
    const users = await store.list('users');
    const existing = users.find((user) => user.id === req.params.id);
    if (!existing) throw Object.assign(new Error('User was not found.'), { status: 404 });
    existingRole = existing.role;
    if (input.email) {
      const duplicate = users.some((user) => user.id !== req.params.id && user.email.toLowerCase() === input.email.toLowerCase());
      if (duplicate) throw Object.assign(new Error('A user with this email already exists.'), { status: 409 });
      input.email = input.email.toLowerCase();
    }
    if (existing.systemDemo && input.active === true && !input.password) {
      throw fail('Set a new password before activating a legacy demo account.');
    }
    if (existing.role === 'admin' && existing.active && (input.active === false || (input.role && input.role !== 'admin'))) {
      const activeAdmins = users.filter((user) => user.role === 'admin' && user.active);
      if (activeAdmins.length <= 1) throw Object.assign(new Error('The last active admin must remain active.'), { status: 400 });
    }
    if (input.password) {
      input.passwordHash = await bcrypt.hash(input.password, 12);
      delete input.password;
      input.systemDemo = false;
    }
    input.tokenVersion = (existing.tokenVersion ?? 0) + 1;
    return store.update('users', req.params.id, input);
  });
  if (!updated) throw Object.assign(new Error('User was not found.'), { status: 404 });
  if (existingRole === 'waiter' && input.active === false) {
    const tables = await store.list('tables');
    await Promise.all(tables.filter((table) => table.assignedTo === updated.id)
      .map((table) => store.update('tables', table.id, { assignedTo: '' })));
  }
  res.json({ data: publicUser(updated) });
});

const remove = asyncHandler(async (req, res) => {
  if (req.params.id === req.user.id) throw Object.assign(new Error('You cannot delete your own account.'), { status: 400 });
  const deleted = await store.withLock('user-management', async () => {
    const users = await store.list('users');
    const existing = users.find((user) => user.id === req.params.id);
    if (!existing) return null;
    if (existing.role === 'admin' && existing.active && users.filter((user) => user.role === 'admin' && user.active).length <= 1) {
      throw Object.assign(new Error('The last active admin cannot be deleted.'), { status: 400 });
    }
    return store.remove('users', req.params.id);
  });
  if (!deleted) throw Object.assign(new Error('User was not found.'), { status: 404 });
  if (deleted.role === 'waiter') {
    const tables = await store.list('tables');
    await Promise.all(tables.filter((table) => table.assignedTo === deleted.id)
      .map((table) => store.update('tables', table.id, { assignedTo: '' })));
  }
  res.json({ data: null });
});

module.exports = { create, get, list, remove, update };
