const auditoriaService = require('../service/auditoriaService');
const { ok, okPaginado } = require('../utils/respuesta');

async function listar(req, res, next) {
  try {
    const data = await auditoriaService.listar(req.query);
    return okPaginado(res, data, 'Auditoría listada correctamente');
  } catch (err) {
    return next(err);
  }
}

async function obtener(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const data = await auditoriaService.obtenerPorId(id);
    return ok(res, data);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listar,
  obtener
};
