
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const ARCHIVOS_SQL = [
  'motos_erp_kardex.sql',
  'funcionTrigger.sql',
  'motos_erp_crud_public.sql',
  'seed.sql'
];

const MARCADOR_PRUEBAS_CRUD = '-- LLAMADO DE LAS FUNCIONES -- PRUEBA DE LAS FUNCIONES';

function prepararSql(nombre, contenido) {
  let sql = contenido;

  // En motos_erp_crud_public.sql recortar el bloque final de pruebas demo
  if (nombre === 'motos_erp_crud_public.sql') {
    const idx = sql.indexOf(MARCADOR_PRUEBAS_CRUD);
    if (idx !== -1) {
      sql = sql.slice(0, idx);
    }
  }

  // En Neon el usuario propietario es neondb_owner (no "postgres")
  sql = sql.replace(/OWNER\s+TO\s+postgres\s*;/gi, 'OWNER TO CURRENT_USER;');
  return sql;
}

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

    const check = await client.query(`SELECT to_regclass('public.ubicaciones') AS tabla`);
    const esquemaExiste = Boolean(check.rows[0]?.tabla);

    for (const nombre of ARCHIVOS_SQL) {
      if (nombre === 'motos_erp_kardex.sql' && esquemaExiste) {
        console.log(`[DB:INIT] Omitiendo ${nombre} (las tablas ya existen).`);
        continue;
      }
      const ruta = path.resolve(__dirname, nombre);
      if (!fs.existsSync(ruta)) {
        throw new Error(`No se encontró el archivo SQL: ${nombre}`);
      }
      const sql = prepararSql(nombre, fs.readFileSync(ruta, 'utf8'));
      console.log(`[DB:INIT] Ejecutando ${nombre}...`);
      await client.query(sql);
      console.log(`[DB:INIT] OK: ${nombre}`);
    }

    console.log('[DB:INIT] Base de datos inicializada correctamente y lista para Vercel.');
    console.log('[DB:INIT] Usuario inicial: admin / admin123 (cambia la contraseña apenas ingreses).');
  } finally {
    await client.end().catch(() => {});
  }
}

main().catch((err) => {
  console.error('[DB:INIT] Error inicializando la base de datos:', err.message);
  process.exit(1);
});
