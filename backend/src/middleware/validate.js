function fail(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

function pickAndValidate(body, schema, { partial = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw fail('Request body must be an object.');
  const allowed = new Set(Object.keys(schema));
  const unknown = Object.keys(body).filter((key) => !allowed.has(key));
  if (unknown.length) throw fail(`Unsupported field(s): ${unknown.join(', ')}.`);
  const result = {};
  for (const [field, rules] of Object.entries(schema)) {
    const value = body[field];
    if (value === undefined) {
      if (rules.required && !partial) throw fail(`${field} is required.`);
      continue;
    }
    if (rules.type === 'string') {
      if (typeof value !== 'string' || (rules.minLength && value.trim().length < rules.minLength) || (rules.maxLength && value.length > rules.maxLength)) {
        throw fail(`${field} must be a valid string.`);
      }
      result[field] = rules.trim === false ? value : value.trim();
    } else if (rules.type === 'number') {
      if (typeof value !== 'number' || !Number.isFinite(value) || (rules.min !== undefined && value < rules.min) || (rules.max !== undefined && value > rules.max)) {
        throw fail(`${field} must be a valid number${rules.min !== undefined ? ` >= ${rules.min}` : ''}.`);
      }
      result[field] = value;
    } else if (rules.type === 'boolean') {
      if (typeof value !== 'boolean') throw fail(`${field} must be true or false.`);
      result[field] = value;
    } else if (rules.type === 'array') {
      if (!Array.isArray(value)) throw fail(`${field} must be an array.`);
      result[field] = value;
    } else if (rules.type === 'enum') {
      if (!rules.values.includes(value)) throw fail(`${field} must be one of: ${rules.values.join(', ')}.`);
      result[field] = value;
    }
  }
  return result;
}

function validateId(req, _res, next) {
  if (!req.params.id || req.params.id.length > 100) return next(fail('A valid record ID is required.'));
  return next();
}

module.exports = { fail, pickAndValidate, validateId };
