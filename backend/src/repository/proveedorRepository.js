const db = require('../database/db');

async function listar({ estado = null, busqueda = null } = {}) {
  const filtros = [];
  const params = [];

  if (estado) {
    params.push(estado);
    filtros.push(`p.estado_prov = $${params.length}`);
  }
  if (busqueda) {
    params.push(`%${busqueda}%`);
    filtros.push(
      `(p.nombre_o_empresa ILIKE $${params.length} OR COALESCE(p.contacto,'') ILIKE $${params.length} OR p.numero_documento ILIKE $${params.length})`
    );
  }

  const where = filtros.length ? `WHERE ${filtros.join(' AND ')}` : '';
  const { rows } = await db.query(
    `SELECT p.*
     FROM proveedores_listado() p
     ${where}
     ORDER BY p.id_proveedor ASC`,
    params
  );
  return rows;
}

async function obtenerPorId(idProveedor, client = null) {
  const executor = client || db;
  const { rows } = await executor.query(
    'SELECT * FROM proveedores WHERE id_proveedor = $1',
    [idProveedor]
  );
  return rows[0] || null;
}

async function agregar(p, client = null) {
  const executor = client || db;
  const { rows } = await executor.query(
    'SELECT proveedores_agregar($1, $2, $3::tipo_documento_enum, $4, $5, $6, $7, $8) AS id_proveedor',
    [
      p.nombre_o_empresa,
      p.contacto,
      p.tipo_documento,
      p.numero_documento,
      p.telefono,
      p.correo,
      p.direccion,
      p.estado_prov
    ]
  );
  return rows[0].id_proveedor;
}

async function modificar(p, client = null) {
  const executor = client || db;
  const { rows } = await executor.query(
    'SELECT proveedores_modificar($1, $2, $3, $4::tipo_documento_enum, $5, $6, $7, $8, $9) AS id_proveedor',
    [
      p.id_proveedor,
      p.nombre_o_empresa,
      p.contacto,
      p.tipo_documento,
      p.numero_documento,
      p.telefono,
      p.correo,
      p.direccion,
      p.estado_prov
    ]
  );
  return rows[0]?.id_proveedor || null;
}

module.exports = {
  listar,
  obtenerPorId,
  agregar,
  modificar
};
