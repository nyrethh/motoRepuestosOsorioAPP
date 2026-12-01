const db = require('../database/db');

async function listarPermisos() {
  const { rows } = await db.query('SELECT * FROM permisos_listado() ORDER BY nombre ASC');
  return rows;
}

async function listarRoles() {
  const { rows } = await db.query(
    `SELECT
       r.id_rol,
       r.nombre,
       r.descripcion,
       r.estado_rol,
       COUNT(DISTINCT rp.fk_permiso)::int AS cantidad_permisos,
       COUNT(DISTINCT u.id_usuario) FILTER (WHERE u.estado_usu = 'A')::int AS usuarios_activos,
       COUNT(DISTINCT u.id_usuario)::int AS cantidad_usuarios,
       COALESCE(
         ARRAY_AGG(DISTINCT p.nombre) FILTER (WHERE p.nombre IS NOT NULL),
         ARRAY[]::varchar[]
       ) AS permisos_nombres,
       COALESCE(
         ARRAY_AGG(DISTINCT rp.fk_permiso) FILTER (WHERE rp.fk_permiso IS NOT NULL),
         ARRAY[]::int[]
       ) AS permisos_ids
     FROM roles_listado() r
     LEFT JOIN roles_permisos rp ON rp.fk_rol = r.id_rol
     LEFT JOIN permisos p ON p.id_permiso = rp.fk_permiso
     LEFT JOIN usuarios u ON u.fk_rol = r.id_rol
     GROUP BY r.id_rol, r.nombre, r.descripcion, r.estado_rol
     ORDER BY r.id_rol ASC`
  );
  return rows;
}

async function obtenerPorId(idRol, client = null) {
  const executor = client || db;
  const { rows } = await executor.query(
    `SELECT
       r.id_rol,
       r.nombre,
       r.descripcion,
       r.estado_rol,
       COALESCE(
         ARRAY_AGG(DISTINCT rp.fk_permiso) FILTER (WHERE rp.fk_permiso IS NOT NULL),
         ARRAY[]::int[]
       ) AS permisos_ids,
       COALESCE(
         ARRAY_AGG(DISTINCT p.nombre) FILTER (WHERE p.nombre IS NOT NULL),
         ARRAY[]::varchar[]
       ) AS permisos_nombres
     FROM roles r
     LEFT JOIN roles_permisos rp ON rp.fk_rol = r.id_rol
     LEFT JOIN permisos p ON p.id_permiso = rp.fk_permiso
     WHERE r.id_rol = $1
     GROUP BY r.id_rol, r.nombre, r.descripcion, r.estado_rol`,
    [idRol]
  );
  return rows[0] || null;
}

async function agregar({ nombre, descripcion, estado_rol = 'A' }, client = null) {
  const executor = client || db;
  const { rows } = await executor.query(
    'SELECT roles_agregar($1, $2, $3) AS id_rol',
    [nombre, descripcion, estado_rol]
  );
  return rows[0].id_rol;
}

async function modificar({ id_rol, nombre, descripcion, estado_rol }, client = null) {
  const executor = client || db;
  const { rows } = await executor.query(
    'SELECT roles_modificar($1, $2, $3, $4) AS id_rol',
    [id_rol, nombre, descripcion, estado_rol]
  );
  return rows[0]?.id_rol || null;
}

async function agregarPermisoARol(idRol, idPermiso, client = null) {
  const executor = client || db;
  await executor.query('SELECT roles_permisos_agregar($1, $2)', [idRol, idPermiso]);
}

async function eliminarPermisoDeRol(idRol, idPermiso, client = null) {
  const executor = client || db;
  await executor.query('SELECT roles_permisos_eliminar($1, $2)', [idRol, idPermiso]);
}

async function contarUsuariosActivosConPermisoExcluyendoRol(nombrePermiso, idRolExcluido, client = null) {
  const executor = client || db;
  const { rows } = await executor.query(
    `SELECT COUNT(DISTINCT u.id_usuario)::int AS total
     FROM usuarios u
     JOIN roles r ON r.id_rol = u.fk_rol
     JOIN roles_permisos rp ON rp.fk_rol = r.id_rol
     JOIN permisos p ON p.id_permiso = rp.fk_permiso
     WHERE u.estado_usu = 'A'
       AND r.estado_rol = 'A'
       AND p.nombre = $1
       AND r.id_rol <> $2`,
    [nombrePermiso, idRolExcluido]
  );
  return rows[0]?.total || 0;
}

module.exports = {
  listarPermisos,
  listarRoles,
  obtenerPorId,
  agregar,
  modificar,
  agregarPermisoARol,
  eliminarPermisoDeRol,
  contarUsuariosActivosConPermisoExcluyendoRol
};
