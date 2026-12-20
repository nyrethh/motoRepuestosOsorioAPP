const varianteService = require('../service/varianteService');
const { ok, creado } = require('../utils/respuesta');
const { obtenerIp } = require('../utils/auditoriaHelper');

async function listar(req, res, next) {
  try {
    const data = await varianteService.listar(
      {
        fk_producto: req.query.fk_producto || null,
        estado: req.query.estado || null,
        busqueda: req.query.busqueda || null,
        codigo_barras: req.query.codigo_barras || null,
        ubicacion: req.query.ubicacion || null,
        excluir_servicios: req.query.excluir_servicios
      },
      req.usuario
    );
    return ok(res, data, 'Variantes listadas correctamente');
  } catch (err) {
    return next(err);
  }
}

async function obtener(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const data = await varianteService.obtenerPorId(id);
    return ok(res, data);
  } catch (err) {
    return next(err);
  }
}

async function crear(req, res, next) {
  try {
    const data = await varianteService.crear(req.body, req.usuario, obtenerIp(req));
    return creado(res, data, 'Variante creada correctamente');
  } catch (err) {
    return next(err);
  }
}

async function actualizar(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const data = await varianteService.actualizar(id, req.body, req.usuario, obtenerIp(req));
    return ok(res, data, 'Variante actualizada correctamente');
  } catch (err) {
    return next(err);
  }
}

async function eliminar(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const data = await varianteService.eliminar(id, req.usuario, obtenerIp(req));
    return ok(res, data, 'Variante inactivada correctamente');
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
