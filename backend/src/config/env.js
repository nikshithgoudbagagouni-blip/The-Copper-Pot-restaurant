const path = require('path');
const dotenv = require('dotenv');

const BACKEND_ROOT = path.resolve(__dirname, '..', '..');

let envLoaded = false;

function loadEnv() {
  if (!envLoaded) {
    dotenv.config({ path: path.join(BACKEND_ROOT, '.env') });
    envLoaded = true;
  }
}

function getJwtSecret() {
  loadEnv();
  const secret = (process.env.JWT_SECRET || '').trim();
  if (!secret || secret.length < 16) {
    throw new Error(
      'FATAL CONFIG ERROR: JWT_SECRET environment variable is missing or shorter than 16 characters. Set JWT_SECRET in backend/.env.'
    );
  }
  return secret;
}

function getEnvConfig() {
  loadEnv();
  const uploadDirRaw = process.env.UPLOAD_DIRECTORY || './uploads';
  const uploadDir = path.isAbsolute(uploadDirRaw)
    ? uploadDirRaw
    : path.resolve(BACKEND_ROOT, uploadDirRaw);

  const sqliteRaw = process.env.SQLITE_DB_PATH || './src/database/restaurant_learning.sqlite';
  const sqlitePath = sqliteRaw === ':memory:' || path.isAbsolute(sqliteRaw)
    ? sqliteRaw
    : path.resolve(BACKEND_ROOT, sqliteRaw);

  return {
    nodeEnv: process.env.NODE_ENV || 'development',
    port: parseInt(process.env.PORT, 10) || 5000,
    frontendPort: parseInt(process.env.FRONTEND_PORT, 10) || 5173,
    frontendUrl: (process.env.FRONTEND_URL || '').trim(),
    publicAppUrl: (process.env.PUBLIC_APP_URL || '').trim().replace(/\/+$/, ''),
    corsOrigins: (process.env.CORS_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    mysql: {
      host: process.env.MYSQL_HOST || process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.MYSQL_PORT || process.env.DB_PORT, 10) || 3306,
      user: process.env.MYSQL_USER || process.env.DB_USER || 'root',
      password: process.env.MYSQL_PASSWORD !== undefined
        ? process.env.MYSQL_PASSWORD
        : (process.env.DB_PASSWORD || ''),
      database: process.env.MYSQL_DATABASE || process.env.DB_NAME || 'prakriti_restaurant'
    },
    jwt: {
      secret: getJwtSecret(),
      expiresIn: process.env.JWT_EXPIRES_IN || '24h'
    },
    mongodbUri: (process.env.MONGODB_URI || process.env.MONGO_URI || '').trim(),
    sqlitePath,
    uploadDir,
    backendRoot: BACKEND_ROOT
  };
}

module.exports = {
  BACKEND_ROOT,
  loadEnv,
  getJwtSecret,
  getEnvConfig
};
