const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { randomUUID, timingSafeEqual } = require('node:crypto');
const asyncHandler = require('../middleware/async-handler');
const { fail, pickAndValidate } = require('../middleware/validate');
const store = require('../services/json-store');
const { secret } = require('../middleware/auth');

const accountTypeFor = (role) => role === 'admin' ? 'admin' : role === 'customer' ? 'customer' : 'staff';
const publicUser = ({ id, name, email, role, active }) => ({
  id, name, email, role, active, accountType: accountTypeFor(role),
  ...(accountTypeFor(role) === 'staff' ? { staffRole: role } : {}),
});
const setupSchema = {
  setupKey: { type: 'string', required: true, minLength: 1, maxLength: 256, trim: false },
  name: { type: 'string', required: true, minLength: 2, maxLength: 80 },
  email: { type: 'string', required: true, minLength: 3, maxLength: 160 },
  password: { type: 'string', required: true, minLength: 12, maxLength: 128, trim: false },
};

async function setupEnabled(users) {
  const completed = await store.find('migrations', 'initial-admin-setup-v1');
  return Boolean(process.env.RMS_INITIAL_ADMIN_SETUP_KEY)
    && !completed
    && !users.some((user) => user.role === 'admin' && user.active);
}

const login = asyncHandler(async (req, res) => {
  const { email, password, role } = req.body || {};
  const roles = ['admin', 'manager', 'waiter', 'kitchen', 'cashier', 'customer'];
  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
    throw fail('Email and password are required.');
  }
  if (typeof role !== 'string' || !roles.includes(role)) {
    throw fail('Select a valid account role.');
  }
  const normalizedEmail = email.trim().toLowerCase();
  const user = (await store.list('users')).find((record) => record.email.toLowerCase() === normalizedEmail);
  if (!user || !user.active || !(await bcrypt.compare(password, user.passwordHash))) {
    const error = new Error('Email or password is incorrect.');
    error.status = 401;
    throw error;
  }
  if (user.role !== role) {
    const error = new Error(`This account is registered as ${user.role === 'kitchen' ? 'Kitchen Staff' : user.role}, not ${role === 'kitchen' ? 'Kitchen Staff' : role}.`);
    error.status = 403;
    throw error;
  }
  const token = jwt.sign({ sub: user.id, ver: user.tokenVersion ?? 0 }, secret(), { expiresIn: '8h', issuer: 'restaurant-management-api' });
  res.json({ data: { token, user: publicUser(user) } });
});

const updateAccount = asyncHandler(async (req, res) => {
  const input = pickAndValidate(req.body, {
    name: { type: 'string', minLength: 2, maxLength: 80 },
    email: { type: 'string', minLength: 3, maxLength: 160 },
    currentPassword: { type: 'string', minLength: 1, maxLength: 128, trim: false },
    newPassword: { type: 'string', minLength: 12, maxLength: 128, trim: false },
  }, { partial: true });
  if (!Object.keys(input).length) throw fail('Provide a name, email, or password to update.');
  if (input.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)) {
    throw fail('A valid email address is required.');
  }
  if (input.newPassword && typeof input.currentPassword !== 'string') {
    throw fail('Enter your current password to change your password.');
  }
  if (input.currentPassword && !input.newPassword) {
    throw fail('Enter a new password along with your current password.');
  }

  const result = await store.withLock('user-management', async () => {
    const users = await store.list('users');
    const existing = users.find((user) => user.id === req.user.id);
    if (!existing || !existing.active) {
      throw Object.assign(new Error('User account is unavailable.'), { status: 401 });
    }
    const changes = {};
    if (input.name !== undefined) changes.name = input.name;
    if (input.email !== undefined) {
      const email = input.email.toLowerCase();
      if (users.some((user) => user.id !== existing.id && user.email.toLowerCase() === email)) {
        throw Object.assign(new Error('A user with this email already exists.'), { status: 409 });
      }
      changes.email = email;
    }
    if (input.newPassword) {
      if (!(await bcrypt.compare(input.currentPassword, existing.passwordHash))) {
        throw Object.assign(new Error('Your current password is incorrect.'), { status: 403 });
      }
      changes.passwordHash = await bcrypt.hash(input.newPassword, 12);
      changes.systemDemo = false;
    }
    if (!Object.keys(changes).length) throw fail('No profile changes were provided.');
    if (changes.email !== undefined || changes.passwordHash !== undefined) {
      changes.tokenVersion = (existing.tokenVersion ?? 0) + 1;
    }
    const user = await store.update('users', existing.id, changes);
    const token = jwt.sign(
      { sub: user.id, ver: user.tokenVersion ?? 0 },
      secret(),
      { expiresIn: '8h', issuer: 'restaurant-management-api' },
    );
    return { token, user: publicUser(user) };
  });
  res.json({ data: result, message: 'Account updated successfully.' });
});

