const db = require('../database/db');
const categoriaRepository = require('../repository/categoriaRepository');
const auditoriaHelper = require('../utils/auditoriaHelper');
const { AppError } = require('../middleware/errores');

async function listar(filtros = {}) {
  return categoriaRepository.listar(filtros);
}

async function obtenerPorId(idCategoria) {
  const cat = await categoriaRepository.obtenerPorId(idCategoria);
  if (!cat) throw new AppError('Categoría no encontrada.', 404);
  return cat;
}

async function crear(datos, actor, ip) {
  const nombre = String(datos.nombre || '').trim();
  const descripcion = datos.descripcion ? String(datos.descripcion).trim() : null;
  const estado_cat = (datos.estado_cat || 'A').toUpperCase();

  if (!nombre) throw new AppError('El nombre de la categoría es obligatorio.', 400);
  if (!['A', 'I'].includes(estado_cat)) {
    throw new AppError("El estado debe ser 'A' o 'I'.", 400);
  }

  return db.withTransaction(async (client) => {
    const idCategoria = await categoriaRepository.agregar(
      { nombre, descripcion, estado_cat },
      client
    );
    const creada = await categoriaRepository.obtenerPorId(idCategoria, client);

    await auditoriaHelper.registrar({
      tabla: 'categoria_productos',
      operacion: 'INSERT',
      idRegistro: idCategoria,
      datosAnteriores: null,
      datosNuevos: creada,
      idUsuario: actor.id_usuario,
      ip,
      client
    });

    return creada;
  });
}

async function actualizar(idCategoria, datos, actor, ip) {
  const anterior = await categoriaRepository.obtenerPorId(idCategoria);
  if (!anterior) throw new AppError('Categoría no encontrada.', 404);

  const nombre = datos.nombre !== undefined ? String(datos.nombre).trim() : anterior.nombre;
  const descripcion =
    datos.descripcion !== undefined
      ? datos.descripcion
        ? String(datos.descripcion).trim()
        : null
      : anterior.descripcion;
  const estado_cat =
    datos.estado_cat !== undefined
      ? String(datos.estado_cat).toUpperCase()
      : anterior.estado_cat;

  if (!nombre) throw new AppError('El nombre de la categoría es obligatorio.', 400);
  if (!['A', 'I'].includes(estado_cat)) {
    throw new AppError("El estado debe ser 'A' o 'I'.", 400);
  }

  return db.withTransaction(async (client) => {
    await categoriaRepository.modificar(
      { id_categoria: idCategoria, nombre, descripcion, estado_cat },
      client
    );
    const actualizada = await categoriaRepository.obtenerPorId(idCategoria, client);

    await auditoriaHelper.registrar({
      tabla: 'categoria_productos',
      operacion: 'UPDATE',
      idRegistro: idCategoria,
      datosAnteriores: anterior,
      datosNuevos: actualizada,
      idUsuario: actor.id_usuario,
      ip,
      client
    });

    return actualizada;
  });
}

async function eliminar(idCategoria, actor, ip) {
  return actualizar(idCategoria, { estado_cat: 'I' }, actor, ip);
}

module.exports = {
  listar,
  obtenerPorId,
  crear,
  actualizar,
  eliminar
};
