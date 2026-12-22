const os = require('os');
const path = require('path');
const { loadEnv } = require('../config/env');

// Load .env first so dotenv won't re-populate overridden test variables later
loadEnv();

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_super_secure_jwt_secret_key_2026';
process.env.JWT_EXPIRES_IN = '1h';
process.env.SQLITE_DB_PATH = ':memory:';
process.env.UPLOAD_DIRECTORY = path.join(os.tmpdir(), `five-guys-test-uploads-${process.pid}`);
process.env.MONGODB_URI = '';
process.env.MONGO_URI = '';
