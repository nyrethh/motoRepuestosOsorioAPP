const db = require('../database/db');
const ubicacionRepository = require('../repository/ubicacionRepository');
const auditoriaHelper = require('../utils/auditoriaHelper');
const { AppError } = require('../middleware/errores');

async function listar() {
  return ubicacionRepository.listar();
}

async function obtenerPorId(idUbicacion) {
  const ubicacion = await ubicacionRepository.obtenerPorId(idUbicacion);
  if (!ubicacion) {
    throw new AppError('Ubicación no encontrada.', 404);
  }
  return ubicacion;
}

async function crear(datos, actor, ip) {
  const id_ubicacion = String(datos.id_ubicacion || datos.nombre || '').trim();
  const nombre = String(datos.nombre || datos.id_ubicacion || '').trim();

  if (!id_ubicacion || !nombre) {
    throw new AppError('El identificador y nombre de la ubicación son obligatorios.', 400);
  }

  return db.withTransaction(async (client) => {
    await ubicacionRepository.agregar({ id_ubicacion, nombre }, client);
    const creada = await ubicacionRepository.obtenerPorId(id_ubicacion, client);

    await auditoriaHelper.registrar({
      tabla: 'ubicaciones',
      operacion: 'INSERT',
      idRegistro: 0,
      datosAnteriores: null,
      datosNuevos: creada,
      idUsuario: actor.id_usuario,
      ip,
      client
    });

    return creada;
  });
}

async function actualizar(idUbicacion, datos, actor, ip) {
  const id = decodeURIComponent(String(idUbicacion || '')).trim();
  const anterior = await ubicacionRepository.obtenerPorId(id);
  if (!anterior) {
    throw new AppError('Ubicación no encontrada.', 404);
  }

  const nombre = String(datos.nombre || '').trim();
  if (!nombre) {
    throw new AppError('El nombre de la ubicación es obligatorio.', 400);
  }

  return db.withTransaction(async (client) => {
    await ubicacionRepository.modificar({ id_ubicacion: id, nombre }, client);
    const actualizada = await ubicacionRepository.obtenerPorId(id, client);

    await auditoriaHelper.registrar({
      tabla: 'ubicaciones',
      operacion: 'UPDATE',
      idRegistro: 0,
      datosAnteriores: anterior,
      datosNuevos: actualizada,
      idUsuario: actor.id_usuario,
      ip,
      client
    });

    return actualizada;
  });
}

module.exports = {
  listar,
  obtenerPorId,
  crear,
  actualizar
};
