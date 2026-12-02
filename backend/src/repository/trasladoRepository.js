const db = require('../database/db');

async function listar({ desde = null, hasta = null, origen = null, destino = null, fk_variante = null, ubicacion = null, busqueda = null } = {}) {
  const filtros = [`m.tipo = 'traslado'`];
  const params = [];

  if (desde) {
    params.push(desde);
    filtros.push(`m.fecha >= $${params.length}::timestamptz`);
  }
  if (hasta) {
    params.push(hasta);
    filtros.push(`m.fecha <= ($${params.length}::date + INTERVAL '1 day' - INTERVAL '1 second')`);
  }
  if (origen) {
    params.push(origen);
    filtros.push(`m.origen = $${params.length}`);
  }
  if (destino) {
    params.push(destino);
    filtros.push(`m.destino = $${params.length}`);
  }
  if (ubicacion) {
    params.push(ubicacion);
    filtros.push(`(m.origen = $${params.length} OR m.destino = $${params.length})`);
  }
  if (fk_variante) {
    params.push(parseInt(fk_variante, 10));
    filtros.push(`m.fk_variante = $${params.length}`);
  }
  if (busqueda) {
    params.push(`%${busqueda}%`);
    filtros.push(
      `(m.id_movimiento ILIKE $${params.length} OR m.nota ILIKE $${params.length} OR m.actor ILIKE $${params.length} OR p.nombre ILIKE $${params.length} OR p.codigo ILIKE $${params.length} OR COALESCE(array_to_string(m.seriales, ','), '') ILIKE $${params.length})`
    );
  }

  const where = `WHERE ${filtros.join(' AND ')}`;
  const { rows } = await db.query(
    `SELECT
       m.*,
       v.fk_producto,
       v.cilindrada,
       v.color,
       v.anio_modelo,
       p.nombre AS producto_nombre,
       p.requiere_serial,
       uo.nombre AS origen_nombre,
       ud.nombre AS destino_nombre
     FROM movimientos_listado() m
     JOIN producto_variantes v ON v.id_variante = m.fk_variante
     JOIN productos p ON p.codigo = v.fk_producto
     LEFT JOIN ubicaciones uo ON uo.id_ubicacion = m.origen
     LEFT JOIN ubicaciones ud ON ud.id_ubicacion = m.destino
     ${where}
     ORDER BY m.fecha DESC`,
    params
  );
  return rows;
}

async function obtenerPorId(idMovimiento, client = null) {
  const executor = client || db;
  const { rows } = await executor.query(
    `SELECT
       m.*,
       v.fk_producto,
       v.cilindrada,
       v.color,
       v.anio_modelo,
       p.nombre AS producto_nombre,
       p.requiere_serial,
       uo.nombre AS origen_nombre,
       ud.nombre AS destino_nombre
     FROM movimientos m
     JOIN producto_variantes v ON v.id_variante = m.fk_variante
     JOIN productos p ON p.codigo = v.fk_producto
     LEFT JOIN ubicaciones uo ON uo.id_ubicacion = m.origen
     LEFT JOIN ubicaciones ud ON ud.id_ubicacion = m.destino
     WHERE m.id_movimiento = $1 AND m.tipo = 'traslado'`,
    [idMovimiento]
  );
  return rows[0] || null;
}

async function registrar(t, client) {
  const { rows } = await client.query(
    `SELECT movimientos_agregar(
       'traslado'::tipo_movimiento_enum,
       $1, $2, $3, $4, $5::text[], $6, $7
     ) AS id_movimiento`,
    [t.fk_variante, t.cantidad, t.origen, t.destino, t.seriales, t.nota, t.actor]
  );
  return rows[0].id_movimiento;
}

module.exports = {
  listar,
  obtenerPorId,
  registrar
};
