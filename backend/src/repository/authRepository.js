const db = require('../database/db');

async function buscarPorUsuario(identificador) {
  const { rows } = await db.query(
    `SELECT
       u.id_usuario,
       u.nombre,
       u.apellidos,
       u.usuario,
       u.correo,
       u.contrasena,
       u.fk_rol,
       u.fk_ubicacion,
       u.estado_usu,
       u.ultimo_acceso,
       r.nombre AS rol_nombre,
       r.estado_rol,
       ub.nombre AS ubicacion_nombre
     FROM usuarios u
     JOIN roles r ON r.id_rol = u.fk_rol
     LEFT JOIN ubicaciones ub ON ub.id_ubicacion = u.fk_ubicacion
     WHERE LOWER(u.usuario) = LOWER($1) OR LOWER(u.correo) = LOWER($1)
     LIMIT 1`,
    [identificador]
  );
  return rows[0] || null;
}

async function buscarPorId(idUsuario) {
  const { rows } = await db.query(
    `SELECT
       u.id_usuario,
       u.nombre,
       u.apellidos,
       u.usuario,
       u.correo,
       u.contrasena,
       u.fk_rol,
       u.fk_ubicacion,
       u.estado_usu,
       u.ultimo_acceso,
       r.nombre AS rol_nombre,
       r.estado_rol,
       ub.nombre AS ubicacion_nombre
     FROM usuarios u
     JOIN roles r ON r.id_rol = u.fk_rol
     LEFT JOIN ubicaciones ub ON ub.id_ubicacion = u.fk_ubicacion
     WHERE u.id_usuario = $1
     LIMIT 1`,
    [idUsuario]
  );
  return rows[0] || null;
}

async function obtenerPermisosPorRol(idRol) {
  const { rows } = await db.query(
    `SELECT p.nombre
     FROM roles_permisos rp
     JOIN permisos p ON p.id_permiso = rp.fk_permiso
     WHERE rp.fk_rol = $1
     ORDER BY p.nombre ASC`,
    [idRol]
  );
  return rows.map((r) => r.nombre);
}

async function actualizarUltimoAcceso(idUsuario) {
  await db.query(
    'UPDATE usuarios SET ultimo_acceso = NOW() WHERE id_usuario = $1',
    [idUsuario]
  );
}

async function actualizarContrasena(u, hashContrasena) {
  await db.query(
    'SELECT usuarios_modificar($1, $2, $3, $4, $5, $6, $7, $8, $9)',
    [
      u.id_usuario,
      u.nombre,
      u.apellidos,
      u.usuario,
      u.correo,
      hashContrasena,
      u.fk_rol,
      u.fk_ubicacion,
      u.estado_usu
    ]
  );
}

module.exports = {
  buscarPorUsuario,
  buscarPorId,
  obtenerPermisosPorRol,
  actualizarUltimoAcceso,
  actualizarContrasena
};
