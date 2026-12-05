const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const isProd = (process.env.NODE_ENV || 'development') === 'production';
const isVercel = Boolean(process.env.VERCEL);
const databaseUrl = process.env.DATABASE_URL ? String(process.env.DATABASE_URL).trim() : null;
const dbSsl =
  process.env.DB_SSL !== undefined
    ? String(process.env.DB_SSL).toLowerCase() === 'true'
    : Boolean(databaseUrl && !databaseUrl.includes('localhost') && !databaseUrl.includes('127.0.0.1'));

const jwtSecret = process.env.JWT_SECRET || (isProd ? '' : 'cambia-esto-por-un-secreto-largo');
if (isProd && !jwtSecret) {
  console.error('[CONFIG] ADVERTENCIA CRÍTICA: Falta definir JWT_SECRET en las variables de entorno de producción.');
}

const config = {
  port: parseInt(process.env.PORT || '3000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd,
  isVercel,
  db: {
    connectionString: databaseUrl,
    ssl: dbSsl,
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    database: process.env.DB_NAME || 'kiro_motos',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || ''
  },
  jwt: {
    secret: jwtSecret || 'fallback-temporal-configurar-jwt-secret',
    expiresIn: process.env.JWT_EXPIRES || '8h'
  },
  empresaNombre: process.env.EMPRESA_NOMBRE || 'Moto Repuestos Osorio',
  monedaBaseDefecto: 'USD'
};

module.exports = config;
