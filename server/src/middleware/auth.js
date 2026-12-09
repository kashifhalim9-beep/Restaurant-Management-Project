const jwt = require('jsonwebtoken');
const store = require('../services/json-store');
const asyncHandler = require('./async-handler');

function secret() {
  if (process.env.NODE_ENV === 'production'
    && (!process.env.JWT_SECRET || Buffer.byteLength(process.env.JWT_SECRET) < 32)) {
    throw new Error('JWT_SECRET must contain at least 32 bytes in production.');
  }
  return process.env.JWT_SECRET || 'development-only-change-this-secret';
}

const requireAuth = asyncHandler(async (req, _res, next) => {
  const authorization = req.get('authorization') || '';
  const parts = authorization.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer') {
    const error = new Error('Authentication is required.');
    error.status = 401;
    throw error;
  }
  let claims;
  try {
    claims = jwt.verify(parts[1], secret(), {
      algorithms: ['HS256'],
      issuer: 'restaurant-management-api',
    });
  } catch {
    const error = new Error('The access token is invalid or expired.');
    error.status = 401;
    throw error;
  }
  const user = await store.find('users', claims.sub);
  if (!user || !user.active || (claims.ver ?? 0) !== (user.tokenVersion ?? 0)) {
    const error = new Error('This account is unavailable.');
    error.status = 401;
    throw error;
  }
  req.user = { id: user.id, name: user.name, email: user.email, role: user.role };
  next();
});

function allowRoles(roles) {
  return (req, _res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      const error = new Error('You do not have permission to perform this action.');
      error.status = 403;
      return next(error);
    }
    return next();
  };
}

module.exports = { allowRoles, requireAuth, secret };
