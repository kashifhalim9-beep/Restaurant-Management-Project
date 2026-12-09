const asyncHandler = require('../middleware/async-handler');
const { fail, pickAndValidate } = require('../middleware/validate');
const { priceItems } = require('./orders.controller');
const store = require('../services/json-store');

const round = (amount) => Math.round((amount + Number.EPSILON) * 100) / 100;
const RESERVATION_DURATION_MS = 2 * 60 * 60 * 1000;

const listTables = asyncHandler(async (_req, res) => {
  const tables = (await store.list('tables'))
    .filter((table) => table.status === 'available')
    .map(({ id, name, capacity, section }) => ({ id, name, capacity, section, status: 'available' }));
  res.json({ data: tables });
});

const listReservations = asyncHandler(async (req, res) => {
  const tables = new Map((await store.list('tables')).map((table) => [table.id, table.name]));
  const reservations = (await store.list('reservations'))
    .filter((reservation) => reservation.customerId === req.user.id)
    .sort((left, right) => right.date.localeCompare(left.date))
    .map((reservation) => ({ ...reservation, tableName: tables.get(reservation.tableId) ?? 'Unavailable' }));
  res.json({ data: reservations });
});

const createReservation = asyncHandler(async (req, res) => {
  const input = pickAndValidate(req.body, {
    date: { type: 'string', required: true, minLength: 10, maxLength: 40 },
    partySize: { type: 'number', required: true, min: 1, max: 30 },
    tableId: { type: 'string', required: true, minLength: 1, maxLength: 100 },
    phone: { type: 'string', required: true, minLength: 5, maxLength: 30 },
    notes: { type: 'string', maxLength: 500 },
  });
  const reservationTime = Date.parse(input.date);
  if (Number.isNaN(reservationTime)) throw fail('date must be a valid date and time.');
  if (reservationTime <= Date.now()) throw fail('Reservation date and time must be in the future.');

  const reservation = await store.withLock(`customer-reservation:${input.tableId}`, async () => {
    const table = await store.find('tables', input.tableId);
    if (!table || table.status !== 'available') {
      throw Object.assign(new Error('The selected table is no longer available.'), { status: 409 });
    }
    if (input.partySize > table.capacity) {
      throw fail('The selected table does not have enough seats for your party.');
    }
    const reservations = await store.list('reservations');
    const overlaps = reservations.some((existing) => {
      if (existing.tableId !== table.id || !['confirmed', 'seated'].includes(existing.status)) return false;
      const existingTime = Date.parse(existing.date);
      return Number.isFinite(existingTime)
        && existingTime < reservationTime + RESERVATION_DURATION_MS
        && existingTime + RESERVATION_DURATION_MS > reservationTime;
    });
    if (overlaps) {
      throw Object.assign(new Error('This table is already booked around that time. Choose another table or time.'), { status: 409 });
    }
    const created = await store.create('reservations', {
      guestName: req.user.name,
      phone: input.phone,
      date: new Date(reservationTime).toISOString(),
      partySize: input.partySize,
      tableId: table.id,
      status: 'confirmed',
      customerId: req.user.id,
      ...(input.notes ? { notes: input.notes } : {}),
    });
    return { ...created, tableName: table.name };
  });
  res.status(201).json({ data: reservation });
});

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
  const result = await store.withLock(`customer-order:${req.user.id}`, async () => {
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
    return { order, invoice };
  });
  res.status(201).json({ data: result });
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
  const paymentResult = await store.withLock(`invoice-order:${current.orderId}`, async () => {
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
    return { payment, invoice: updatedInvoice };
  });
  res.status(201).json({
    data: paymentResult,
    message: 'Demo payment recorded. No money was transferred.',
  });
});

module.exports = { createOrder, createPayment, createReservation, listOrders, listReservations, listTables };
