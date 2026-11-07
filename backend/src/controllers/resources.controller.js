const asyncHandler = require('../middleware/async-handler');
const { fail, pickAndValidate } = require('../middleware/validate');
const store = require('../services/json-store');

const GST_RATES = [0.05, 0.12, 0.18, 0.28];

const schemas = {
  'menu-items': {
    name: { type: 'string', required: true, minLength: 2, maxLength: 100 },
    description: { type: 'string', required: true, maxLength: 500 },
    categoryId: { type: 'string', required: true, minLength: 1, maxLength: 100 },
    price: { type: 'number', required: true, min: 0 },
    taxRate: { type: 'number', required: true, min: 0, max: 1 },
    available: { type: 'boolean', required: true },
    allergens: { type: 'array', required: true },
    imageUrl: { type: 'string', maxLength: 2048 },
  },
  categories: {
    name: { type: 'string', required: true, minLength: 2, maxLength: 80 },
    description: { type: 'string', maxLength: 300 },
  },
  tables: {
    name: { type: 'string', required: true, minLength: 1, maxLength: 30 },
    capacity: { type: 'number', required: true, min: 1, max: 30 },
    status: { type: 'enum', required: true, values: ['available', 'occupied', 'reserved', 'billed'] },
    section: { type: 'string', required: true, minLength: 1, maxLength: 80 },
    orderId: { type: 'string', maxLength: 100 },
    assignedTo: { type: 'string', maxLength: 100 },
  },
  reservations: {
    guestName: { type: 'string', required: true, minLength: 2, maxLength: 100 },
    phone: { type: 'string', required: true, minLength: 5, maxLength: 30 },
    date: { type: 'string', required: true, minLength: 10, maxLength: 40 },
    partySize: { type: 'number', required: true, min: 1, max: 100 },
    tableId: { type: 'string', maxLength: 100 },
    status: { type: 'enum', required: true, values: ['confirmed', 'seated', 'cancelled'] },
    notes: { type: 'string', maxLength: 500 },
  },
};