const registerCustomer = asyncHandler(async (req, res) => {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw fail('Registration details must be provided as a JSON object.');
  }
  if (typeof body.password !== 'string') throw fail('Password must be provided as a string.');
  if (body.password.length < 8) throw fail('Password must be at least 8 characters.');
  if (body.password.length > 128) throw fail('Password must be 128 characters or fewer.');
  const input = pickAndValidate(req.body, {
    name: { type: 'string', required: true, minLength: 2, maxLength: 80 },
    email: { type: 'string', required: true, minLength: 3, maxLength: 160 },
    password: { type: 'string', required: true, minLength: 8, maxLength: 128, trim: false },
  });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)) throw fail('A valid email is required.');
  const user = await store.withLock('user-management', async () => {
    if ((await store.list('users')).some((record) => record.email.toLowerCase() === input.email.toLowerCase())) {
      throw Object.assign(new Error('A user with this email already exists.'), { status: 409 });
    }
    return store.create('users', {
      name: input.name,
      email: input.email.toLowerCase(),
      role: 'customer',
      active: true,
      passwordHash: await bcrypt.hash(input.password, 12),
      tokenVersion: 0,
    });
  });
  const token = jwt.sign({ sub: user.id, ver: user.tokenVersion }, secret(), { expiresIn: '8h', issuer: 'restaurant-management-api' });
  res.status(201).json({
    data: { token, user: publicUser(user) },
    message: 'Customer account created successfully.',
  });
});

const me = asyncHandler(async (req, res) => {
  const user = await store.find('users', req.user.id);
  if (!user) {
    const error = new Error('User account was not found.');
    error.status = 404;
    throw error;
  }
  res.json({ data: publicUser(user) });
});

const setupInitialAdmin = asyncHandler(async (req, res) => {
  const input = pickAndValidate(req.body, setupSchema);
  const expectedKey = process.env.RMS_INITIAL_ADMIN_SETUP_KEY;
  const expectedKeyLength = expectedKey ? Buffer.byteLength(expectedKey) : 0;
  if (expectedKeyLength < 32 || expectedKeyLength > 256) {
    throw Object.assign(new Error('Initial administrator setup requires RMS_INITIAL_ADMIN_SETUP_KEY to contain 32 to 256 bytes.'), { status: 503 });
  }
  const submittedKey = Buffer.from(input.setupKey);
  const configuredKey = Buffer.from(expectedKey);
  if (submittedKey.length !== configuredKey.length || !timingSafeEqual(submittedKey, configuredKey)) {
    throw Object.assign(new Error('The setup key is invalid.'), { status: 403 });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)) throw fail('A valid email is required.');

  const result = await store.withLock('user-management', async () => {
    const users = await store.list('users');
    if (!await setupEnabled(users)) {
      throw Object.assign(new Error('Initial administrator setup has already been completed.'), { status: 409 });
    }

    const email = input.email.toLowerCase();
    const legacyAdmin = users.find((user) => user.email.toLowerCase() === email
      && user.role === 'admin' && user.systemDemo === true);
    if (users.some((user) => user.email.toLowerCase() === email && user.id !== legacyAdmin?.id)) {
      throw Object.assign(new Error('A user with this email already exists.'), { status: 409 });
    }
    const account = {
      name: input.name,
      email,
      role: 'admin',
      active: true,
      passwordHash: await bcrypt.hash(input.password, 12),
      tokenVersion: (legacyAdmin?.tokenVersion ?? -1) + 1,
    };
    const user = legacyAdmin
      ? await store.update('users', legacyAdmin.id, { ...account, systemDemo: false })
      : await store.create('users', { id: randomUUID(), ...account });
    await store.create('migrations', {
      id: 'initial-admin-setup-v1',
      appliedAt: new Date().toISOString(),
    });
    const token = jwt.sign({ sub: user.id, ver: user.tokenVersion }, secret(), { expiresIn: '8h', issuer: 'restaurant-management-api' });
    return { token, user: publicUser(user) };
  });
  res.status(201).json({ data: result });
});

module.exports = { login, me, registerCustomer, setupInitialAdmin, updateAccount };
