/**
 * Middleware requerirPermiso:
 * Verifica que req.usuario.permisos contenga el permiso requerido (formato 'modulo.accion').
 * Si no lo posee, responde 403.
 */
function requerirPermiso(permiso) {
  return (req, res, next) => {
    if (!req.usuario) {
      return res.status(401).json({
        ok: false,
        mensaje: 'No autenticado.'
      });
    }

    const permisos = req.usuario.permisos || [];
    if (!permisos.includes(permiso)) {
      return res.status(403).json({
        ok: false,
        mensaje: 'No tiene permiso para esta acción'
      });
    }

    return next();
  };
}

/**
 * Middleware requerirAlgunPermiso:
 * Permite el acceso si el usuario posee al menos uno de los permisos indicados.
 */
function requerirAlgunPermiso(permisosPermitidos = []) {
  return (req, res, next) => {
    if (!req.usuario) {
      return res.status(401).json({
        ok: false,
        mensaje: 'No autenticado.'
      });
    }

    const permisos = req.usuario.permisos || [];
    const autorizado = permisosPermitidos.some((p) => permisos.includes(p));
    if (!autorizado) {
      return res.status(403).json({
        ok: false,
        mensaje: 'No tiene permiso para esta acción'
      });
    }

    return next();
  };
}

module.exports = {
  requerirPermiso,
  requerirAlgunPermiso
};
