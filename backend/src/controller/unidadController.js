const unidadService = require('../service/unidadService');
const { ok, okPaginado } = require('../utils/respuesta');
const { obtenerIp } = require('../utils/auditoriaHelper');

async function listarStock(req, res, next) {
  try {
    const data = await unidadService.listarStock(
      {
        ubicacion: req.query.ubicacion || null,
        fk_producto: req.query.fk_producto || null,
        busqueda: req.query.busqueda || null,
        solo_bajo: req.query.solo_bajo
      },
      req.usuario
    );
    return ok(res, data, 'Stock por ubicación listado correctamente');
  } catch (err) {
    return next(err);
  }
}

async function listarUnidades(req, res, next) {
  try {
    const data = await unidadService.listarUnidades(
      {
        ubicacion: req.query.ubicacion || null,
        fk_variante: req.query.fk_variante || null,
        fk_producto: req.query.fk_producto || null,
        vendida: req.query.vendida,
        pendiente: req.query.pendiente,
        busqueda: req.query.busqueda || null,
        page: req.query.page,
        limit: req.query.limit
      },
      req.usuario
    );
    return okPaginado(res, data, 'Unidades listadas correctamente');
  } catch (err) {
    return next(err);
  }
}

async function consultarPorSerial(req, res, next) {
  try {
    const data = await unidadService.consultarPorSerial(decodeURIComponent(req.params.serial));
    return ok(res, data, 'Historial de la unidad consultado correctamente');
  } catch (err) {
    return next(err);
  }
}

async function listarPendientes(req, res, next) {
  try {
    const data = await unidadService.listarPendientes(
      { ubicacion: req.query.ubicacion || null },
      req.usuario
    );
    return ok(res, data, 'Unidades pendientes de identificar');
  } catch (err) {
    return next(err);
  }
}

async function identificar(req, res, next) {
  try {
    const data = await unidadService.identificarPendientes(req.body, req.usuario, obtenerIp(req));
    return ok(res, data, `${data.unidades_identificadas} unidad(es) identificada(s) correctamente`);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listarStock,
  listarUnidades,
  consultarPorSerial,
  listarPendientes,
  identificar
};
