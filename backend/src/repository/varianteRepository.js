const db = require('../database/db');

async function listar({ fk_producto = null, estado = null, busqueda = null, codigo_barras = null, ubicacion = null, excluir_servicios = null } = {}) {
  const filtros = [];
  const params = [];

  if (fk_producto) {
    params.push(fk_producto);
    filtros.push(`v.fk_producto = $${params.length}`);
  }
  if (estado) {
    params.push(estado);
    filtros.push(`v.estado_variante = $${params.length}`);
  }
  if (codigo_barras) {
    params.push(codigo_barras);
    filtros.push(`v.codigo_barras = $${params.length}`);
  }
  if (String(excluir_servicios) === 'true' || excluir_servicios === true) {
    filtros.push('COALESCE(p.es_servicio, FALSE) = FALSE');
  }
  if (busqueda) {
    params.push(`%${busqueda}%`);
    filtros.push(
      `(p.codigo ILIKE $${params.length} OR p.nombre ILIKE $${params.length} OR COALESCE(v.cilindrada,'') ILIKE $${params.length} OR COALESCE(v.color,'') ILIKE $${params.length} OR COALESCE(v.codigo_barras,'') ILIKE $${params.length})`
    );
  }

  let filtroStockUbic = '';
  if (ubicacion) {
    params.push(ubicacion);
    filtroStockUbic = `AND s.fk_ubicacion = $${params.length}`;
  }

  const where = filtros.length ? `WHERE ${filtros.join(' AND ')}` : '';
  const { rows } = await db.query(
    `SELECT
       v.*,
       p.nombre AS producto_nombre,
       p.requiere_serial,
       COALESCE(p.es_servicio, FALSE) AS es_servicio,
       p.precio_compra_base,
       p.precio_venta_base,
       p.estado_prod,
       c.nombre AS categoria_nombre,
       COALESCE(SUM(s.cantidad), 0)::int AS stock_total,
       COALESCE(
         JSONB_OBJECT_AGG(s.fk_ubicacion, s.cantidad) FILTER (WHERE s.fk_ubicacion IS NOT NULL),
         '{}'::jsonb
       ) AS stock_por_ubicacion
     FROM producto_variantes_listado() v
     JOIN productos p ON p.codigo = v.fk_producto
     JOIN categoria_productos c ON c.id_categoria = p.fk_categoria
     LEFT JOIN stock s ON s.fk_variante = v.id_variante ${filtroStockUbic}
     ${where}
     GROUP BY v.id_variante, v.fk_producto, v.cilindrada, v.color, v.anio_modelo,
              v.codigo_barras, v.stock_minimo, v.estado_variante,
              p.nombre, p.requiere_serial, p.es_servicio, p.precio_compra_base, p.precio_venta_base, p.estado_prod,
              c.nombre
     ORDER BY v.id_variante ASC`,
    params
  );
  return rows;
}

async function obtenerPorId(idVariante, client = null) {
  const executor = client || db;
  const { rows } = await executor.query(
    `SELECT
       v.*,
       p.nombre AS producto_nombre,
       p.requiere_serial,
       COALESCE(p.es_servicio, FALSE) AS es_servicio,
       p.precio_compra_base,
       p.precio_venta_base,
       p.estado_prod,
       COALESCE(SUM(s.cantidad), 0)::int AS stock_total,
       COALESCE(
         JSONB_OBJECT_AGG(s.fk_ubicacion, s.cantidad) FILTER (WHERE s.fk_ubicacion IS NOT NULL),
         '{}'::jsonb
       ) AS stock_por_ubicacion
     FROM producto_variantes v
     JOIN productos p ON p.codigo = v.fk_producto
     LEFT JOIN stock s ON s.fk_variante = v.id_variante
     WHERE v.id_variante = $1
     GROUP BY v.id_variante, p.nombre, p.requiere_serial, p.es_servicio, p.precio_compra_base, p.precio_venta_base, p.estado_prod`,
    [idVariante]
  );
  return rows[0] || null;
}

async function agregar(v, client = null) {
  const executor = client || db;
  const { rows } = await executor.query(
    'SELECT producto_variantes_agregar($1, $2, $3, $4, $5, $6, $7) AS id_variante',
    [
      v.fk_producto,
      v.cilindrada,
      v.color,
      v.anio_modelo,
      v.codigo_barras,
      v.stock_minimo,
      v.estado_variante
    ]
  );
  return rows[0].id_variante;
}

async function modificar(v, client = null) {
  const executor = client || db;
  const { rows } = await executor.query(
    'SELECT producto_variantes_modificar($1, $2, $3, $4, $5, $6, $7, $8) AS id_variante',
    [
      v.id_variante,
      v.fk_producto,
      v.cilindrada,
      v.color,
      v.anio_modelo,
      v.codigo_barras,
      v.stock_minimo,
      v.estado_variante
    ]
  );
  return rows[0]?.id_variante || null;
}

module.exports = {
  listar,
  obtenerPorId,
  agregar,
  modificar
};
