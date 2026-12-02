const trasladoService = require('../service/trasladoService');
const { ok, creado } = require('../utils/respuesta');
const { obtenerIp } = require('../utils/auditoriaHelper');

async function listar(req, res, next) {
  try {
    const data = await trasladoService.listar(
      {
        desde: req.query.desde || null,
        hasta: req.query.hasta || null,
        origen: req.query.origen || null,
        destino: req.query.destino || null,
        fk_variante: req.query.fk_variante || null,
        busqueda: req.query.busqueda || null
      },
      req.usuario
    );
    return ok(res, data, 'Traslados listados correctamente');
  } catch (err) {
    return next(err);
  }
}

async function obtener(req, res, next) {
  try {
    const data = await trasladoService.obtenerPorId(decodeURIComponent(req.params.id));
    return ok(res, data);
  } catch (err) {
    return next(err);
  }
}

async function crear(req, res, next) {
  try {
    const data = await trasladoService.crear(req.body, req.usuario, obtenerIp(req));
    return creado(res, data, 'Traslado registrado correctamente');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listar,
  obtener,
  crear
};
