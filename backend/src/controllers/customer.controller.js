const asyncHandler = require('../middleware/async-handler');
const { fail, pickAndValidate } = require('../middleware/validate');
const { priceItems } = require('./orders.controller');
const store = require('../services/json-store');

const round = (amount) => Math.round((amount + Number.EPSILON) * 100) / 100;

const listOrders = asyncHandler(async (req, res) => {
  const orders = (await store.list('orders')).filter((order) => order.customerId === req.user.id)
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  const orderIds = new Set(orders.map((order) => order.id));
  const invoices = (await store.list('invoices')).filter((invoice) => invoice.customerId === req.user.id
    || orderIds.has(invoice.orderId));
  res.json({ data: { orders, invoices } });
});

const createOrder = asyncHandler(async (req, res) => {
  const input = pickAndValidate(req.body, {
    items: { type: 'array', required: true },
    notes: { type: 'string', maxLength: 500 },
    supplyStateCode: { type: 'string', maxLength: 2 },
  });
  const pricing = await priceItems(input.items, input.supplyStateCode);
  const now = new Date().toISOString();
  const order = await store.create('orders', {
    ...pricing,
    tableId: 'online',
    tableName: 'Online order',
    status: 'pending',
    createdAt: now,
    updatedAt: now,
    createdBy: req.user.id,
    customerId: req.user.id,
    ...(input.notes ? { notes: input.notes } : {}),
  });
  const invoice = await store.create('invoices', {
    orderId: order.id,
    customerId: req.user.id,
    tableName: order.tableName,
    items: order.items,
    subtotal: order.subtotal,
    tax: order.tax,
    cgst: order.cgst,
    sgst: order.sgst,
    igst: order.igst,
    gstType: order.gstType,
    gstBreakdown: order.gstBreakdown,
    supplyStateCode: order.supplyStateCode,
    serviceCharge: order.serviceCharge,
    total: order.total,
    status: 'unpaid',
    createdAt: now,
  });
  res.status(201).json({ data: { order, invoice } });
});

const createPayment = asyncHandler(async (req, res) => {
  const input = pickAndValidate(req.body, {
    method: { type: 'enum', required: true, values: ['cash', 'card', 'upi', 'qr_code', 'debit_card', 'credit_card', 'net_banking'] },
  });
  const invoiceId = req.params.invoiceId;
  const current = await store.find('invoices', invoiceId);
  if (!current || current.customerId !== req.user.id) {
    throw Object.assign(new Error('Invoice was not found.'), { status: 404 });
  }
  await store.withLock(`invoice-order:${current.orderId}`, async () => {
    const invoice = await store.find('invoices', invoiceId);
    if (!invoice || invoice.customerId !== req.user.id) {
      throw Object.assign(new Error('Invoice was not found.'), { status: 404 });
    }
    if (!['unpaid', 'partial'].includes(invoice.status)) {
      throw Object.assign(new Error('This invoice is not awaiting payment.'), { status: 409 });
    }
    const payments = await store.list('payments');
    const paid = payments.filter((payment) => payment.invoiceId === invoice.id)
      .reduce((sum, payment) => sum + payment.amount, 0);
    const amount = round(invoice.total - paid);
    if (amount <= 0) throw Object.assign(new Error('This invoice is already paid.'), { status: 409 });
    const payment = await store.create('payments', {
      invoiceId: invoice.id,
      amount,
      method: input.method === 'card' ? 'credit_card' : input.method,
      paidAt: new Date().toISOString(),
      demo: true,
    });
    const updatedInvoice = await store.update('invoices', invoice.id, { status: 'paid' });
    res.status(201).json({
      data: { payment, invoice: updatedInvoice },
      message: 'Demo payment recorded. No money was transferred.',
    });
  });
});

module.exports = { createOrder, createPayment, listOrders };
