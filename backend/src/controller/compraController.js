const compraService = require('../service/compraService');
const { ok, okPaginado, creado } = require('../utils/respuesta');
const { obtenerIp } = require('../utils/auditoriaHelper');

async function listar(req, res, next) {
  try {
    const data = await compraService.listar(
      {
        desde: req.query.desde || null,
        hasta: req.query.hasta || null,
        fk_proveedor: req.query.fk_proveedor || null,
        ubicacion: req.query.ubicacion || null,
        estado: req.query.estado || null,
        tipo_pago: req.query.tipo_pago || null,
        busqueda: req.query.busqueda || null,
        page: req.query.page,
        limit: req.query.limit
      },
      req.usuario
    );
    return okPaginado(res, data, 'Compras listadas correctamente');
  } catch (err) {
    return next(err);
  }
}

async function obtener(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const data = await compraService.obtenerDetalle(id);
    return ok(res, data);
  } catch (err) {
    return next(err);
  }
}

async function crear(req, res, next) {
  try {
    const data = await compraService.crear(req.body, req.usuario, obtenerIp(req));
    return creado(res, data, 'Compra registrada correctamente');
  } catch (err) {
    return next(err);
  }
}

async function anular(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const data = await compraService.anular(id, req.usuario, obtenerIp(req));
    return ok(
      res,
      data,
      'Compra anulada comercialmente (el kardex inmutable no descuenta stock)'
    );
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listar,
  obtener,
  crear,
  anular
};
