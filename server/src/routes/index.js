const express = require('express');
const bcrypt = require('bcrypt');
const { randomBytes, randomUUID } = require('node:crypto');
const authController = require('../controllers/auth.controller');
const analyticsController = require('../controllers/analytics.controller');
const billingController = require('../controllers/billing.controller');
const customerController = require('../controllers/customer.controller');
const ordersController = require('../controllers/orders.controller');
const resourcesController = require('../controllers/resources.controller');
const usersController = require('../controllers/users.controller');
const { allowRoles, requireAuth } = require('../middleware/auth');
const asyncHandler = require('../middleware/async-handler');
const { pickAndValidate, validateId } = require('../middleware/validate');
const store = require('../services/json-store');

const DEMO_STAFF_PASSWORD = 'RmsDemo!2345';
const DEMO_STAFF = [
  { name: 'Kasif Halim', email: 'admin@rms.local', role: 'admin' },
  { name: 'Ashish', email: 'manager@rms.local', role: 'manager' },
  { name: 'Rohit', email: 'waiter@rms.local', role: 'waiter' },
  { name: 'Fahim', email: 'kitchen@rms.local', role: 'kitchen' },
  { name: 'Saqlain', email: 'cashier@rms.local', role: 'cashier' },
];

const router = express.Router();
const admin = allowRoles(['admin']);
const managers = allowRoles(['admin', 'manager']);

router.post('/auth/login', authController.login);
router.post('/auth/register-customer', authController.registerCustomer);
router.post('/auth/setup', authController.setupInitialAdmin);
router.get('/auth/me', requireAuth, authController.me);
router.patch('/auth/me', requireAuth, authController.updateAccount);

router.get('/customer/orders', requireAuth, allowRoles(['customer']), customerController.listOrders);
router.post('/customer/orders', requireAuth, allowRoles(['customer']), customerController.createOrder);
router.get('/customer/tables', requireAuth, allowRoles(['customer']), customerController.listTables);
router.get('/customer/reservations', requireAuth, allowRoles(['customer']), customerController.listReservations);
router.post('/customer/reservations', requireAuth, allowRoles(['customer']), customerController.createReservation);
router.post('/customer/invoices/:invoiceId/payments', requireAuth, allowRoles(['customer']), customerController.createPayment);

router.get('/users', requireAuth, admin, usersController.list);
router.post('/users', requireAuth, admin, usersController.create);
router.get('/users/:id', requireAuth, admin, validateId, usersController.get);
router.put('/users/:id', requireAuth, admin, validateId, usersController.update);
router.delete('/users/:id', requireAuth, admin, validateId, usersController.remove);

const resourcePermissions = {
  'menu-items': {
    read: ['admin', 'manager', 'waiter', 'kitchen', 'cashier', 'customer'],
    write: ['admin', 'manager'],
    remove: ['admin', 'manager'],
  },
  categories: {
    read: ['admin', 'manager', 'waiter', 'kitchen', 'cashier', 'customer'],
    write: ['admin', 'manager'],
    remove: ['admin', 'manager'],
  },
  tables: {
    read: ['admin', 'manager', 'waiter', 'cashier'],
    write: ['admin', 'manager', 'waiter'],
    remove: ['admin', 'manager'],
  },
  reservations: {
    read: ['admin', 'manager'],
    write: ['admin', 'manager'],
    remove: ['admin', 'manager'],
  },
};

for (const [collection, permissions] of Object.entries(resourcePermissions)) {
  const controller = resourcesController.controllerFor(collection);
  router.get(`/${collection}`, requireAuth, allowRoles(permissions.read), controller.list);
  router.post(`/${collection}`, requireAuth, collection === 'tables' ? managers : allowRoles(permissions.write), controller.create);
  router.put(`/${collection}/:id`, requireAuth, allowRoles(permissions.write), validateId, controller.update);
  router.delete(`/${collection}/:id`, requireAuth, allowRoles(permissions.remove), validateId, controller.remove);
}

router.get('/orders', requireAuth, allowRoles(['admin', 'manager', 'waiter', 'kitchen', 'cashier']), ordersController.list);
router.post('/orders', requireAuth, allowRoles(['admin', 'manager', 'waiter']), ordersController.create);
router.put('/orders/:id', requireAuth, allowRoles(['admin', 'manager', 'waiter', 'kitchen']), validateId, ordersController.update);
router.delete('/orders/:id', requireAuth, allowRoles(['admin', 'manager']), validateId, ordersController.remove);

