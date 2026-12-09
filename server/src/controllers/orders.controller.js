const asyncHandler = require('../middleware/async-handler');
const { fail, pickAndValidate } = require('../middleware/validate');
const { BUSINESS_STATE_CODE, calculateGst } = require('../services/gst');
const store = require('../services/json-store');

async function priceItems(items, supplyStateCode = BUSINESS_STATE_CODE) {
  if (!Array.isArray(items) || items.length < 1 || items.length > 100) throw fail('An order must contain between 1 and 100 items.');
  const menu = await store.list('menu-items');
  const result = items.map((item) => {
    if (!item || typeof item.menuItemId !== 'string' || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 99) {
      throw fail('Each order item needs a valid menuItemId and quantity from 1 to 99.');
    }
    if (item.notes !== undefined && (typeof item.notes !== 'string' || item.notes.length > 300)) throw fail('Item notes must be 300 characters or fewer.');
    const menuItem = menu.find((record) => record.id === item.menuItemId);
    if (!menuItem || !menuItem.available) throw fail(`Menu item ${item.menuItemId} is not available.`);
    return {
      menuItemId: menuItem.id,
      name: menuItem.name,
      quantity: item.quantity,
      unitPrice: menuItem.price,
      taxRate: menuItem.taxRate,
      notes: item.notes?.trim() || '',
    };
  });
  const subtotal = result.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const gst = calculateGst(result, supplyStateCode);
  const serviceCharge = Math.round(subtotal * 0.1 * 100) / 100;
  return {
    items: result,
    subtotal: round(subtotal),
    ...gst,
    serviceCharge,
    total: round(subtotal + gst.tax + serviceCharge),
  };
}

