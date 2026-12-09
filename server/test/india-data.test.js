const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const { test } = require('node:test');

const dataDirectory = path.join(__dirname, '..', 'src', 'data');
const requiredItems = [
  'Paneer Tikka', 'Chicken Tikka', 'Veg Manchurian', 'Hara Bhara Kebab',
  'Butter Chicken', 'Paneer Butter Masala', 'Dal Makhani', 'Chicken Biryani',
  'Veg Biryani', 'Kadai Paneer', 'Roti', 'Butter Naan', 'Gulab Jamun',
  'Rasmalai', 'Kheer', 'Gajar Ka Halwa', 'Masala Chai', 'Mango Lassi',
  'Sweet Lassi', 'Fresh Lime Soda', 'Cold Coffee',
];

test('JSON menu includes all requested Indian items, INR numbers, and configurable GST rates', async () => {
  const [menu, categories] = await Promise.all([
    readFile(path.join(dataDirectory, 'menu-items.json'), 'utf8').then(JSON.parse),
    readFile(path.join(dataDirectory, 'categories.json'), 'utf8').then(JSON.parse),
  ]);
  assert.deepEqual(menu.map((item) => item.name), requiredItems);
  assert.ok(menu.every((item) => Number.isFinite(item.price) && item.price > 0));
  assert.ok(menu.every((item) => [0.05, 0.12, 0.18, 0.28].includes(item.taxRate)));
  assert.deepEqual(categories.map((category) => category.name), ['Starters', 'Main Course', 'Desserts', 'Beverages']);
});
