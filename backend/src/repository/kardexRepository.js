const db = require('../database/db');
const { extraerPaginacion } = require('../utils/paginacion');

async function listarMovimientos({
  tipo = null,
  fk_variante = null,
  fk_producto = null,
  ubicacion = null,
  desde = null,
  hasta = null,
  busqueda = null,
  page = 1,
  limit = 25,
  offset = 0
} = {}) {
  const filtros = [];
  const params = [];

  if (tipo) {
    params.push(tipo);
    filtros.push(`m.tipo = $${params.length}::tipo_movimiento_enum`);
  }
  if (fk_variante) {
    params.push(parseInt(fk_variante, 10));
    filtros.push(`m.fk_variante = $${params.length}`);
  }
  if (fk_producto) {
    params.push(fk_producto);
    filtros.push(`v.fk_producto = $${params.length}`);
  }
  if (ubicacion) {
    params.push(ubicacion);
    filtros.push(`(m.origen = $${params.length} OR m.destino = $${params.length})`);
  }
  if (desde) {
    params.push(desde);
    filtros.push(`m.fecha >= $${params.length}::timestamptz`);
  }
  if (hasta) {
    params.push(hasta);
    filtros.push(`m.fecha <= ($${params.length}::date + INTERVAL '1 day' - INTERVAL '1 second')`);
  }
  if (busqueda) {
    params.push(`%${busqueda}%`);
    filtros.push(
      `(m.id_movimiento ILIKE $${params.length} OR m.nota ILIKE $${params.length} OR m.actor ILIKE $${params.length} OR m.proveedor ILIKE $${params.length} OR p.nombre ILIKE $${params.length} OR p.codigo ILIKE $${params.length} OR COALESCE(array_to_string(m.seriales, ','), '') ILIKE $${params.length})`
    );
  }

  const where = filtros.length ? `WHERE ${filtros.join(' AND ')}` : '';
  params.push(limit, offset);

  const { rows } = await db.query(
    `SELECT
       m.*,
       COUNT(*) OVER()::int AS _total_count,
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
     ORDER BY m.fecha DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  return extraerPaginacion(rows, { page: page || 1, limit });
}

async function obtenerPorId(idMovimiento) {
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
     FROM movimientos m
     JOIN producto_variantes v ON v.id_variante = m.fk_variante
     JOIN productos p ON p.codigo = v.fk_producto
     LEFT JOIN ubicaciones uo ON uo.id_ubicacion = m.origen
     LEFT JOIN ubicaciones ud ON ud.id_ubicacion = m.destino
     WHERE m.id_movimiento = $1`,
    [idMovimiento]
  );
  return rows[0] || null;
}

async function obtenerUnidadesVinculadas(idMovimiento) {
  const { rows } = await db.query(
    `SELECT
       um.id_unidad,
       um.serial,
       um.fk_ubicacion,
       ub.nombre AS ubicacion_actual_nombre,
       um.vendida
     FROM movimiento_unidades mu
     JOIN unidades_motos um ON um.id_unidad = mu.id_unidad
     LEFT JOIN ubicaciones ub ON ub.id_ubicacion = um.fk_ubicacion
     WHERE mu.id_movimiento = $1
     ORDER BY um.id_unidad ASC`,
    [idMovimiento]
  );
  return rows;
}

module.exports = {
  listarMovimientos,
  obtenerPorId,
  obtenerUnidadesVinculadas
};
