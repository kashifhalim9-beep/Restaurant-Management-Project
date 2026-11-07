const asyncHandler = require('../middleware/async-handler');
const store = require('../services/json-store');

const summary = asyncHandler(async (_req, res) => {
  const [orders, invoices, payments, tables] = await Promise.all([
    store.list('orders'),
    store.list('invoices'),
    store.list('payments'),
    store.list('tables'),
  ]);
  const today = indiaDateKey(new Date());
  const paidToday = payments.filter((payment) => indiaDateKey(new Date(payment.paidAt)) === today);
  const paidInvoiceIds = new Set(paidToday.map((payment) => payment.invoiceId));
  const paidInvoicesToday = invoices.filter((invoice) => invoice.status === 'paid' && paidInvoiceIds.has(invoice.id));
  const activeOrdersToday = orders.filter((order) => indiaDateKey(new Date(order.createdAt)) === today && order.status !== 'cancelled');
  const revenue = paidToday.reduce((sum, payment) => sum + payment.amount, 0);
  const completedInvoiceTotal = paidInvoicesToday.reduce((sum, invoice) => sum + invoice.total, 0);
  const sales = new Map();
  for (const order of activeOrdersToday) {
    for (const item of order.items) sales.set(item.name, (sales.get(item.name) || 0) + item.quantity);
  }
  const occupied = tables.filter((table) => table.status === 'occupied' || table.status === 'billed').length;
  res.json({
    data: {
      revenue,
      totalOrders: activeOrdersToday.length,
      averageTicket: paidInvoicesToday.length ? completedInvoiceTotal / paidInvoicesToday.length : 0,
      occupancyRate: tables.length ? occupied / tables.length : 0,
      topSellingItems: [...sales.entries()]
        .map(([name, quantity]) => ({ name, quantity }))
        .sort((a, b) => b.quantity - a.quantity)
        .slice(0, 10),
    },
  });
});

function indiaDateKey(date) {
  const parts = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

module.exports = { summary };
