const { AppError } = require('./errores');

/**
 * Middleware ubicacionPorDefecto:
 * Resuelve la ubicación de operación del usuario autenticado:
 * - Si el usuario tiene fk_ubicacion asignada (operador de sucursal), esa es su ubicación fija.
 * - Si fk_ubicacion es NULL (administrador), puede indicar cualquier ubicación en body/query.
 *
 * Inyecta req.ubicacionOperacion y req.esUbicacionFija.
 */
function ubicacionPorDefecto(req, res, next) {
  if (!req.usuario) {
    return next(new AppError('No autenticado.', 401));
  }

  const ubicacionUsuario = req.usuario.fk_ubicacion || null;
  const ubicacionSolicitada =
    req.body?.fk_ubicacion_origen ||
    req.body?.origen ||
    req.body?.fk_ubicacion ||
    req.query?.ubicacion ||
    null;

  if (ubicacionUsuario) {
    req.esUbicacionFija = true;
    req.ubicacionOperacion = ubicacionUsuario;
  } else {
    req.esUbicacionFija = false;
    req.ubicacionOperacion = ubicacionSolicitada || null;
  }

  return next();
}

/**
 * Helper para servicios/controladores que validan la ubicación de origen
 * (ventas, traslados): un operador con fk_ubicacion fija no puede operar desde otra sede.
 */
function resolverUbicacionOrigen(usuario, ubicacionSolicitada) {
  const fija = usuario?.fk_ubicacion || null;
  const solicitada = ubicacionSolicitada ? String(ubicacionSolicitada).trim() : null;

  if (fija) {
    if (solicitada && solicitada !== fija) {
      throw new AppError(
        `Solo tiene autorización para operar desde su ubicación asignada (${fija}).`,
        403
      );
    }
    return fija;
  }

  if (!solicitada) {
    throw new AppError('Debe indicar la ubicación de origen.', 400);
  }

  return solicitada;
}

module.exports = {
  ubicacionPorDefecto,
  resolverUbicacionOrigen
};
