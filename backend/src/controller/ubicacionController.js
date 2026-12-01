const ubicacionService = require('../service/ubicacionService');
const { ok, creado } = require('../utils/respuesta');
const { obtenerIp } = require('../utils/auditoriaHelper');

async function listar(req, res, next) {
  try {
    const data = await ubicacionService.listar();
    return ok(res, data, 'Ubicaciones listadas correctamente');
  } catch (err) {
    return next(err);
  }
}

async function obtener(req, res, next) {
  try {
    const id = decodeURIComponent(req.params.id);
    const data = await ubicacionService.obtenerPorId(id);
    return ok(res, data);
  } catch (err) {
    return next(err);
  }
}

async function crear(req, res, next) {
  try {
    const data = await ubicacionService.crear(req.body, req.usuario, obtenerIp(req));
    return creado(res, data, 'Ubicación creada correctamente');
  } catch (err) {
    return next(err);
  }
}

async function actualizar(req, res, next) {
  try {
    const id = decodeURIComponent(req.params.id);
    const data = await ubicacionService.actualizar(id, req.body, req.usuario, obtenerIp(req));
    return ok(res, data, 'Ubicación actualizada correctamente');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listar,
  obtener,
  crear,
  actualizar
};