function controllerFor(collection) {
  const schema = schemas[collection];
  if (!schema) throw new Error(`Missing validation schema for ${collection}.`);
  return {
    list: asyncHandler(async (req, res) => {
      const records = await store.list(collection);
      const visible = collection === 'tables' && req.user.role === 'waiter'
        ? records.filter((table) => table.assignedTo === req.user.id)
        : records;
      res.json({ data: visible });
    }),
    create: asyncHandler(async (req, res) => {
      if (collection === 'tables' && req.user.role === 'waiter') {
        throw Object.assign(new Error('Waiters can only manage their assigned tables.'), { status: 403 });
      }
      const input = pickAndValidate(req.body, schema);
      if (collection === 'menu-items' && input.price !== Math.round(input.price * 100) / 100) throw fail('Menu item prices may have at most two decimal places.');
      if (collection === 'menu-items' && !GST_RATES.includes(input.taxRate)) throw fail('GST rate must be 5%, 12%, 18%, or 28%.');
      if (collection === 'reservations' && Number.isNaN(Date.parse(input.date))) throw fail('date must be a valid date and time.');
      if (collection === 'tables' && (input.status !== 'available' || input.orderId)) {
        throw fail('New tables must start as available and cannot be linked to an order.');
      }
      if (collection === 'reservations' && input.tableId) {
        const table = await store.find('tables', input.tableId);
        if (!table) throw fail('The selected reservation table does not exist.');
        if (req.user.role === 'waiter' && table.assignedTo !== req.user.id) {
          throw Object.assign(new Error('Waiters may only reserve their assigned tables.'), { status: 403 });
        }
      }
      if (collection === 'tables' && input.assignedTo) {
        const assignee = await store.find('users', input.assignedTo);
        if (!assignee || !assignee.active || assignee.role !== 'waiter') throw fail('Assigned staff must be an active waiter.');
      }
      if (collection === 'menu-items') {
        const category = await store.find('categories', input.categoryId);
        if (!category) throw fail('The selected menu category does not exist.');
        if (!input.allergens.every((item) => typeof item === 'string' && item.length <= 40)) throw fail('Allergens must be short text values.');
      }
      const result = await store.create(collection, input);
      res.status(201).json({ data: result });
    }),
    update: asyncHandler(async (req, res) => {
      const updateRecord = async () => {
        const current = collection === 'tables' ? await store.find('tables', req.params.id) : null;
        if (collection === 'tables' && req.user.role === 'waiter') {
          if (!current) throw Object.assign(new Error('Table was not found.'), { status: 404 });
          if (current.assignedTo !== req.user.id) {
            throw Object.assign(new Error('Waiters can only update their assigned tables.'), { status: 403 });
          }
          const unsupported = Object.keys(req.body || {}).filter((key) => key !== 'status');
          if (unsupported.length) throw fail('Waiters may only change the status of their assigned tables.');
        }
        const input = pickAndValidate(req.body, schema, { partial: true });
        if (!Object.keys(input).length) throw fail('Provide at least one field to update.');
        if (collection === 'tables' && input.orderId !== undefined) {
          throw fail('Table order links are managed by order workflows.');
        }
        if (collection === 'tables' && current?.orderId && input.status && input.status !== current.status) {
          throw Object.assign(new Error('A table with an active order cannot change status.'), { status: 409 });
        }
        if (collection === 'menu-items' && input.price !== undefined && input.price !== Math.round(input.price * 100) / 100) {
          throw fail('Menu item prices may have at most two decimal places.');
        }
        if (collection === 'menu-items' && input.taxRate !== undefined && !GST_RATES.includes(input.taxRate)) {
          throw fail('GST rate must be 5%, 12%, 18%, or 28%.');
        }
        if (collection === 'reservations' && input.date && Number.isNaN(Date.parse(input.date))) throw fail('date must be a valid date and time.');
        if (collection === 'reservations' && input.tableId) {
          const table = await store.find('tables', input.tableId);
          if (!table) throw fail('The selected reservation table does not exist.');
          if (req.user.role === 'waiter' && table.assignedTo !== req.user.id) {
            throw Object.assign(new Error('Waiters may only reserve their assigned tables.'), { status: 403 });
          }
        }
        if (collection === 'tables' && input.assignedTo) {
          const assignee = await store.find('users', input.assignedTo);
          if (!assignee || !assignee.active || assignee.role !== 'waiter') throw fail('Assigned staff must be an active waiter.');
        }
        if (collection === 'menu-items' && input.categoryId && !(await store.find('categories', input.categoryId))) {
          throw fail('The selected menu category does not exist.');
        }
        if (collection === 'menu-items' && input.allergens && !input.allergens.every((item) => typeof item === 'string' && item.length <= 40)) {
          throw fail('Allergens must be short text values.');
        }
        return store.update(collection, req.params.id, input);
      };
      const result = collection === 'tables'
        ? await store.withLock(`table:${req.params.id}`, updateRecord)
        : await updateRecord();
      if (!result) throw Object.assign(new Error('Record was not found.'), { status: 404 });
      res.json({ data: result });
    }),
    remove: asyncHandler(async (req, res) => {
      const removeRecord = async () => {
        if (collection === 'categories') {
          const items = await store.list('menu-items');
          if (items.some((item) => item.categoryId === req.params.id)) {
            throw Object.assign(new Error('Categories containing menu items cannot be deleted.'), { status: 409 });
          }
        }
        if (collection === 'tables') {
          const table = await store.find('tables', req.params.id);
          if (!table) return null;
          if (table.orderId || ['occupied', 'billed'].includes(table.status)) {
            throw Object.assign(new Error('Tables with an active order cannot be deleted.'), { status: 409 });
          }
          if ((await store.list('orders')).some((order) => order.tableId === table.id)) {
            throw Object.assign(new Error('Tables linked to existing orders cannot be deleted.'), { status: 409 });
          }
          const reservations = await store.list('reservations');
          if (reservations.some((reservation) => reservation.tableId === table.id && reservation.status === 'confirmed')) {
            throw Object.assign(new Error('Tables with confirmed reservations cannot be deleted.'), { status: 409 });
          }
        }
        if (collection === 'menu-items') {
          const orders = await store.list('orders');
          if (orders.some((order) => order.items.some((item) => item.menuItemId === req.params.id) && !['served', 'cancelled'].includes(order.status))) {
            throw Object.assign(new Error('Menu items on active orders cannot be deleted.'), { status: 409 });
          }
        }
        return store.remove(collection, req.params.id);
      };
      const result = collection === 'tables'
        ? await store.withLock(`table:${req.params.id}`, removeRecord)
        : await removeRecord();
      if (!result) throw Object.assign(new Error('Record was not found.'), { status: 404 });
      res.json({ data: null });
    }),
  };
}

module.exports = { controllerFor };
