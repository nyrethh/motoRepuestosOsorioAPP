const pagoVentaService = require('../service/pagoVentaService');
const { ok, creado } = require('../utils/respuesta');
const { obtenerIp } = require('../utils/auditoriaHelper');

async function listar(req, res, next) {
  try {
    const data = await pagoVentaService.listar({
      estado: req.query.estado || 'pendiente',
      fk_cliente: req.query.fk_cliente || null,
      ubicacion: req.query.ubicacion || null,
      busqueda: req.query.busqueda || null
    });
    return ok(res, data, 'Cuentas por cobrar listadas correctamente');
  } catch (err) {
    return next(err);
  }
}

async function ultimasTasas(req, res, next) {
  try {
    const data = await pagoVentaService.obtenerUltimasTasas();
    return ok(res, data, 'Últimas tasas de cambio');
  } catch (err) {
    return next(err);
  }
}

async function estadoCuentaCliente(req, res, next) {
  try {
    const idCliente = parseInt(req.params.idCliente, 10);
    const data = await pagoVentaService.obtenerEstadoCuentaCliente(idCliente);
    return ok(res, data, 'Estado de cuenta del cliente');
  } catch (err) {
    return next(err);
  }
}

async function obtener(req, res, next) {
  try {
    const idFactura = parseInt(req.params.idFactura, 10);
    const data = await pagoVentaService.obtenerDetalleFactura(idFactura);
    return ok(res, data);
  } catch (err) {
    return next(err);
  }
}

async function registrarPago(req, res, next) {
  try {
    const idFactura = parseInt(req.params.idFactura, 10);
    const data = await pagoVentaService.registrarPago(
      idFactura,
      req.body,
      req.usuario,
      obtenerIp(req)
    );
    return creado(res, data, 'Pago registrado correctamente');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listar,
  ultimasTasas,
  estadoCuentaCliente,
  obtener,
  registrarPago
};
