const cajaService = require('../service/cajaService');
const { ok, okPaginado, creado } = require('../utils/respuesta');
const { obtenerIp } = require('../utils/auditoriaHelper');

async function saldos(req, res, next) {
  try {
    const data = await cajaService.obtenerSaldos(req.query, req.usuario);
    return ok(res, data, 'Saldos de caja consultados correctamente');
  } catch (err) {
    return next(err);
  }
}

async function listar(req, res, next) {
  try {
    const data = await cajaService.listarMovimientos(req.query, req.usuario);
    return okPaginado(res, data, 'Movimientos de caja listados correctamente');
  } catch (err) {
    return next(err);
  }
}

async function ultimasTasas(req, res, next) {
  try {
    const data = await cajaService.obtenerUltimasTasas();
    return ok(res, data);
  } catch (err) {
    return next(err);
  }
}

async function crear(req, res, next) {
  try {
    const data = await cajaService.registrarMovimiento(req.body, req.usuario, obtenerIp(req));
    return creado(res, data, 'Movimiento de caja registrado correctamente');
  } catch (err) {
    return next(err);
  }
}

async function anular(req, res, next) {
  try {
    const data = await cajaService.anularMovimiento(req.params.id, req.usuario, obtenerIp(req));
    return ok(res, data, 'Movimiento de caja anulado correctamente');
  } catch (err) {
    return next(err);
  }
}

async function origen(req, res, next) {
  try {
    const data = await cajaService.obtenerOrigenSaldo(req.query.ubicacion, req.usuario);
    return ok(res, data, 'Origen de saldo consultado correctamente');
  } catch (err) {
    return next(err);
  }
}

async function cierreDia(req, res, next) {
  try {
    const data = await cajaService.obtenerCierreDia(req.query, req.usuario);
    return ok(res, data, 'Resumen de cierre del día consultado correctamente');
  } catch (err) {
    return next(err);
  }
}

async function registrarCierre(req, res, next) {
  try {
    const data = await cajaService.registrarCierreDia(req.body, req.usuario, obtenerIp(req));
    return creado(res, data, 'Cierre del día registrado correctamente');
  } catch (err) {
    return next(err);
  }
}

async function listarCierres(req, res, next) {
  try {
    const data = await cajaService.listarCierres(req.query, req.usuario);
    return okPaginado(res, data, 'Historial de cierres listado correctamente');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  saldos,
  origen,
  listar,
  ultimasTasas,
  crear,
  anular,
  cierreDia,
  registrarCierre,
  listarCierres
};
