const assert = require('node:assert/strict');
const { test } = require('node:test');
const { calculateGst } = require('../src/services/gst');

test('calculates equal CGST and SGST for intra-state restaurant sales', () => {
  const gst = calculateGst([{ unitPrice: 100, quantity: 1, taxRate: 0.18 }], '27');
  assert.equal(gst.tax, 18);
  assert.equal(gst.cgst, 9);
  assert.equal(gst.sgst, 9);
  assert.equal(gst.igst, 0);
  assert.equal(gst.gstType, 'CGST + SGST');
  assert.deepEqual(gst.gstBreakdown, [{
    rate: 0.18, taxableValue: 100, taxAmount: 18, cgst: 9, sgst: 9, igst: 0,
  }]);
});

test('calculates IGST for inter-state sales and retains per-rate breakdowns', () => {
  const gst = calculateGst([
    { unitPrice: 100, quantity: 2, taxRate: 0.05 },
    { unitPrice: 100, quantity: 1, taxRate: 0.18 },
  ], '29');
  assert.equal(gst.tax, 28);
  assert.equal(gst.cgst, 0);
  assert.equal(gst.sgst, 0);
  assert.equal(gst.igst, 28);
  assert.equal(gst.gstType, 'IGST');
  assert.deepEqual(gst.gstBreakdown.map(({ rate, taxableValue, igst }) => ({ rate, taxableValue, igst })), [
    { rate: 0.05, taxableValue: 200, igst: 10 },
    { rate: 0.18, taxableValue: 100, igst: 18 },
  ]);
});

test('rejects invalid Indian state codes', () => {
  assert.throws(() => calculateGst([], 'Maharashtra'), { status: 400 });
});
