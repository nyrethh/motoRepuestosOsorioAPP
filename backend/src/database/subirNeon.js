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

  const sqlPath = path.join(__dirname, 'neon_init.sql');
  const sql = fs.readFileSync(sqlPath, 'utf8');

  const client = new Client({
    connectionString: databaseUrl,
    ssl: { rejectUnauthorized: false }
  });

  try {
    console.log('[NEON] Conectando a la base de datos...');
    await client.connect();
    console.log('[NEON] Ejecutando neon_init.sql (esquema + triggers + CRUD + seed)...');
    await client.query(sql);

    const { rows } = await client.query(
      "SELECT COUNT(*)::int AS total_tablas FROM information_schema.tables WHERE table_schema = 'public'"
    );
    const { rows: adminRows } = await client.query(
      "SELECT usuario, correo FROM usuarios WHERE usuario = 'admin'"
    );

    console.log(`[NEON] Listo. Tablas creadas en public: ${rows[0].total_tablas}`);
    console.log('[NEON] Usuario inicial verificado:', adminRows[0] || 'no encontrado');
  } catch (err) {
    console.error('[NEON] Error al inicializar la BD:', err.message);
    if (err.detail) console.error('Detalle:', err.detail);
    if (err.where) console.error('Ubicación:', err.where);
    process.exitCode = 1;
  } finally {
    await client.end().catch(() => {});
  }
}

main();
