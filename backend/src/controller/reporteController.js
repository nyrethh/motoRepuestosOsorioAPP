const reporteService = require('../service/reporteService');
const { ok } = require('../utils/respuesta');

async function ventas(req, res, next) {
  try {
    const data = await reporteService.ventas(
      {
        desde: req.query.desde || null,
        hasta: req.query.hasta || null,
        ubicacion: req.query.ubicacion || null
      },
      req.usuario
    );
    return ok(res, data, 'Reporte de ventas generado');
  } catch (err) {
    return next(err);
  }
}

async function cobranzas(req, res, next) {
  try {
    const data = await reporteService.cobranzas(
      {
        desde: req.query.desde || null,
        hasta: req.query.hasta || null,
        ubicacion: req.query.ubicacion || null
      },
      req.usuario
    );
    return ok(res, data, 'Reporte de cobranzas generado');
  } catch (err) {
    return next(err);
  }
}

async function rentabilidad(req, res, next) {
  try {
    const data = await reporteService.rentabilidad(
      {
        desde: req.query.desde || null,
        hasta: req.query.hasta || null,
        ubicacion: req.query.ubicacion || null
      },
      req.usuario
    );
    return ok(res, data, 'Reporte de rentabilidad generado');
  } catch (err) {
    return next(err);
  }
}

async function valorInventario(req, res, next) {
  try {
    const data = await reporteService.valorInventario(
      { ubicacion: req.query.ubicacion || null },
      req.usuario
    );
    return ok(res, data, 'Reporte de valor de inventario generado');
  } catch (err) {
    return next(err);
  }
}

async function resumenSucursales(req, res, next) {
  try {
    const data = await reporteService.resumenSucursales(
      {
        desde: req.query.desde || null,
        hasta: req.query.hasta || null,
        ubicacion: req.query.ubicacion || null
      },
      req.usuario
    );
    return ok(res, data, 'Resumen por sucursal generado');
  } catch (err) {
    return next(err);
  }
}

async function historialMoto(req, res, next) {
  try {
    const data = await reporteService.historialMoto(decodeURIComponent(req.params.serial));
    return ok(res, data, 'Historial de la moto generado');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  ventas,
  cobranzas,
  rentabilidad,
  valorInventario,
  resumenSucursales,
  historialMoto
};
