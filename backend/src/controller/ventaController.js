const ventaService = require('../service/ventaService');
const { ok, okPaginado, creado } = require('../utils/respuesta');
const { obtenerIp } = require('../utils/auditoriaHelper');

async function listar(req, res, next) {
  try {
    const data = await ventaService.listar(
      {
        desde: req.query.desde || null,
        hasta: req.query.hasta || null,
        fk_cliente: req.query.fk_cliente || null,
        ubicacion: req.query.ubicacion || null,
        estado: req.query.estado || null,
        tipo_pago: req.query.tipo_pago || null,
        busqueda: req.query.busqueda || null,
        page: req.query.page,
        limit: req.query.limit
      },
      req.usuario
    );
    return okPaginado(res, data, 'Ventas listadas correctamente');
  } catch (err) {
    return next(err);
  }
}

async function obtener(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const data = await ventaService.obtenerDetalle(id);
    return ok(res, data);
  } catch (err) {
    return next(err);
  }
}

async function crear(req, res, next) {
  try {
    const data = await ventaService.crear(req.body, req.usuario, obtenerIp(req));
    return creado(res, data, 'Venta registrada y facturada correctamente');
  } catch (err) {
    return next(err);
  }
}

async function crearRapida(req, res, next) {
  try {
    const data = await ventaService.crearRapida(req.body, req.usuario, obtenerIp(req));
    return creado(res, data, 'Venta rápida de repuestos/servicio registrada correctamente');
  } catch (err) {
    return next(err);
  }
}

async function anular(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const data = await ventaService.anular(id, req.usuario, obtenerIp(req));
    return ok(
      res,
      data,
      'Venta y factura anuladas comercialmente (la anulación no repone inventario)'
    );
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listar,
  obtener,
  crear,
  crearRapida,
  anular
};
