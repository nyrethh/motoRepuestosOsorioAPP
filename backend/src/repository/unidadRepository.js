const db = require('../database/db');
const { extraerPaginacion } = require('../utils/paginacion');

async function listarStock({ ubicacion = null, fk_producto = null, busqueda = null, solo_bajo = false } = {}) {
  const filtros = [`v.estado_variante = 'A'`, `p.estado_prod = 'A'`, `COALESCE(p.es_servicio, FALSE) = FALSE`];
  const params = [];

  if (fk_producto) {
    params.push(fk_producto);
    filtros.push(`v.fk_producto = $${params.length}`);
  }
  if (busqueda) {
    params.push(`%${busqueda}%`);
    filtros.push(
      `(p.codigo ILIKE $${params.length} OR p.nombre ILIKE $${params.length} OR COALESCE(v.cilindrada,'') ILIKE $${params.length} OR COALESCE(v.color,'') ILIKE $${params.length} OR COALESCE(v.codigo_barras,'') ILIKE $${params.length})`
    );
  }

  let filtroUbicacionStock = '';
  if (ubicacion) {
    params.push(ubicacion);
    filtroUbicacionStock = `AND s.fk_ubicacion = $${params.length}`;
  }

  const where = `WHERE ${filtros.join(' AND ')}`;
  const having = solo_bajo ? 'HAVING COALESCE(SUM(s.cantidad), 0) <= v.stock_minimo' : '';

  const { rows } = await db.query(
    `SELECT
       v.id_variante,
       v.fk_producto,
       p.nombre AS producto_nombre,
       p.requiere_serial,
       p.precio_compra_base,
       p.precio_venta_base,
       c.nombre AS categoria_nombre,
       v.cilindrada,
       v.color,
       v.anio_modelo,
       v.codigo_barras,
       v.stock_minimo,
       COALESCE(SUM(s.cantidad), 0)::int AS stock_total,
       (COALESCE(SUM(s.cantidad), 0) <= v.stock_minimo) AS stock_bajo,
       COALESCE(
         JSONB_OBJECT_AGG(s.fk_ubicacion, s.cantidad) FILTER (WHERE s.fk_ubicacion IS NOT NULL),
         '{}'::jsonb
       ) AS stock_por_ubicacion,
       (
         SELECT COUNT(*)::int
         FROM unidades_motos um
         WHERE um.fk_variante = v.id_variante
           AND um.serial IS NULL
           AND NOT um.vendida
           ${ubicacion ? `AND um.fk_ubicacion = $${params.length}` : ''}
       ) AS unidades_pendientes
     FROM producto_variantes v
     JOIN productos p ON p.codigo = v.fk_producto
     JOIN categoria_productos c ON c.id_categoria = p.fk_categoria
     LEFT JOIN stock_listado() s ON s.fk_variante = v.id_variante ${filtroUbicacionStock}
     ${where}
     GROUP BY v.id_variante, v.fk_producto, p.nombre, p.requiere_serial,
              p.precio_compra_base, p.precio_venta_base, c.nombre,
              v.cilindrada, v.color, v.anio_modelo, v.codigo_barras, v.stock_minimo
     ${having}
     ORDER BY p.nombre ASC, v.id_variante ASC`,
    params
  );
  return rows;
}

async function listarUnidades({
  ubicacion = null,
  fk_variante = null,
  fk_producto = null,
  vendida = null,
  pendiente = null,
  busqueda = null,
  page = null,
  limit = null,
  offset = 0
} = {}) {
  const filtros = [];
  const params = [];

  if (ubicacion) {
    params.push(ubicacion);
    filtros.push(`um.fk_ubicacion = $${params.length}`);
  }
  if (fk_variante) {
    params.push(parseInt(fk_variante, 10));
    filtros.push(`um.fk_variante = $${params.length}`);
  }
  if (fk_producto) {
    params.push(fk_producto);
    filtros.push(`v.fk_producto = $${params.length}`);
  }
  if (vendida !== null && vendida !== undefined && vendida !== '') {
    params.push(String(vendida) === 'true');
    filtros.push(`um.vendida = $${params.length}`);
  }
  if (String(pendiente) === 'true') {
    filtros.push(`um.serial IS NULL AND NOT um.vendida`);
  }
  if (busqueda) {
    params.push(`%${busqueda}%`);
    filtros.push(
      `(COALESCE(um.serial,'') ILIKE $${params.length} OR p.nombre ILIKE $${params.length} OR p.codigo ILIKE $${params.length})`
    );
  }

  const where = filtros.length ? `WHERE ${filtros.join(' AND ')}` : '';
  const paginado = limit !== null && limit !== undefined;
  let limitClause = '';
  if (paginado) {
    params.push(limit, offset);
    limitClause = `LIMIT $${params.length - 1} OFFSET $${params.length}`;
  }
  const { rows } = await db.query(
    `SELECT
       um.id_unidad,
       ${paginado ? 'COUNT(*) OVER()::int AS _total_count,' : ''}
       um.fk_variante,
       um.serial,
       um.fk_ubicacion,
       ub.nombre AS ubicacion_nombre,
       um.vendida,
       v.fk_producto,
       v.cilindrada,
       v.color,
       v.anio_modelo,
       p.nombre AS producto_nombre,
       p.precio_venta_base
     FROM unidades_motos_listado() um
     JOIN producto_variantes v ON v.id_variante = um.fk_variante
     JOIN productos p ON p.codigo = v.fk_producto
     LEFT JOIN ubicaciones ub ON ub.id_ubicacion = um.fk_ubicacion
     ${where}
     ORDER BY um.vendida ASC, um.id_unidad DESC
     ${limitClause}`,
    params
  );
  return paginado ? extraerPaginacion(rows, { page: page || 1, limit }) : rows;
}

