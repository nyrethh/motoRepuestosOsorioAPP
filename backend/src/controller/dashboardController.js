const dashboardService = require('../service/dashboardService');
const settingsStore = require('../config/settingsStore');
const { ok } = require('../utils/respuesta');
const { AppError } = require('../middleware/errores');

async function resumen(req, res, next) {
  try {
    const data = await dashboardService.obtenerResumen(req.usuario, req.query.ubicacion || null);
    return ok(res, data, 'Resumen del dashboard');
  } catch (err) {
    return next(err);
  }
}

async function obtenerConfiguracion(req, res) {
  return ok(res, settingsStore.leerConfiguracion(), 'Configuración del sistema');
}

async function actualizarConfiguracion(req, res, next) {
  try {
    const data = settingsStore.guardarConfiguracion(req.body || {});
    return ok(res, data, 'Configuración actualizada correctamente');
  } catch (err) {
    return next(new AppError(err.message, 400));
  }
}

module.exports = {
  resumen,
  obtenerConfiguracion,
  actualizarConfiguracion
};
