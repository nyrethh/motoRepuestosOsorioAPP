const clienteService = require('../service/clienteService');
const { ok, creado } = require('../utils/respuesta');
const { obtenerIp } = require('../utils/auditoriaHelper');

async function listar(req, res, next) {
  try {
    const data = await clienteService.listar({
      estado: req.query.estado || null,
      busqueda: req.query.busqueda || null
    });
    return ok(res, data, 'Clientes listados correctamente');
  } catch (err) {
    return next(err);
  }
}

async function obtener(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const data = await clienteService.obtenerPorId(id);
    return ok(res, data);
  } catch (err) {
    return next(err);
  }
}

async function historial(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const data = await clienteService.obtenerHistorial(id);
    return ok(res, data, 'Historial de compras del cliente');
  } catch (err) {
    return next(err);
  }
}

async function crear(req, res, next) {
  try {
    const data = await clienteService.crear(req.body, req.usuario, obtenerIp(req));
    return creado(res, data, 'Cliente registrado correctamente');
  } catch (err) {
    return next(err);
  }
}

async function actualizar(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const data = await clienteService.actualizar(id, req.body, req.usuario, obtenerIp(req));
    return ok(res, data, 'Cliente actualizado correctamente');
  } catch (err) {
    return next(err);
  }
}

async function eliminar(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const data = await clienteService.eliminar(id, req.usuario, obtenerIp(req));
    return ok(res, data, 'Cliente inactivado correctamente');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listar,
  obtener,
  historial,
  crear,
  actualizar,
  eliminar
};
