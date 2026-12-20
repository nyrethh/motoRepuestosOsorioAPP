const productoService = require('../service/productoService');
const { ok, creado } = require('../utils/respuesta');
const { obtenerIp } = require('../utils/auditoriaHelper');

async function listar(req, res, next) {
  try {
    const data = await productoService.listar({
      estado: req.query.estado || null,
      busqueda: req.query.busqueda || null,
      fk_categoria: req.query.fk_categoria || null,
      requiere_serial: req.query.requiere_serial,
      es_servicio: req.query.es_servicio
    });
    return ok(res, data, 'Productos listados correctamente');
  } catch (err) {
    return next(err);
  }
}

async function obtener(req, res, next) {
  try {
    const data = await productoService.obtenerPorCodigo(decodeURIComponent(req.params.codigo));
    return ok(res, data);
  } catch (err) {
    return next(err);
  }
}

async function historialPrecios(req, res, next) {
  try {
    const data = await productoService.obtenerHistorialPrecios(decodeURIComponent(req.params.codigo));
    return ok(res, data, 'Historial de precios del producto');
  } catch (err) {
    return next(err);
  }
}

async function crear(req, res, next) {
  try {
    const data = await productoService.crear(req.body, req.usuario, obtenerIp(req));
    return creado(res, data, 'Producto creado correctamente');
  } catch (err) {
    return next(err);
  }
}

async function actualizar(req, res, next) {
  try {
    const data = await productoService.actualizar(
      req.params.codigo,
      req.body,
      req.usuario,
      obtenerIp(req)
    );
    return ok(res, data, 'Producto actualizado correctamente');
  } catch (err) {
    return next(err);
  }
}

async function eliminar(req, res, next) {
  try {
    const data = await productoService.eliminar(req.params.codigo, req.usuario, obtenerIp(req));
    return ok(res, data, 'Producto inactivado correctamente');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listar,
  obtener,
  historialPrecios,
  crear,
  actualizar,
  eliminar
};
