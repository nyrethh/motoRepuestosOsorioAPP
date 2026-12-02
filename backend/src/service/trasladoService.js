const db = require('../database/db');
const trasladoRepository = require('../repository/trasladoRepository');
const ubicacionRepository = require('../repository/ubicacionRepository');
const varianteRepository = require('../repository/varianteRepository');
const auditoriaHelper = require('../utils/auditoriaHelper');
const { normalizarSeriales } = require('../utils/numeracion');
const { AppError } = require('../middleware/errores');

async function listar(filtros = {}, actor = null) {
  const filtrosAplicados = { ...filtros };
  // Si el usuario tiene ubicación fija, limitar la consulta a traslados que involucren su sede
  if (actor?.fk_ubicacion && !filtrosAplicados.origen && !filtrosAplicados.destino) {
    filtrosAplicados.ubicacion = actor.fk_ubicacion;
  }
  return trasladoRepository.listar(filtrosAplicados);
}

async function obtenerPorId(idMovimiento) {
  const traslado = await trasladoRepository.obtenerPorId(idMovimiento);
  if (!traslado) throw new AppError('Traslado no encontrado.', 404);
  return traslado;
}

async function crear(datos, actor, ip) {
  const origenEntrada = datos.origen ? String(datos.origen).trim() : null;
  const destinoEntrada = datos.destino ? String(datos.destino).trim() : null;
  const fk_variante = parseInt(datos.fk_variante, 10);
  const nota = String(datos.nota || '').trim();

  // Resolver ubicación con restricción de sucursal:
  // - Admin (fk_ubicacion === null): puede elegir cualquier par (origen, destino).
  // - Operador con fk_ubicacion fija: puede enviar desde su sede o recibir hacia su sede,
  //   nunca mover stock entre dos sedes ajenas.
  const origen = origenEntrada || actor.fk_ubicacion || '';
  const destino = destinoEntrada || '';

  if (!origen || !destino) {
    throw new AppError('Debe indicar la ubicación de origen y la ubicación de destino.', 400);
  }
  if (origen === destino) {
    throw new AppError('La ubicación de origen y destino deben ser distintas.', 400);
  }
  if (actor.fk_ubicacion && origen !== actor.fk_ubicacion && destino !== actor.fk_ubicacion) {
    throw new AppError(
      `Solo puede registrar traslados que tengan como origen o destino su ubicación asignada (${actor.fk_ubicacion}).`,
      403
    );
  }
  if (!Number.isInteger(fk_variante)) {
    throw new AppError('Debe seleccionar una variante de producto válida.', 400);
  }
  if (!nota) {
    throw new AppError('La nota o motivo del traslado es obligatoria.', 400);
  }

  const [ubOrigen, ubDestino, variante] = await Promise.all([
    ubicacionRepository.obtenerPorId(origen),
    ubicacionRepository.obtenerPorId(destino),
    varianteRepository.obtenerPorId(fk_variante)
  ]);

  if (!ubOrigen) throw new AppError(`La ubicación de origen "${origen}" no existe.`, 400);
  if (!ubDestino) throw new AppError(`La ubicación de destino "${destino}" no existe.`, 400);
  if (!variante || variante.estado_variante !== 'A' || variante.estado_prod !== 'A') {
    throw new AppError('La variante seleccionada no existe o está inactiva.', 400);
  }

  let seriales = null;
  let cantidad = parseInt(datos.cantidad, 10);

  if (variante.requiere_serial) {
    seriales = normalizarSeriales(datos.seriales);
    if (!seriales.length) {
      throw new AppError('Debes indicar un serial por cada moto.', 400);
    }
    const unicos = new Set(seriales);
    if (unicos.size !== seriales.length) {
      throw new AppError('Los seriales deben ser válidos y distintos.', 400);
    }
    if (Number.isInteger(cantidad) && cantidad > 0 && cantidad !== seriales.length) {
      throw new AppError('La cantidad debe coincidir con el número de seriales seleccionados.', 400);
    }
    cantidad = seriales.length;
  } else {
    if (!Number.isInteger(cantidad) || cantidad <= 0) {
      throw new AppError('La cantidad a trasladar debe ser un entero mayor a 0.', 400);
    }
  }

  return db.withTransaction(async (client) => {
    // Única escritura directa de la app en movimientos; triggers mueven stock y unidades_motos
    const idMovimiento = await trasladoRepository.registrar(
      {
        fk_variante,
        cantidad,
        origen,
        destino,
        seriales,
        nota,
        actor: actor.usuario
      },
      client
    );

    const creado = await trasladoRepository.obtenerPorId(idMovimiento, client);

    await auditoriaHelper.registrar({
      tabla: 'movimientos',
      operacion: 'INSERT',
      idRegistro: 0,
      datosAnteriores: null,
      datosNuevos: creado,
      idUsuario: actor.id_usuario,
      ip,
      client
    });

    return creado;
  });
}

module.exports = {
  listar,
  obtenerPorId,
  crear
};
