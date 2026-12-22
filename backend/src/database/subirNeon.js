const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const { Client } = require('pg');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

async function main() {
  const databaseUrl = (process.argv[2] || process.env.DATABASE_URL || '').trim();
  if (!databaseUrl) {
    console.error('Falta DATABASE_URL.');
    console.error('Uso:');
    console.error('  1) Agrega DATABASE_URL=... en backend/.env y ejecuta:');
    console.error('     node backend/src/database/subirNeon.js');
    console.error('  2) O pásala como argumento:');
    console.error('     node backend/src/database/subirNeon.js "postgresql://usuario:clave@host/neondb?sslmode=require"');
    process.exit(1);
  }

  const sqlDir = path.join(__dirname, 'sql');
  const sqlFiles = fs
    .readdirSync(sqlDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  if (sqlFiles.length === 0) {
    console.error(`No se encontraron archivos .sql en ${sqlDir}`);
    process.exit(1);
  }

  const isLocal = /localhost|127\.0\.0\.1/i.test(databaseUrl);
  const client = new Client({
    connectionString: databaseUrl,
    ssl: isLocal ? false : { rejectUnauthorized: false }
  });

  try {
    console.log('[DB-INIT] Conectando a la base de datos...');
    await client.connect();

    for (const file of sqlFiles) {
      const fullPath = path.join(sqlDir, file);
      const sql = fs.readFileSync(fullPath, 'utf8');
      console.log(`[DB-INIT] Ejecutando ${file}...`);
      await client.query(sql);
    }

    const { rows } = await client.query(
      "SELECT COUNT(*)::int AS total_tablas FROM information_schema.tables WHERE table_schema = 'public'"
    );
    const { rows: adminRows } = await client.query(
      "SELECT usuario, correo FROM usuarios WHERE usuario = 'admin'"
    );

    console.log(`[DB-INIT] Listo. Tablas creadas en public: ${rows[0].total_tablas}`);
    console.log('[DB-INIT] Usuario inicial verificado:', adminRows[0] || 'no encontrado');
  } catch (err) {
    console.error('[DB-INIT] Error al inicializar la BD:', err.message);
    if (err.detail) console.error('Detalle:', err.detail);
    if (err.where) console.error('Ubicación:', err.where);
    process.exitCode = 1;
  } finally {
    await client.end().catch(() => {});
  }
}

main();
