const BUSINESS_STATE_CODE = process.env.RMS_BUSINESS_STATE_CODE || '27';

function calculateGst(items, supplyStateCode = BUSINESS_STATE_CODE) {
  if (!/^\d{2}$/.test(BUSINESS_STATE_CODE) || !/^\d{2}$/.test(supplyStateCode)) {
    throw Object.assign(new Error('Supply state must be a valid two-digit Indian state code.'), { status: 400 });
  }
  const intraState = supplyStateCode === BUSINESS_STATE_CODE;
  const grouped = new Map();
  for (const item of items) {
    const taxableValue = round(item.unitPrice * item.quantity);
    const rate = item.taxRate;
    const group = grouped.get(rate) || { rate, taxableValue: 0 };
    group.taxableValue = round(group.taxableValue + taxableValue);
    grouped.set(rate, group);
  }
  const gstBreakdown = [...grouped.values()].map(({ rate, taxableValue }) => {
    const taxAmount = round(taxableValue * rate);
    const cgst = intraState ? round(taxAmount / 2) : 0;
    const sgst = intraState ? round(taxAmount - cgst) : 0;
    return { rate, taxableValue, taxAmount, cgst, sgst, igst: intraState ? 0 : taxAmount };
  });
  const tax = round(gstBreakdown.reduce((sum, item) => sum + item.taxAmount, 0));
  const cgst = round(gstBreakdown.reduce((sum, item) => sum + item.cgst, 0));
  const sgst = round(gstBreakdown.reduce((sum, item) => sum + item.sgst, 0));
  return {
    tax,
    cgst,
    sgst,
    igst: intraState ? 0 : tax,
    gstType: intraState ? 'CGST + SGST' : 'IGST',
    businessStateCode: BUSINESS_STATE_CODE,
    supplyStateCode,
    gstBreakdown,
  };
}

function round(amount) {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

module.exports = { BUSINESS_STATE_CODE, calculateGst };
