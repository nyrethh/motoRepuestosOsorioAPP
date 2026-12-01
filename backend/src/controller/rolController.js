const rolService = require('../service/rolService');
const { ok, creado } = require('../utils/respuesta');
const { obtenerIp } = require('../utils/auditoriaHelper');

async function listarPermisos(req, res, next) {
  try {
    const data = await rolService.listarPermisosAgrupados();
    return ok(res, data, 'Permisos listados correctamente');
  } catch (err) {
    return next(err);
  }
}

async function listar(req, res, next) {
  try {
    const data = await rolService.listar();
    return ok(res, data, 'Roles listados correctamente');
  } catch (err) {
    return next(err);
  }
}

async function obtener(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const data = await rolService.obtenerPorId(id);
    return ok(res, data);
  } catch (err) {
    return next(err);
  }
}

async function crear(req, res, next) {
  try {
    const data = await rolService.crear(req.body, req.usuario, obtenerIp(req));
    return creado(res, data, 'Rol creado correctamente');
  } catch (err) {
    return next(err);
  }
}

async function actualizar(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const data = await rolService.actualizar(id, req.body, req.usuario, obtenerIp(req));
    return ok(res, data, 'Rol actualizado correctamente');
  } catch (err) {
    return next(err);
  }
}

async function eliminar(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const data = await rolService.eliminar(id, req.usuario, obtenerIp(req));
    return ok(res, data, 'Rol inactivado correctamente');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listarPermisos,
  listar,
  obtener,
  crear,
  actualizar,
  eliminar
};
