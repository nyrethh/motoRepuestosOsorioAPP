/**
 * Inicializador de base de datos PostgreSQL (Neon / Supabase / Local)
 * Ejecuta en orden exacto:
 *   1. motos_erp_kardex.sql
 *   2. motos_erp_crud_public.sql
 *   3. funcionTrigger.sql
 *   4. seed.sql
 *
 * Uso en PowerShell:
 *   $env:DATABASE_URL="postgres://usuario:clave@host-pooler.neon.tech/neondb?sslmode=require"
 *   npm run db:init
 */
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const ARCHIVOS_SQL = [
  'motos_erp_kardex.sql',
  'motos_erp_crud_public.sql',
  'funcionTrigger.sql',
  'seed.sql'
];

async function main() {
  const connectionString = process.env.DATABASE_URL ? String(process.env.DATABASE_URL).trim() : null;
  if (!connectionString) {
    console.error('[DB:INIT] Debes definir la variable de entorno DATABASE_URL antes de ejecutar este script.');
    process.exit(1);
  }

  const esLocal = connectionString.includes('localhost') || connectionString.includes('127.0.0.1');
  const client = new Client({
    connectionString,
    ssl: esLocal ? false : { rejectUnauthorized: false }
  });

  try {
    await client.connect();
    console.log('[DB:INIT] Conexión establecida con PostgreSQL.');

    for (const nombre of ARCHIVOS_SQL) {
      const ruta = path.resolve(__dirname, nombre);
      if (!fs.existsSync(ruta)) {
        throw new Error(`No se encontró el archivo SQL: ${nombre}`);
      }
      const sql = fs.readFileSync(ruta, 'utf8');
      console.log(`[DB:INIT] Ejecutando ${nombre}...`);
      await client.query(sql);
      console.log(`[DB:INIT] OK: ${nombre}`);
    }

    console.log('[DB:INIT] Base de datos inicializada correctamente.');
    console.log('[DB:INIT] Usuario inicial: admin / admin123 (recuerda cambiar la contraseña al ingresar).');
  } finally {
    await client.end().catch(() => {});
  }
}

main().catch((err) => {
  console.error('[DB:INIT] Error inicializando la base de datos:', err.message);
  process.exit(1);
});
