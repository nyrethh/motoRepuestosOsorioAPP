const db = require('../database/db');

async function listar() {
  const { rows } = await db.query(
    `SELECT
       ub.id_ubicacion,
       ub.nombre,
       COALESCE(SUM(s.cantidad), 0)::int AS stock_total,
       (
         SELECT COUNT(*)::int
         FROM unidades_motos um
         WHERE um.fk_ubicacion = ub.id_ubicacion AND NOT um.vendida
       ) AS motos_disponibles
     FROM ubicaciones_listado() ub
     LEFT JOIN stock s ON s.fk_ubicacion = ub.id_ubicacion
     GROUP BY ub.id_ubicacion, ub.nombre
     ORDER BY ub.id_ubicacion ASC`
  );
  return rows;
}

async function obtenerPorId(idUbicacion, client = null) {
  const executor = client || db;
  const { rows } = await executor.query(
    `SELECT
       ub.id_ubicacion,
       ub.nombre,
       COALESCE(SUM(s.cantidad), 0)::int AS stock_total
     FROM ubicaciones ub
     LEFT JOIN stock s ON s.fk_ubicacion = ub.id_ubicacion
     WHERE ub.id_ubicacion = $1
     GROUP BY ub.id_ubicacion, ub.nombre`,
    [idUbicacion]
  );
  return rows[0] || null;
}

async function agregar({ id_ubicacion, nombre }, client = null) {
  const executor = client || db;
  const { rows } = await executor.query(
    'SELECT ubicaciones_agregar($1, $2) AS id_ubicacion',
    [id_ubicacion, nombre]
  );
  return rows[0].id_ubicacion;
}

async function modificar({ id_ubicacion, nombre }, client = null) {
  const executor = client || db;
  const { rows } = await executor.query(
    'SELECT ubicaciones_modificar($1, $2) AS id_ubicacion',
    [id_ubicacion, nombre]
  );
  return rows[0]?.id_ubicacion || null;
}

async function obtenerStockTotal(idUbicacion, client = null) {
  const executor = client || db;
  const { rows } = await executor.query(
    'SELECT COALESCE(SUM(cantidad), 0)::int AS total FROM stock WHERE fk_ubicacion = $1',
    [idUbicacion]
  );
  return rows[0]?.total || 0;
}

module.exports = {
  listar,
  obtenerPorId,
  agregar,
  modificar,
  obtenerStockTotal
};
