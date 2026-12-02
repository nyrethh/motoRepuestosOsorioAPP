const pagoCompraService = require('../service/pagoCompraService');
const { ok, creado } = require('../utils/respuesta');
const { obtenerIp } = require('../utils/auditoriaHelper');

async function listar(req, res, next) {
  try {
    const data = await pagoCompraService.listar({
      estado: req.query.estado || 'pendiente',
      fk_proveedor: req.query.fk_proveedor || null,
      ubicacion: req.query.ubicacion || null,
      busqueda: req.query.busqueda || null
    });
    return ok(res, data, 'Cuentas por pagar listadas correctamente');
  } catch (err) {
    return next(err);
  }
}

async function ultimasTasas(req, res, next) {
  try {
    const data = await pagoCompraService.obtenerUltimasTasas();
    return ok(res, data, 'Últimas tasas de cambio');
  } catch (err) {
    return next(err);
  }
}

async function estadoCuentaProveedor(req, res, next) {
  try {
    const idProveedor = parseInt(req.params.idProveedor, 10);
    const data = await pagoCompraService.obtenerEstadoCuentaProveedor(idProveedor);
    return ok(res, data, 'Estado de cuenta del proveedor');
  } catch (err) {
    return next(err);
  }
}

async function obtener(req, res, next) {
  try {
    const idCompra = parseInt(req.params.idCompra, 10);
    const data = await pagoCompraService.obtenerDetalleCompra(idCompra);
    return ok(res, data);
  } catch (err) {
    return next(err);
  }
}

async function registrarPago(req, res, next) {
  try {
    const idCompra = parseInt(req.params.idCompra, 10);
    const data = await pagoCompraService.registrarPago(
      idCompra,
      req.body,
      req.usuario,
      obtenerIp(req)
    );
    return creado(res, data, 'Pago a proveedor registrado correctamente');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listar,
  ultimasTasas,
  estadoCuentaProveedor,
  obtener,
  registrarPago
};
