const usuarioService = require('../service/usuarioService');
const { ok, creado } = require('../utils/respuesta');
const { obtenerIp } = require('../utils/auditoriaHelper');

async function listar(req, res, next) {
  try {
    const data = await usuarioService.listar();
    return ok(res, data, 'Usuarios listados correctamente');
  } catch (err) {
    return next(err);
  }
}

async function obtener(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const data = await usuarioService.obtenerPorId(id);
    return ok(res, data);
  } catch (err) {
    return next(err);
  }
}

async function crear(req, res, next) {
  try {
    const data = await usuarioService.crear(req.body, req.usuario, obtenerIp(req));
    return creado(res, data, 'Usuario creado correctamente');
  } catch (err) {
    return next(err);
  }
}

async function actualizar(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const data = await usuarioService.actualizar(id, req.body, req.usuario, obtenerIp(req));
    return ok(res, data, 'Usuario actualizado correctamente');
  } catch (err) {
    return next(err);
  }
}

async function eliminar(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const data = await usuarioService.eliminar(id, req.usuario, obtenerIp(req));
    return ok(res, data, 'Usuario inactivado correctamente');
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