router.get('/invoices', requireAuth, allowRoles(['admin', 'manager', 'cashier']), billingController.listInvoices);
router.post('/invoices', requireAuth, allowRoles(['admin', 'cashier']), billingController.createInvoice);
router.put('/invoices/:id', requireAuth, allowRoles(['admin', 'cashier']), validateId, billingController.updateInvoice);
router.delete('/invoices/:id', requireAuth, allowRoles(['admin', 'cashier']), validateId, billingController.removeInvoice);
router.get('/payments', requireAuth, allowRoles(['admin', 'manager', 'cashier']), billingController.listPayments);
router.post('/payments', requireAuth, allowRoles(['admin', 'cashier']), billingController.createPayment);
router.put('/payments/:id', requireAuth, admin, validateId, asyncHandler(async (req, res) => {
  const { method } = pickAndValidate(req.body, {
    method: { type: 'enum', required: true, values: ['cash', 'card', 'upi', 'qr_code', 'debit_card', 'credit_card', 'net_banking'] },
  });
  const payment = await store.find('payments', req.params.id);
  if (!payment) throw Object.assign(new Error('Payment was not found.'), { status: 404 });
  const invoice = await store.find('invoices', payment.invoiceId);
  if (!invoice) {
    res.json({ data: await store.update('payments', payment.id, { method: method === 'card' ? 'credit_card' : method }) });
    return;
  }
  const updatedPayment = await store.withLock(`invoice-order:${invoice.orderId}`, async () => {
    const currentPayment = await store.find('payments', payment.id);
    const currentInvoice = currentPayment && await store.find('invoices', currentPayment.invoiceId);
    if (!currentPayment) throw Object.assign(new Error('Payment was not found.'), { status: 404 });
    if (currentInvoice?.status === 'paid') {
      throw Object.assign(new Error('Settled payment records cannot be changed.'), { status: 409 });
    }
    return store.update('payments', currentPayment.id, { method: method === 'card' ? 'credit_card' : method });
  });
  res.json({ data: updatedPayment });
}));
router.delete('/payments/:id', requireAuth, admin, validateId, asyncHandler(async (req, res) => {
  const payment = await store.find('payments', req.params.id);
  if (!payment) throw Object.assign(new Error('Payment was not found.'), { status: 404 });
  const invoice = await store.find('invoices', payment.invoiceId);
  if (invoice?.status === 'paid') throw Object.assign(new Error('Settled payment records cannot be deleted.'), { status: 409 });
  if (invoice) {
    await store.withLock(`invoice-order:${invoice.orderId}`, async () => {
      const currentInvoice = await store.find('invoices', invoice.id);
      if (currentInvoice?.status === 'paid') throw Object.assign(new Error('Settled payment records cannot be deleted.'), { status: 409 });
      await store.remove('payments', payment.id);
      const remainingPayments = await store.list('payments');
      const paid = remainingPayments.filter((entry) => entry.invoiceId === invoice.id).reduce((sum, entry) => sum + entry.amount, 0);
      const nextStatus = paid <= 0 ? 'unpaid' : 'partial';
      await store.update('invoices', invoice.id, { status: nextStatus });
    });
    res.json({ data: null });
    return;
  }
  await store.remove('payments', payment.id);
  res.json({ data: null });
}));

router.get('/analytics/summary', requireAuth, allowRoles(['admin', 'manager']), analyticsController.summary);

