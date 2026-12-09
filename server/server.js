const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const express = require('express');
const cors = require('cors');
const { ensureDataFiles } = require('./src/services/json-store');
const { errorHandler, notFoundHandler } = require('./src/middleware/error-handler');
const { secret } = require('./src/middleware/auth');
const apiRoutes = require('./src/routes');

const app = express();
const configuredPort = process.env.PORT;
const port = configuredPort === undefined ? 3000 : Number(configuredPort);
if (!Number.isInteger(port) || port < 0 || port > 65535) {
  throw new Error('PORT must be an integer between 0 and 65535.');
}
const allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:4200,http://127.0.0.1:4200')
  .split(',')
  .map((origin) => origin.trim());

app.disable('x-powered-by');
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(Object.assign(new Error('Origin is not allowed by CORS.'), { status: 403 }));
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(express.json({ limit: '1mb' }));
app.get('/api/health', (_req, res) => res.json({ data: { status: 'ok' } }));
app.use('/api', apiRoutes);
app.use(notFoundHandler);
app.use(errorHandler);

async function start(listenPort = port, { seedDemoAccounts = process.env.RMS_DISABLE_DEMO_ACCOUNTS !== 'true' } = {}) {
  if (!Number.isInteger(listenPort) || listenPort < 0 || listenPort > 65535) {
    throw new Error('The listening port must be an integer between 0 and 65535.');
  }
  if (process.env.NODE_ENV === 'production') secret();
  await ensureDataFiles();
  await apiRoutes.migrateDemoAccounts();
  if (seedDemoAccounts && process.env.NODE_ENV !== 'production') {
    await apiRoutes.seedDemoStaffAccounts();
  }
  return new Promise((resolve, reject) => {
    const server = app.listen(listenPort, () => {
      console.log(`Restaurant API listening on http://localhost:${listenPort}`);
      resolve(server);
    });
    server.once('error', reject);
  });
}

if (require.main === module) {
  start().catch((error) => {
    console.error('Unable to initialize the configured data store.', error);
    process.exitCode = 1;
  });
}

module.exports = { app, start };
