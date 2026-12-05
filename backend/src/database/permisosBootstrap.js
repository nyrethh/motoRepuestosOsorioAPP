const db = require('./db');

const PERMISOS_EXTRA = [
  {
    nombre: 'reportes.sucursales',
    descripcion: 'Consultar reportes de todas las sucursales de forma individual o consolidada'
  }
];

/**
 * Garantiza de forma idempotente que los permisos agregados después del seed inicial
 * existan en la tabla `permisos` y queden asignados por defecto a los roles administradores
 * (aquellos que ya poseen `roles.editar`).
 */
async function asegurarPermisosSistema() {
  for (const perm of PERMISOS_EXTRA) {
    const { rows } = await db.query(
      `INSERT INTO permisos (nombre, descripcion)
       VALUES ($1, $2)
       ON CONFLICT (nombre) DO UPDATE SET descripcion = EXCLUDED.descripcion
       RETURNING id_permiso`,
      [perm.nombre, perm.descripcion]
    );
    const idPermiso = Number(rows[0]?.id_permiso);
    if (!idPermiso) continue;

    await db.query(
      `INSERT INTO roles_permisos (fk_rol, fk_permiso)
       SELECT DISTINCT rp.fk_rol, $1::int
       FROM roles_permisos rp
       JOIN permisos p ON p.id_permiso = rp.fk_permiso
       WHERE p.nombre = 'roles.editar'
       ON CONFLICT DO NOTHING`,
      [idPermiso]
    );
  }
}

module.exports = {
  asegurarPermisosSistema
};
