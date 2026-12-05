const { Pool } = require('pg');
const config = require('../config/environment');

const poolConfig = config.db.connectionString
  ? {
      connectionString: config.db.connectionString,
      ssl: config.db.ssl ? { rejectUnauthorized: false } : false,
      max: config.isVercel ? 5 : 20,
      idleTimeoutMillis: config.isVercel ? 10000 : 30000,
      connectionTimeoutMillis: 8000
    }
  : {
      host: config.db.host,
      port: config.db.port,
      database: config.db.database,
      user: config.db.user,
      password: config.db.password,
      ssl: config.db.ssl ? { rejectUnauthorized: false } : false,
      max: config.isVercel ? 5 : 20,
      idleTimeoutMillis: config.isVercel ? 10000 : 30000,
      connectionTimeoutMillis: 8000
    };

const pool = new Pool(poolConfig);

pool.on('error', (err) => {
  console.error('[DB] Error inesperado en cliente inactivo del pool:', err.message);
});

async function query(text, params = []) {
  return pool.query(text, params);
}

async function getClient() {
  return pool.connect();
}

async function withTransaction(callback) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const resultado = await callback(client);
    await client.query('COMMIT');
    return resultado;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackErr) {
      console.error('[DB] Error en ROLLBACK:', rollbackErr.message);
    }
    throw err;
  } finally {
    client.release();
  }
}

async function verificarConexion() {
  const { rows } = await pool.query('SELECT NOW() AS hora_servidor');
  return rows[0];
}

module.exports = {
  pool,
  query,
  getClient,
  withTransaction,
  verificarConexion
};
