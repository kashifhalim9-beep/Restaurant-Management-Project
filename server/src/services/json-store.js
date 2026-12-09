const configuredStorage = process.env.RMS_STORAGE?.trim().toLowerCase();
if (configuredStorage && !['json', 'mongodb'].includes(configuredStorage)) {
  throw new Error('RMS_STORAGE must be either "mongodb" or "json".');
}

const storage = configuredStorage || (process.env.NODE_ENV === 'test' ? 'json' : 'mongodb');

module.exports = storage === 'json'
  ? require('./json-file-store')
  : require('./mongo-store');
