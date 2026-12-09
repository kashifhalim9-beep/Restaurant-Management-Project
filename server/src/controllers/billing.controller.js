const asyncHandler = require('../middleware/async-handler');
const { fail, pickAndValidate } = require('../middleware/validate');
const store = require('../services/json-store');

const listInvoices = asyncHandler(async (_req, res) => res.json({ data: await store.list('invoices') }));

const createInvoice = asyncHandler(async (req, res) => {
  const { orderId } = pickAndValidate(req.body, {
    orderId: { type: 'string', required: true, minLength: 1, maxLength: 100 },
  });
  const result = await store.withLock(`invoice-order:${orderId}`, async () => {
    const order = await store.find('orders', orderId);
    if (!order || order.status === 'cancelled') throw fail('A valid, non-cancelled order is required for invoicing.');
    const previous = (await store.list('invoices')).filter((invoice) => invoice.orderId === orderId);
    if (previous.some((invoice) => invoice.status === 'paid')) {
      throw Object.assign(new Error('This order already has a paid invoice.'), { status: 409 });
    }
    const existing = previous.find((invoice) => ['unpaid', 'partial'].includes(invoice.status));
    if (existing) {
      return { invoice: existing, created: false };
    }
    const invoice = await store.create('invoices', {
      orderId: order.id,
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
      createdAt: new Date().toISOString(),
    });
    return { invoice, created: true };
  });
  res.status(result.created ? 201 : 200).json({ data: result.invoice });
});

const updateInvoice = asyncHandler(async (req, res) => {
  const { status } = pickAndValidate(req.body, {
    status: { type: 'enum', required: true, values: ['void'] },
  });
  const current = await store.find('invoices', req.params.id);
  if (!current) throw Object.assign(new Error('Invoice was not found.'), { status: 404 });
  const updatedInvoice = await store.withLock(`invoice-order:${current.orderId}`, async () => {
    const invoice = await store.find('invoices', req.params.id);
    if (!invoice) throw Object.assign(new Error('Invoice was not found.'), { status: 404 });
    if (!['unpaid', 'partial'].includes(invoice.status)) throw Object.assign(new Error('Only unpaid invoices can be voided.'), { status: 409 });
    if ((await store.list('payments')).some((payment) => payment.invoiceId === invoice.id)) {
      throw Object.assign(new Error('Remove associated payment records before voiding this invoice.'), { status: 409 });
    }
    return store.update('invoices', invoice.id, { status });
  });
  res.json({ data: updatedInvoice });
});

const removeInvoice = asyncHandler(async (req, res) => {
  const current = await store.find('invoices', req.params.id);
  if (!current) throw Object.assign(new Error('Invoice was not found.'), { status: 404 });
  await store.withLock(`invoice-order:${current.orderId}`, async () => {
    const invoice = await store.find('invoices', req.params.id);
    if (!invoice) throw Object.assign(new Error('Invoice was not found.'), { status: 404 });
    if (invoice.status === 'paid') throw Object.assign(new Error('Paid invoices cannot be deleted.'), { status: 409 });
    if ((await store.list('payments')).some((payment) => payment.invoiceId === invoice.id)) {
      throw Object.assign(new Error('Remove associated payment records before deleting this invoice.'), { status: 409 });
    }
    await store.remove('invoices', invoice.id);
  });
  res.json({ data: null });
});

const listPayments = asyncHandler(async (_req, res) => res.json({ data: await store.list('payments') }));

const createPayment = asyncHandler(async (req, res) => {
  const input = pickAndValidate(req.body, {
    invoiceId: { type: 'string', required: true, minLength: 1, maxLength: 100 },
    amount: { type: 'number', required: true, min: 0.01 },
    method: { type: 'enum', required: true, values: ['cash', 'card', 'upi', 'qr_code', 'debit_card', 'credit_card', 'net_banking'] },
  });
  if (Math.round(input.amount * 100) !== input.amount * 100) throw fail('Payment amounts may have at most two decimal places.');
  const current = await store.find('invoices', input.invoiceId);
  if (!current) throw fail('A valid unpaid invoice is required.');
  const paymentResult = await store.withLock(`invoice-order:${current.orderId}`, async () => {
    const invoice = await store.find('invoices', current.id);
    if (!invoice || !['unpaid', 'partial'].includes(invoice.status)) throw fail('A valid unpaid invoice is required.');
    const payments = await store.list('payments');
    const paidSoFar = payments.filter((payment) => payment.invoiceId === invoice.id).reduce((sum, payment) => sum + payment.amount, 0);
    const balance = Math.round((invoice.total - paidSoFar) * 100) / 100;
    if (input.amount > balance) throw fail('Payment amount cannot exceed the remaining invoice balance.');
    const payment = await store.create('payments', {
      ...input,
      method: input.method === 'card' ? 'credit_card' : input.method,
      paidAt: new Date().toISOString(),
      demo: true,
    });
    const remaining = Math.round((balance - input.amount) * 100) / 100;
    await store.update('invoices', invoice.id, { status: remaining === 0 ? 'paid' : 'partial' });
    const order = await store.find('orders', invoice.orderId);
    if (order) {
      await store.withLock(`table:${order.tableId}`, async () => {
        const currentOrder = await store.find('orders', order.id);
        const table = await store.find('tables', order.tableId);
        if (remaining === 0 && ['ready', 'served'].includes(currentOrder?.status)) {
          if (currentOrder.status === 'ready') {
            await store.update('orders', currentOrder.id, { status: 'served', updatedAt: new Date().toISOString() });
          }
          if (table?.orderId === currentOrder.id) {
            await store.update('tables', table.id, { status: 'available', orderId: '' });
          }
        } else if (table?.orderId === order.id) {
          await store.update('tables', table.id, { status: 'billed', orderId: order.id });
        }
      });
    }
    return payment;
  });
  res.status(201).json({
    data: paymentResult,
    message: 'Demo payment recorded. No money was transferred.',
  });
});

module.exports = { createInvoice, createPayment, listInvoices, listPayments, removeInvoice, updateInvoice };
