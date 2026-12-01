const jwt = require('jsonwebtoken');
const config = require('../config/environment');

/**
 * Middleware verificarToken:
 * Lee Authorization: Bearer <token>, valida el JWT e inyecta req.usuario.
 * Si falta o es inválido/expirado responde 401.
 */
function verificarToken(req, res, next) {
  const header = req.headers.authorization || '';
  const [esquema, token] = header.split(' ');

  if (esquema !== 'Bearer' || !token) {
    return res.status(401).json({
      ok: false,
      mensaje: 'No autenticado. Debe iniciar sesión.'
    });
  }

  try {
    const payload = jwt.verify(token, config.jwt.secret);
    req.usuario = {
      id_usuario: payload.id_usuario,
      usuario: payload.usuario,
      nombre: payload.nombre,
      apellidos: payload.apellidos || '',
      rol: payload.rol,
      fk_rol: payload.fk_rol,
      fk_ubicacion: payload.fk_ubicacion ?? null,
      permisos: Array.isArray(payload.permisos) ? payload.permisos : []
    };
    return next();
  } catch (err) {
    const mensaje =
      err.name === 'TokenExpiredError'
        ? 'La sesión ha expirado. Inicie sesión nuevamente.'
        : 'Token de autenticación inválido.';
    return res.status(401).json({
      ok: false,
      mensaje
    });
  }
}

module.exports = { verificarToken };
