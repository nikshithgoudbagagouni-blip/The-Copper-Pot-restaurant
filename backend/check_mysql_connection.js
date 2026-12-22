const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const mysql = require('mysql2/promise');

async function checkConnection() {
  const host = process.env.DB_HOST || 'localhost';
  const port = parseInt(process.env.DB_PORT, 10) || 3306;
  const user = process.env.DB_USER || 'root';
  const password = process.env.DB_PASSWORD || '';
  const database = process.env.DB_NAME || 'prakriti_restaurant';

  console.log('========================================================');
  console.log('MYSQL CONNECTION DIAGNOSTIC TOOL');
  console.log('========================================================');
  console.log(`Host:     ${host}`);
  console.log(`Port:     ${port}`);
  console.log(`User:     ${user}`);
  console.log(`Database: ${database}`);
  console.log(`Password: ${password ? '*** (Configured)' : '[EMPTY / NOT CONFIGURED]'}`);
  console.log('--------------------------------------------------------');

  try {
    console.log(`[1/3] Attempting TCP connection to MySQL at ${host}:${port}...`);
    const conn = await mysql.createConnection({
      host,
      port,
      user,
      password,
      connectTimeout: 5000
    });
    console.log('✓ Successfully authenticated to MySQL Server!');

    console.log(`[2/3] Checking database "${database}"...`);
    await conn.query(`CREATE DATABASE IF NOT EXISTS \`${database}\``);
    await conn.query(`USE \`${database}\``);
    console.log(`✓ Database "${database}" is ready.`);

    console.log('[3/3] Inspecting existing tables...');
    const [tables] = await conn.query('SHOW TABLES');
    const tableNames = tables.map(t => Object.values(t)[0]);
    console.log(`✓ Found ${tableNames.length} tables in database: ${tableNames.join(', ') || 'None (ready for auto-migration)'}`);

    await conn.end();
    console.log('--------------------------------------------------------');
    console.log('RESULT: MySQL connection test SUCCESSFUL!');
    console.log('========================================================');
    process.exit(0);
  } catch (err) {
    console.error('--------------------------------------------------------');
    console.error('RESULT: MySQL connection FAILED!');
    console.error(`Error Code:    ${err.code || 'UNKNOWN'}`);
    console.error(`Error Number:  ${err.errno || 'N/A'}`);
    console.error(`SQL State:     ${err.sqlState || 'N/A'}`);
    console.error(`Error Message: ${err.message}`);
    console.log('--------------------------------------------------------');

    if (err.code === 'ER_ACCESS_DENIED_ERROR') {
      console.log('DIAGNOSIS: Authentication failed for user "' + user + '".');
      console.log('ACTION REQUIRED: Set your MySQL root password in backend\\.env:');
      console.log('  DB_PASSWORD=your_actual_mysql_password');
    } else if (err.code === 'ECONNREFUSED') {
      console.log('DIAGNOSIS: MySQL server is not accepting connections on ' + host + ':' + port + '.');
      console.log('ACTION REQUIRED: Start MySQL Windows Service (services.msc -> MySQL80).');
    }
    console.log('========================================================');
    process.exit(1);
  }
}

checkConnection();
