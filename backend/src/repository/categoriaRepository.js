const db = require('../database/db');

async function listar({ estado = null } = {}) {
  const params = [];
  const where = estado ? (params.push(estado), 'WHERE c.estado_cat = $1') : '';
  const { rows } = await db.query(
    `SELECT c.*
     FROM categoria_productos_listado() c
     ${where}
     ORDER BY c.id_categoria ASC`,
    params
  );
  return rows;
}

async function obtenerPorId(idCategoria, client = null) {
  const executor = client || db;
  const { rows } = await executor.query(
    'SELECT * FROM categoria_productos WHERE id_categoria = $1',
    [idCategoria]
  );
  return rows[0] || null;
}

async function agregar({ nombre, descripcion, estado_cat = 'A' }, client = null) {
  const executor = client || db;
  const { rows } = await executor.query(
    'SELECT categoria_productos_agregar($1, $2, $3) AS id_categoria',
    [nombre, descripcion, estado_cat]
  );
  return rows[0].id_categoria;
}

async function modificar({ id_categoria, nombre, descripcion, estado_cat }, client = null) {
  const executor = client || db;
  const { rows } = await executor.query(
    'SELECT categoria_productos_modificar($1, $2, $3, $4) AS id_categoria',
    [id_categoria, nombre, descripcion, estado_cat]
  );
  return rows[0]?.id_categoria || null;
}

module.exports = {
  listar,
  obtenerPorId,
  agregar,
  modificar
};