function round(amount) {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

function withOrderLocks(order, operation) {
  return store.withLock(`invoice-order:${order.id}`, () => store.withLock(`table:${order.tableId}`, operation));
}

const list = asyncHandler(async (req, res) => {
  const orders = await store.list('orders');
  if (req.user.role !== 'waiter') {
    res.json({ data: orders });
    return;
  }
  const assignedTables = new Set((await store.list('tables'))
    .filter((table) => table.assignedTo === req.user.id)
    .map((table) => table.id));
  res.json({ data: orders.filter((order) => assignedTables.has(order.tableId)) });
});

const get = asyncHandler(async (req, res) => {
  const order = await store.find('orders', req.params.id);
  if (!order) throw Object.assign(new Error('Order was not found.'), { status: 404 });
  if (req.user.role === 'waiter') {
    const table = await store.find('tables', order.tableId);
    if (!table || table.assignedTo !== req.user.id) {
      throw Object.assign(new Error('Waiters can only view orders for their assigned tables.'), { status: 403 });
    }
  }
  res.json({ data: order });
});

const create = asyncHandler(async (req, res) => {
  const input = pickAndValidate(req.body, {
    tableId: { type: 'string', required: true, minLength: 1, maxLength: 100 },
    tableName: { type: 'string', required: true, minLength: 1, maxLength: 30 },
    items: { type: 'array', required: true },
    supplyStateCode: { type: 'string', maxLength: 2 },
    createdBy: { type: 'string', maxLength: 100 },
    notes: { type: 'string', maxLength: 500 },
  });
  const order = await store.withLock(`table:${input.tableId}`, async () => {
    const table = await store.find('tables', input.tableId);
    if (!table || !['available', 'reserved'].includes(table.status)) throw fail('The selected table is not available.');
    if (req.user.role === 'waiter' && table.assignedTo !== req.user.id) {
      throw Object.assign(new Error('Waiters may only open orders for their assigned tables.'), { status: 403 });
    }
    const pricing = await priceItems(input.items, input.supplyStateCode);
    const now = new Date().toISOString();
    const created = await store.create('orders', {
      ...pricing,
      tableId: table.id,
      tableName: table.name,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
      createdBy: req.user.id,
      ...(input.notes ? { notes: input.notes } : {}),
    });
    await store.update('tables', table.id, { status: 'occupied', orderId: created.id });
    return created;
  });
  res.status(201).json({ data: order });
});

const update = asyncHandler(async (req, res) => {
  const initial = await store.find('orders', req.params.id);
  if (!initial) throw Object.assign(new Error('Order was not found.'), { status: 404 });
  const updated = await withOrderLocks(initial, async () => {
    const existing = await store.find('orders', req.params.id);
    if (!existing) throw Object.assign(new Error('Order was not found.'), { status: 404 });
    if (req.user.role === 'waiter') {
      const table = await store.find('tables', existing.tableId);
      if (!table || table.assignedTo !== req.user.id) {
        throw Object.assign(new Error('Waiters can only update orders for their assigned tables.'), { status: 403 });
      }
    }
    const allowedFields = req.user.role === 'kitchen' ? ['status'] : ['status', 'items', 'notes'];
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw fail('Request body must be an object.');
    const unsupported = Object.keys(body).filter((key) => !allowedFields.includes(key));
    if (unsupported.length) throw fail(`Unsupported order field(s): ${unsupported.join(', ')}.`);
    const input = {};
    if (body.notes !== undefined) {
      input.notes = pickAndValidate({ notes: body.notes }, {
        notes: { type: 'string', maxLength: 500 },
      }, { partial: true }).notes;
    }
    if (body.items !== undefined) Object.assign(input, await priceItems(body.items, existing.supplyStateCode));
    if (body.status !== undefined) {
      if (!['pending', 'preparing', 'ready', 'served', 'cancelled'].includes(body.status)) throw fail('Invalid order status.');
      if (req.user.role === 'kitchen') {
        const kitchenTransitions = { pending: 'preparing', preparing: 'ready' };
        if (kitchenTransitions[existing.status] !== body.status) {
          throw Object.assign(new Error('Kitchen staff may only advance tickets to the next service status.'), { status: 403 });
        }
      }
      if (req.user.role === 'waiter'
        && !((existing.status === 'pending' && body.status === 'cancelled')
          || (existing.status === 'ready' && body.status === 'served'))) {
        throw Object.assign(new Error('Waiters may only cancel pending orders or mark ready orders as served.'), { status: 403 });
      }
      const transitions = {
        pending: ['preparing', 'cancelled'],
        preparing: ['ready', 'cancelled'],
        ready: ['served', 'cancelled'],
        served: [],
        cancelled: [],
      };
      if (!transitions[existing.status].includes(body.status)) {
        throw fail(`Order cannot transition from ${existing.status} to ${body.status}.`);
      }
      input.status = body.status;
    }
    if (!Object.keys(input).length) throw fail('Provide a supported order field to update.');

    const changesOrder = body.items !== undefined || body.notes !== undefined || body.status === 'cancelled';
    if (changesOrder) {
      if (existing.status !== 'pending' && (body.items !== undefined || body.notes !== undefined)) {
        throw Object.assign(new Error('Only pending orders can be edited.'), { status: 409 });
      }
      if ((await store.list('invoices')).some((invoice) => invoice.orderId === existing.id)) {
        throw Object.assign(new Error('Orders linked to an invoice cannot be edited or cancelled.'), { status: 409 });
      }
    }

    input.updatedAt = new Date().toISOString();
    const updated = await store.update('orders', existing.id, input);
    if (['served', 'cancelled'].includes(updated.status)) {
      const table = await store.find('tables', existing.tableId);
      if (table?.orderId === existing.id) {
        await store.update('tables', existing.tableId, { status: 'available', orderId: '' });
      }
    }
    return updated;
  });
  res.json({ data: updated });
});

const remove = asyncHandler(async (req, res) => {
  const initial = await store.find('orders', req.params.id);
  if (!initial) throw Object.assign(new Error('Order was not found.'), { status: 404 });
  await withOrderLocks(initial, async () => {
    const order = await store.find('orders', req.params.id);
    if (!order) throw Object.assign(new Error('Order was not found.'), { status: 404 });
    if ((await store.list('invoices')).some((invoice) => invoice.orderId === order.id)) {
      throw Object.assign(new Error('Orders linked to an invoice cannot be deleted.'), { status: 409 });
    }
    await store.remove('orders', order.id);
    const table = await store.find('tables', order.tableId);
    if (table?.orderId === order.id) {
      await store.update('tables', order.tableId, { status: 'available', orderId: '' });
    }
  });
  res.json({ data: null });
});

module.exports = { create, get, list, priceItems, remove, update };
