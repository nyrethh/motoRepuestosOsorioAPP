const db = require('../database/db');
const unidadRepository = require('../repository/unidadRepository');
const auditoriaHelper = require('../utils/auditoriaHelper');
const { normalizarSerial, normalizarSeriales } = require('../utils/numeracion');
const { esPaginado, parsearPaginacion } = require('../utils/paginacion');
const { AppError } = require('../middleware/errores');

async function listarStock(filtros = {}, actor = null) {
  const ubicacion = actor?.fk_ubicacion || filtros.ubicacion || null;
  return unidadRepository.listarStock({
    ...filtros,
    ubicacion,
    solo_bajo: String(filtros.solo_bajo) === 'true'
  });
}

async function listarUnidades(filtros = {}, actor = null) {
  const ubicacion = actor?.fk_ubicacion || filtros.ubicacion || null;
  const pag = esPaginado(filtros) ? parsearPaginacion(filtros, { page: 1, limit: 25, maxLimit: 200 }) : {};
  return unidadRepository.listarUnidades({
    ...filtros,
    ...pag,
    ubicacion
  });
}

async function consultarPorSerial(serialParam) {
  const serial = normalizarSerial(serialParam);
  if (!serial) throw new AppError('Debe indicar un serial válido.', 400);

  const unidad = await unidadRepository.obtenerPorSerial(serial);
  if (!unidad) {
    throw new AppError(`No se encontró ninguna unidad con el serial "${serial}".`, 404);
  }

  const historial = await unidadRepository.obtenerHistorialUnidad(unidad.id_unidad);
  return {
    unidad,
    historial
  };
}

async function listarPendientes(filtros = {}, actor = null) {
  const ubicacion = actor?.fk_ubicacion || filtros.ubicacion || null;
  return unidadRepository.listarResumenPendientes({ ubicacion });
}

async function identificarPendientes(datos, actor, ip) {
  const fk_variante = parseInt(datos.fk_variante, 10);
  const fk_ubicacion = String(datos.fk_ubicacion || datos.ubicacion || actor.fk_ubicacion || '').trim();
  const seriales = normalizarSeriales(datos.seriales);

  if (!Number.isInteger(fk_variante)) {
    throw new AppError('Debe indicar una variante válida.', 400);
  }
  if (!fk_ubicacion) {
    throw new AppError('Debe indicar la ubicación de las unidades pendientes.', 400);
  }
  if (actor.fk_ubicacion && fk_ubicacion !== actor.fk_ubicacion) {
    throw new AppError(
      `Solo puede identificar unidades en su ubicación asignada (${actor.fk_ubicacion}).`,
      403
    );
  }
  if (!seriales.length) {
    throw new AppError('Indica seriales válidos y distintos.', 400);
  }
  if (new Set(seriales).size !== seriales.length) {
    throw new AppError('Indica seriales válidos y distintos.', 400);
  }

  return db.withTransaction(async (client) => {
    const afectadas = await unidadRepository.identificarPendientes(
      { fk_variante, fk_ubicacion, seriales },
      client
    );

    const resultado = {
      fk_variante,
      fk_ubicacion,
      seriales,
      unidades_identificadas: afectadas
    };

    await auditoriaHelper.registrar({
      tabla: 'unidades_motos',
      operacion: 'UPDATE',
      idRegistro: fk_variante,
      datosAnteriores: { fk_variante, fk_ubicacion, pendientes_identificadas: afectadas },
      datosNuevos: resultado,
      idUsuario: actor.id_usuario,
      ip,
      client
    });

    return resultado;
  });
}

module.exports = {
  listarStock,
  listarUnidades,
  consultarPorSerial,
  listarPendientes,
  identificarPendientes
};
