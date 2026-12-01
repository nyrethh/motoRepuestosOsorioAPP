const db = require('../database/db');

async function listar({ estado = null, busqueda = null } = {}) {
  const filtros = [];
  const params = [];

  if (estado) {
    params.push(estado);
    filtros.push(`c.estado_cli = $${params.length}`);
  }
  if (busqueda) {
    params.push(`%${busqueda}%`);
    filtros.push(
      `(c.nombre ILIKE $${params.length} OR c.apellidos ILIKE $${params.length} OR c.numero_documento ILIKE $${params.length})`
    );
  }

  const where = filtros.length ? `WHERE ${filtros.join(' AND ')}` : '';
  const { rows } = await db.query(
    `SELECT c.*
     FROM clientes_listado() c
     ${where}
     ORDER BY c.id_cliente ASC`,
    params
  );
  return rows;
}

async function obtenerPorId(idCliente, client = null) {
  const executor = client || db;
  const { rows } = await executor.query(
    'SELECT * FROM clientes WHERE id_cliente = $1',
    [idCliente]
  );
  return rows[0] || null;
}

async function obtenerHistorialCompras(idCliente) {
  const { rows } = await db.query(
    `SELECT
       v.id_venta,
       v.numero_venta,
       v.fecha,
       v.fk_ubicacion_origen,
       v.total_base,
       v.tipo_pago,
       v.estado_venta,
       f.id_factura,
       f.numero_factura,
       f.estado_fact,
       COALESCE(
         (SELECT SUM(pv.monto_base) FROM pagos_ventas pv WHERE pv.fk_venta = v.id_venta),
         0
       )::numeric(10,2) AS abonado_base,
       COALESCE(
         ARRAY_AGG(dv.serial) FILTER (WHERE dv.serial IS NOT NULL),
         ARRAY[]::varchar[]
       ) AS seriales_motos
     FROM ventas v
     LEFT JOIN facturas f ON f.fk_venta = v.id_venta
     LEFT JOIN detalle_ventas dv ON dv.fk_venta = v.id_venta
     WHERE v.fk_cliente = $1
     GROUP BY v.id_venta, f.id_factura
     ORDER BY v.fecha DESC`,
    [idCliente]
  );
  return rows;
}

async function agregar(c, client = null) {
  const executor = client || db;
  const { rows } = await executor.query(
    'SELECT clientes_agregar($1, $2, $3::tipo_documento_enum, $4, $5, $6, $7, $8) AS id_cliente',
    [
      c.nombre,
      c.apellidos,
      c.tipo_documento,
      c.numero_documento,
      c.telefono,
      c.correo,
      c.direccion,
      c.estado_cli
    ]
  );
  return rows[0].id_cliente;
}

async function modificar(c, client = null) {
  const executor = client || db;
  const { rows } = await executor.query(
    'SELECT clientes_modificar($1, $2, $3, $4::tipo_documento_enum, $5, $6, $7, $8, $9) AS id_cliente',
    [
      c.id_cliente,
      c.nombre,
      c.apellidos,
      c.tipo_documento,
      c.numero_documento,
      c.telefono,
      c.correo,
      c.direccion,
      c.estado_cli
    ]
  );
  return rows[0]?.id_cliente || null;
}

module.exports = {
  listar,
  obtenerPorId,
  obtenerHistorialCompras,
  agregar,
  modificar
};