router.get('/reservations/:id', requireAuth, allowRoles(['admin', 'manager']), validateId, asyncHandler(async (req, res) => {
  const record = await store.find('reservations', req.params.id);
  if (!record) throw Object.assign(new Error('Reservation was not found.'), { status: 404 });
  res.json({ data: record });
}));
router.get('/menu-items/:id', requireAuth, allowRoles(['admin', 'manager', 'waiter', 'kitchen', 'cashier', 'customer']), validateId, asyncHandler(async (req, res) => {
  const record = await store.find('menu-items', req.params.id);
  if (!record) throw Object.assign(new Error('Menu item was not found.'), { status: 404 });
  res.json({ data: record });
}));
router.get('/categories/:id', requireAuth, allowRoles(['admin', 'manager', 'waiter', 'kitchen', 'cashier', 'customer']), validateId, asyncHandler(async (req, res) => {
  const record = await store.find('categories', req.params.id);
  if (!record) throw Object.assign(new Error('Category was not found.'), { status: 404 });
  res.json({ data: record });
}));
router.get('/tables/:id', requireAuth, allowRoles(['admin', 'manager', 'waiter', 'cashier']), validateId, asyncHandler(async (req, res) => {
  const record = await store.find('tables', req.params.id);
  if (!record) throw Object.assign(new Error('Table was not found.'), { status: 404 });
  if (req.user.role === 'waiter' && record.assignedTo !== req.user.id) {
    throw Object.assign(new Error('Waiters can only view their assigned tables.'), { status: 403 });
  }
  res.json({ data: record });
}));
router.get('/orders/:id', requireAuth, allowRoles(['admin', 'manager', 'waiter', 'kitchen', 'cashier']), validateId, ordersController.get);
router.get('/invoices/:id', requireAuth, allowRoles(['admin', 'manager', 'cashier']), validateId, asyncHandler(async (req, res) => {
  const record = await store.find('invoices', req.params.id);
  if (!record) throw Object.assign(new Error('Invoice was not found.'), { status: 404 });
  res.json({ data: record });
}));
router.get('/payments/:id', requireAuth, allowRoles(['admin', 'manager', 'cashier']), validateId, asyncHandler(async (req, res) => {
  const record = await store.find('payments', req.params.id);
  if (!record) throw Object.assign(new Error('Payment was not found.'), { status: 404 });
  res.json({ data: record });
}));

async function migrateDemoAccounts() {
  const legacyAccounts = new Map([
    ['admin@rms.local', 'admin'],
    ['manager@rms.local', 'manager'],
    ['waiter@rms.local', 'waiter'],
    ['kitchen@rms.local', 'kitchen'],
    ['cashier@rms.local', 'cashier'],
    ['customer@rms.local', 'customer'],
  ]);
  await store.withLock('legacy-demo-account-migration', async () => {
    if (await store.find('migrations', 'legacy-demo-accounts-v1')) return;
    const users = await store.list('users');
    let legacyWaiterId;
    for (const user of users) {
      if (legacyAccounts.get(user.email.toLowerCase()) !== user.role) continue;
      if (user.role === 'waiter') legacyWaiterId = user.id;
      if (user.systemDemo) continue;
      await store.update('users', user.id, {
        active: false,
        passwordHash: await bcrypt.hash(randomBytes(48).toString('hex'), 12),
        tokenVersion: (user.tokenVersion ?? 0) + 1,
        systemDemo: true,
      });
    }
    if (legacyWaiterId) {
      const tables = await store.list('tables');
      await Promise.all(tables.filter((table) => table.assignedTo === legacyWaiterId)
        .map((table) => store.update('tables', table.id, { assignedTo: '' })));
    }
    await store.create('migrations', {
      id: 'legacy-demo-accounts-v1',
      appliedAt: new Date().toISOString(),
    });
  });
}

async function seedDemoStaffAccounts() {
  await store.withLock('demo-staff-accounts-v1', async () => {
    if (await store.find('migrations', 'demo-staff-accounts-v1')) return;
    await store.withLock('user-management', async () => {
      for (const demo of DEMO_STAFF) {
        const users = await store.list('users');
        const existing = users.find((user) => user.email.toLowerCase() === demo.email);
        if (existing && existing.role !== demo.role) {
          throw new Error(`Cannot provision ${demo.role} demo account: ${demo.email} is already assigned to another role.`);
        }
        if (existing && !existing.systemDemo) {
          throw new Error(`Cannot replace existing non-demo account ${demo.email} with demo credentials.`);
        }
        const account = {
          ...demo,
          active: true,
          passwordHash: await bcrypt.hash(DEMO_STAFF_PASSWORD, 12),
          tokenVersion: (existing?.tokenVersion ?? -1) + 1,
          systemDemo: true,
        };
        if (existing) {
          await store.update('users', existing.id, account);
        } else {
          await store.create('users', { id: randomUUID(), ...account });
        }
      }
    });
    await store.create('migrations', {
      id: 'demo-staff-accounts-v1',
      appliedAt: new Date().toISOString(),
    });
  });
}

module.exports = router;
module.exports.migrateDemoAccounts = migrateDemoAccounts;
module.exports.seedDemoStaffAccounts = seedDemoStaffAccounts;
module.exports.demoStaffAccounts = DEMO_STAFF.map(({ email, role }) => ({ email, role }));
