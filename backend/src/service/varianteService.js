const db = require('../database/db');
const varianteRepository = require('../repository/varianteRepository');
const productoRepository = require('../repository/productoRepository');
const auditoriaHelper = require('../utils/auditoriaHelper');
const { AppError } = require('../middleware/errores');

async function listar(filtros = {}, actor = null) {
  const ubicacion = actor?.fk_ubicacion || filtros.ubicacion || null;
  return varianteRepository.listar({ ...filtros, ubicacion });
}

async function obtenerPorId(idVariante) {
  const variante = await varianteRepository.obtenerPorId(idVariante);
  if (!variante) throw new AppError('Variante de producto no encontrada.', 404);
  return variante;
}

async function crear(datos, actor, ip) {
  const fk_producto = String(datos.fk_producto || '').trim().toUpperCase();
  const cilindrada = datos.cilindrada ? String(datos.cilindrada).trim() : null;
  const color = datos.color ? String(datos.color).trim() : null;
  const anio_modelo =
    datos.anio_modelo !== undefined && datos.anio_modelo !== null && datos.anio_modelo !== ''
      ? parseInt(datos.anio_modelo, 10)
      : null;
  const codigo_barras = datos.codigo_barras ? String(datos.codigo_barras).trim() : null;
  const stock_minimo =
    datos.stock_minimo !== undefined && datos.stock_minimo !== ''
      ? parseInt(datos.stock_minimo, 10)
      : 2;
  const estado_variante = (datos.estado_variante || 'A').toUpperCase();

  if (!fk_producto) {
    throw new AppError('Debe indicar el código del producto (fk_producto).', 400);
  }
  if (!Number.isInteger(stock_minimo) || stock_minimo < 0) {
    throw new AppError('El stock mínimo debe ser un entero mayor o igual a 0.', 400);
  }
  if (anio_modelo !== null && (!Number.isInteger(anio_modelo) || anio_modelo < 1950 || anio_modelo > 2100)) {
    throw new AppError('El año del modelo es inválido.', 400);
  }
  if (!['A', 'I'].includes(estado_variante)) {
    throw new AppError("El estado debe ser 'A' o 'I'.", 400);
  }

  const producto = await productoRepository.obtenerPorCodigo(fk_producto);
  if (!producto || producto.estado_prod !== 'A') {
    throw new AppError('El producto seleccionado no existe o está inactivo.', 400);
  }

  return db.withTransaction(async (client) => {
    const idVariante = await varianteRepository.agregar(
      {
        fk_producto,
        cilindrada,
        color,
        anio_modelo,
        codigo_barras,
        stock_minimo,
        estado_variante
      },
      client
    );
    const creada = await varianteRepository.obtenerPorId(idVariante, client);

    await auditoriaHelper.registrar({
      tabla: 'producto_variantes',
      operacion: 'INSERT',
      idRegistro: idVariante,
      datosAnteriores: null,
      datosNuevos: creada,
      idUsuario: actor.id_usuario,
      ip,
      client
    });

    return creada;
  });
}

async function actualizar(idVariante, datos, actor, ip) {
  const anterior = await varianteRepository.obtenerPorId(idVariante);
  if (!anterior) throw new AppError('Variante de producto no encontrada.', 404);

  const fk_producto =
    datos.fk_producto !== undefined
      ? String(datos.fk_producto).trim().toUpperCase()
      : anterior.fk_producto;
  const cilindrada =
    datos.cilindrada !== undefined
      ? datos.cilindrada
        ? String(datos.cilindrada).trim()
        : null
      : anterior.cilindrada;
  const color =
    datos.color !== undefined ? (datos.color ? String(datos.color).trim() : null) : anterior.color;
  const anio_modelo =
    datos.anio_modelo !== undefined
      ? datos.anio_modelo !== null && datos.anio_modelo !== ''
        ? parseInt(datos.anio_modelo, 10)
        : null
      : anterior.anio_modelo;
  const codigo_barras =
    datos.codigo_barras !== undefined
      ? datos.codigo_barras
        ? String(datos.codigo_barras).trim()
        : null
      : anterior.codigo_barras;
  const stock_minimo =
    datos.stock_minimo !== undefined ? parseInt(datos.stock_minimo, 10) : anterior.stock_minimo;
  const estado_variante =
    datos.estado_variante !== undefined
      ? String(datos.estado_variante).toUpperCase()
      : anterior.estado_variante;

  if (!Number.isInteger(stock_minimo) || stock_minimo < 0) {
    throw new AppError('El stock mínimo debe ser un entero mayor o igual a 0.', 400);
  }
  if (!['A', 'I'].includes(estado_variante)) {
    throw new AppError("El estado debe ser 'A' o 'I'.", 400);
  }

  return db.withTransaction(async (client) => {
    await varianteRepository.modificar(
      {
        id_variante: idVariante,
        fk_producto,
        cilindrada,
        color,
        anio_modelo,
        codigo_barras,
        stock_minimo,
        estado_variante
      },
      client
    );
    const actualizada = await varianteRepository.obtenerPorId(idVariante, client);

    await auditoriaHelper.registrar({
      tabla: 'producto_variantes',
      operacion: 'UPDATE',
      idRegistro: idVariante,
      datosAnteriores: anterior,
      datosNuevos: actualizada,
      idUsuario: actor.id_usuario,
      ip,
      client
    });

    return actualizada;
  });
}

async function eliminar(idVariante, actor, ip) {
  return actualizar(idVariante, { estado_variante: 'I' }, actor, ip);
}

module.exports = {
  listar,
  obtenerPorId,
  crear,
  actualizar,
  eliminar
};
