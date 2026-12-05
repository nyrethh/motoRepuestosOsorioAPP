const kardexService = require('../service/kardexService');
const { ok, okPaginado } = require('../utils/respuesta');

async function listar(req, res, next) {
  try {
    const data = await kardexService.listar(req.query, req.usuario);
    return okPaginado(res, data, 'Movimientos de kardex listados correctamente');
  } catch (err) {
    return next(err);
  }
}

async function obtener(req, res, next) {
  try {
    const data = await kardexService.obtenerDetalle(decodeURIComponent(req.params.id));
    return ok(res, data);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listar,
  obtener
};
