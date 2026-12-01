const proveedorService = require('../service/proveedorService');
const { ok, creado } = require('../utils/respuesta');
const { obtenerIp } = require('../utils/auditoriaHelper');

async function listar(req, res, next) {
  try {
    const data = await proveedorService.listar({
      estado: req.query.estado || null,
      busqueda: req.query.busqueda || null
    });
    return ok(res, data, 'Proveedores listados correctamente');
  } catch (err) {
    return next(err);
  }
}

async function obtener(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const data = await proveedorService.obtenerPorId(id);
    return ok(res, data);
  } catch (err) {
    return next(err);
  }
}

async function crear(req, res, next) {
  try {
    const data = await proveedorService.crear(req.body, req.usuario, obtenerIp(req));
    return creado(res, data, 'Proveedor registrado correctamente');
  } catch (err) {
    return next(err);
  }
}

async function actualizar(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const data = await proveedorService.actualizar(id, req.body, req.usuario, obtenerIp(req));
    return ok(res, data, 'Proveedor actualizado correctamente');
  } catch (err) {
    return next(err);
  }
}

async function eliminar(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const data = await proveedorService.eliminar(id, req.usuario, obtenerIp(req));
    return ok(res, data, 'Proveedor inactivado correctamente');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listar,
  obtener,
  crear,
  actualizar,
  eliminar
};
