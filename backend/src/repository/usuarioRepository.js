const db = require('../database/db');

async function listar() {
  const { rows } = await db.query(
    `SELECT
       u.id_usuario,
       u.nombre,
       u.apellidos,
       u.usuario,
       u.correo,
       u.fk_rol,
       r.nombre AS rol_nombre,
       u.fk_ubicacion,
       ub.nombre AS ubicacion_nombre,
       u.estado_usu,
       u.ultimo_acceso,
       COALESCE(
         ARRAY_AGG(DISTINCT p.nombre) FILTER (WHERE p.nombre IS NOT NULL),
         ARRAY[]::varchar[]
       ) AS permisos
     FROM usuarios_listado() u
     JOIN roles r ON r.id_rol = u.fk_rol
     LEFT JOIN ubicaciones ub ON ub.id_ubicacion = u.fk_ubicacion
     LEFT JOIN roles_permisos rp ON rp.fk_rol = r.id_rol
     LEFT JOIN permisos p ON p.id_permiso = rp.fk_permiso
     GROUP BY u.id_usuario, u.nombre, u.apellidos, u.usuario, u.correo,
              u.fk_rol, r.nombre, u.fk_ubicacion, ub.nombre, u.estado_usu, u.ultimo_acceso
     ORDER BY u.id_usuario ASC`
  );
  return rows;
}

async function obtenerPorId(idUsuario, incluirContrasena = false, client = null) {
  const executor = client || db;
  const colContrasena = incluirContrasena ? ', u.contrasena' : '';
  const { rows } = await executor.query(
    `SELECT
       u.id_usuario,
       u.nombre,
       u.apellidos,
       u.usuario,
       u.correo,
       u.fk_rol,
       r.nombre AS rol_nombre,
       u.fk_ubicacion,
       ub.nombre AS ubicacion_nombre,
       u.estado_usu,
       u.ultimo_acceso
       ${colContrasena},
       COALESCE(
         ARRAY_AGG(DISTINCT p.nombre) FILTER (WHERE p.nombre IS NOT NULL),
         ARRAY[]::varchar[]
       ) AS permisos
     FROM usuarios u
     JOIN roles r ON r.id_rol = u.fk_rol
     LEFT JOIN ubicaciones ub ON ub.id_ubicacion = u.fk_ubicacion
     LEFT JOIN roles_permisos rp ON rp.fk_rol = r.id_rol
     LEFT JOIN permisos p ON p.id_permiso = rp.fk_permiso
     WHERE u.id_usuario = $1
     GROUP BY u.id_usuario, u.nombre, u.apellidos, u.usuario, u.correo,
              u.fk_rol, r.nombre, u.fk_ubicacion, ub.nombre, u.estado_usu, u.ultimo_acceso${colContrasena}`,
    [idUsuario]
  );
  return rows[0] || null;
}

async function agregar(u, client = null) {
  const executor = client || db;
  const { rows } = await executor.query(
    'SELECT usuarios_agregar($1, $2, $3, $4, $5, $6, $7, $8) AS id_usuario',
    [
      u.nombre,
      u.apellidos,
      u.usuario,
      u.correo,
      u.contrasena,
      u.fk_rol,
      u.fk_ubicacion,
      u.estado_usu
    ]
  );
  return rows[0].id_usuario;
}

async function modificar(u, client = null) {
  const executor = client || db;
  const { rows } = await executor.query(
    'SELECT usuarios_modificar($1, $2, $3, $4, $5, $6, $7, $8, $9) AS id_usuario',
    [
      u.id_usuario,
      u.nombre,
      u.apellidos,
      u.usuario,
      u.correo,
      u.contrasena,
      u.fk_rol,
      u.fk_ubicacion,
      u.estado_usu
    ]
  );
  return rows[0]?.id_usuario || null;
}

async function contarOtrosUsuariosActivosConPermiso(nombrePermiso, idUsuarioExcluido, client = null) {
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
       AND u.id_usuario <> $2`,
    [nombrePermiso, idUsuarioExcluido]
  );
  return rows[0]?.total || 0;
}

module.exports = {
  listar,
  obtenerPorId,
  agregar,
  modificar,
  contarOtrosUsuariosActivosConPermiso
};