async function obtenerPorSerial(serial) {
  const { rows } = await db.query(
    `SELECT
       um.id_unidad,
       um.fk_variante,
       um.serial,
       um.fk_ubicacion,
       ub.nombre AS ubicacion_nombre,
       um.vendida,
       v.fk_producto,
       v.cilindrada,
       v.color,
       v.anio_modelo,
       p.nombre AS producto_nombre,
       p.precio_compra_base,
       p.precio_venta_base
     FROM unidades_motos um
     JOIN producto_variantes v ON v.id_variante = um.fk_variante
     JOIN productos p ON p.codigo = v.fk_producto
     LEFT JOIN ubicaciones ub ON ub.id_ubicacion = um.fk_ubicacion
     WHERE um.serial = $1`,
    [serial]
  );
  return rows[0] || null;
}

async function obtenerHistorialUnidad(idUnidad) {
  const { rows } = await db.query(
    `SELECT
       m.id_movimiento,
       m.fecha,
       m.tipo,
       m.fk_variante,
       m.cantidad,
       m.origen,
       uo.nombre AS origen_nombre,
       m.destino,
       ud.nombre AS destino_nombre,
       m.proveedor,
       m.nota,
       m.actor
     FROM movimiento_unidades mu
     JOIN movimientos m ON m.id_movimiento = mu.id_movimiento
     LEFT JOIN ubicaciones uo ON uo.id_ubicacion = m.origen
     LEFT JOIN ubicaciones ud ON ud.id_ubicacion = m.destino
     WHERE mu.id_unidad = $1
     ORDER BY m.fecha ASC`,
    [idUnidad]
  );
  return rows;
}

async function listarResumenPendientes({ ubicacion = null } = {}) {
  const params = [];
  let filtroUbic = '';
  if (ubicacion) {
    params.push(ubicacion);
    filtroUbic = `AND um.fk_ubicacion = $1`;
  }
  const { rows } = await db.query(
    `SELECT
       um.fk_variante,
       um.fk_ubicacion,
       ub.nombre AS ubicacion_nombre,
       v.fk_producto,
       p.nombre AS producto_nombre,
       v.cilindrada,
       v.color,
       v.anio_modelo,
       COUNT(*)::int AS cantidad_pendiente
     FROM unidades_motos um
     JOIN producto_variantes v ON v.id_variante = um.fk_variante
     JOIN productos p ON p.codigo = v.fk_producto
     JOIN ubicaciones ub ON ub.id_ubicacion = um.fk_ubicacion
     WHERE um.serial IS NULL AND NOT um.vendida
     ${filtroUbic}
     GROUP BY um.fk_variante, um.fk_ubicacion, ub.nombre,
              v.fk_producto, p.nombre, v.cilindrada, v.color, v.anio_modelo
     ORDER BY um.fk_ubicacion ASC, p.nombre ASC`,
    params
  );
  return rows;
}

async function identificarPendientes({ fk_variante, fk_ubicacion, seriales }, client) {
  const { rows } = await client.query(
    'SELECT fn_identificar_unidades_pendientes($1, $2, $3::text[]) AS afectadas',
    [fk_variante, fk_ubicacion, seriales]
  );
  return rows[0]?.afectadas || 0;
}

module.exports = {
  listarStock,
  listarUnidades,
  obtenerPorSerial,
  obtenerHistorialUnidad,
  listarResumenPendientes,
  identificarPendientes
};
