const categoriaService = require('../service/categoriaService');
const { ok, creado } = require('../utils/respuesta');
const { obtenerIp } = require('../utils/auditoriaHelper');

async function listar(req, res, next) {
  try {
    const data = await categoriaService.listar({ estado: req.query.estado || null });
    return ok(res, data, 'Categorías listadas correctamente');
  } catch (err) {
    return next(err);
  }
}

async function obtener(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const data = await categoriaService.obtenerPorId(id);
    return ok(res, data);
  } catch (err) {
    return next(err);
  }
}

async function crear(req, res, next) {
  try {
    const data = await categoriaService.crear(req.body, req.usuario, obtenerIp(req));
    return creado(res, data, 'Categoría creada correctamente');
  } catch (err) {
    return next(err);
  }
}

async function actualizar(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const data = await categoriaService.actualizar(id, req.body, req.usuario, obtenerIp(req));
    return ok(res, data, 'Categoría actualizada correctamente');
  } catch (err) {
    return next(err);
  }
}

async function eliminar(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const data = await categoriaService.eliminar(id, req.usuario, obtenerIp(req));
    return ok(res, data, 'Categoría inactivada correctamente');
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
