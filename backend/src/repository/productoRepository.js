const db = require('../database/db');

async function listar({ estado = null, busqueda = null, fk_categoria = null, requiere_serial = null, es_servicio = null } = {}) {
  const filtros = [];
  const params = [];

  if (estado) {
    params.push(estado);
    filtros.push(`p.estado_prod = $${params.length}`);
  }
  if (busqueda) {
    params.push(`%${busqueda}%`);
    filtros.push(`(p.codigo ILIKE $${params.length} OR p.nombre ILIKE $${params.length})`);
  }
  if (fk_categoria) {
    params.push(parseInt(fk_categoria, 10));
    filtros.push(`p.fk_categoria = $${params.length}`);
  }
  if (requiere_serial !== null && requiere_serial !== undefined && requiere_serial !== '') {
    params.push(String(requiere_serial) === 'true');
    filtros.push(`p.requiere_serial = $${params.length}`);
  }
  if (es_servicio !== null && es_servicio !== undefined && es_servicio !== '') {
    params.push(String(es_servicio) === 'true');
    filtros.push(`COALESCE(p.es_servicio, FALSE) = $${params.length}`);
  }

  const where = filtros.length ? `WHERE ${filtros.join(' AND ')}` : '';
  const { rows } = await db.query(
    `SELECT
       p.*,
       COALESCE(p.es_servicio, FALSE) AS es_servicio,
       c.nombre AS categoria_nombre,
       pr.nombre_o_empresa AS proveedor_nombre,
       (
         SELECT COUNT(*)::int
         FROM producto_variantes v
         WHERE v.fk_producto = p.codigo AND v.estado_variante = 'A'
       ) AS variantes_activas
     FROM productos p
     JOIN categoria_productos c ON c.id_categoria = p.fk_categoria
     JOIN proveedores pr ON pr.id_proveedor = p.fk_proveedor
     ${where}
     ORDER BY p.codigo ASC`,
    params
  );
  return rows;
}

async function obtenerPorCodigo(codigo, client = null) {
  const executor = client || db;
  const { rows } = await executor.query(
    `SELECT
       p.*,
       c.nombre AS categoria_nombre,
       pr.nombre_o_empresa AS proveedor_nombre
     FROM productos p
     JOIN categoria_productos c ON c.id_categoria = p.fk_categoria
     JOIN proveedores pr ON pr.id_proveedor = p.fk_proveedor
     WHERE p.codigo = $1`,
    [codigo]
  );
  return rows[0] || null;
}

async function agregar(p, client = null) {
  const executor = client || db;
  const { rows } = await executor.query(
    'SELECT productos_agregar($1, $2, $3, $4, $5, $6, $7, $8, $9) AS codigo',
    [
      p.codigo,
      p.nombre,
      p.descripcion,
      p.fk_categoria,
      p.fk_proveedor,
      p.requiere_serial,
      p.precio_compra_base,
      p.precio_venta_base,
      p.estado_prod
    ]
  );
  return rows[0].codigo;
}

async function modificar(p, client = null) {
  const executor = client || db;
  const { rows } = await executor.query(
    'SELECT productos_modificar($1, $2, $3, $4, $5, $6, $7, $8, $9) AS codigo',
    [
      p.codigo,
      p.nombre,
      p.descripcion,
      p.fk_categoria,
      p.fk_proveedor,
      p.requiere_serial,
      p.precio_compra_base,
      p.precio_venta_base,
      p.estado_prod
    ]
  );
  return rows[0]?.codigo || null;
}

async function registrarHistorialPrecio(
  { fk_producto, precio_costo_anterior, precio_costo_nuevo, precio_venta_anterior, precio_venta_nuevo, fk_usuario },
  client = null
) {
  const executor = client || db;
  const { rows } = await executor.query(
    'SELECT historial_precios_agregar($1, $2, $3, $4, $5, $6) AS id_historial',
    [
      fk_producto,
      precio_costo_anterior,
      precio_costo_nuevo,
      precio_venta_anterior,
      precio_venta_nuevo,
      fk_usuario
    ]
  );
  return rows[0].id_historial;
}

async function listarHistorialPrecios(codigo) {
  const { rows } = await db.query(
    `SELECT
       h.*,
       u.usuario AS usuario_login,
       u.nombre || ' ' || u.apellidos AS usuario_nombre
     FROM historial_precios h
     JOIN usuarios u ON u.id_usuario = h.fk_usuario
     WHERE h.fk_producto = $1
     ORDER BY h.fecha_cambio DESC`,
    [codigo]
  );
  return rows;
}

async function actualizarEsServicio(codigo, esServicio, client = null) {
  const executor = client || db;
  await executor.query(
    'UPDATE productos SET es_servicio = $2 WHERE codigo = $1',
    [codigo, Boolean(esServicio)]
  );
}

module.exports = {
  listar,
  obtenerPorCodigo,
  agregar,
  modificar,
  actualizarEsServicio,
  registrarHistorialPrecio,
  listarHistorialPrecios
};
