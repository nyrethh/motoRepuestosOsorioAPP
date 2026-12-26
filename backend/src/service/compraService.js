const db = require('../database/db');
const settingsStore = require('../config/settingsStore');
const compraRepository = require('../repository/compraRepository');
const proveedorRepository = require('../repository/proveedorRepository');
const ubicacionRepository = require('../repository/ubicacionRepository');
const varianteRepository = require('../repository/varianteRepository');
const productoRepository = require('../repository/productoRepository');
const auditoriaHelper = require('../utils/auditoriaHelper');
const { siguienteNumero, normalizarSeriales, redondear } = require('../utils/numeracion');
const { validarYCalcularPago } = require('../utils/moneda');
const { esPaginado, parsearPaginacion } = require('../utils/paginacion');
const { AppError } = require('../middleware/errores');

async function listar(filtros = {}, actor = null) {
  const ubicacion = actor?.fk_ubicacion || filtros.ubicacion || null;
  const pag = esPaginado(filtros) ? parsearPaginacion(filtros, { page: 1, limit: 25, maxLimit: 200 }) : {};
  return compraRepository.listar({ ...filtros, ...pag, ubicacion });
}

async function obtenerDetalle(idCompra) {
  const compra = await compraRepository.obtenerPorId(idCompra);
  if (!compra) throw new AppError('Compra no encontrada.', 404);
  const [detalles, pagos] = await Promise.all([
    compraRepository.obtenerDetalles(idCompra),
    compraRepository.obtenerPagos(idCompra)
  ]);
  return { ...compra, detalles, pagos };
}

async function crear(datos, actor, ip) {
  const fk_proveedor = parseInt(datos.fk_proveedor, 10);
  const fk_ubicacion_destino = String(
    datos.fk_ubicacion_destino || actor.fk_ubicacion || ''
  ).trim();
  const tipo_pago = String(datos.tipo_pago || 'credito').trim().toLowerCase();
  const detallesEntrada = Array.isArray(datos.detalles) ? datos.detalles : [];

  if (!Number.isInteger(fk_proveedor)) {
    throw new AppError('Debe indicar un proveedor válido.', 400);
  }
  if (!fk_ubicacion_destino) {
    throw new AppError('Debe indicar la ubicación de destino de la compra.', 400);
  }
  if (actor?.fk_ubicacion && fk_ubicacion_destino !== actor.fk_ubicacion) {
    throw new AppError(
      `Solo puede registrar entradas/compras en su ubicación asignada (${actor.fk_ubicacion}).`,
      403
    );
  }
  if (!['contado', 'credito'].includes(tipo_pago)) {
    throw new AppError("El tipo de pago debe ser 'contado' o 'credito'.", 400);
  }
  if (!detallesEntrada.length) {
    throw new AppError('La compra debe incluir al menos un producto/variante.', 400);
  }

  const proveedor = await proveedorRepository.obtenerPorId(fk_proveedor);
  if (!proveedor || proveedor.estado_prov !== 'A') {
    throw new AppError('El proveedor seleccionado no existe o está inactivo.', 400);
  }

  const ubicacion = await ubicacionRepository.obtenerPorId(fk_ubicacion_destino);
  if (!ubicacion) {
    throw new AppError('La ubicación de destino no existe.', 400);
  }

  // Preparar y validar cada línea antes de abrir la transacción
  const lineasPreparadas = [];
  const serialesGlobalesCompra = new Set();

  for (const item of detallesEntrada) {
    const fk_variante = parseInt(item.fk_variante, 10);
    const cantidad = parseInt(item.cantidad, 10);
    const costo_unitario_base = redondear(item.costo_unitario_base, 2);

    if (!Number.isInteger(fk_variante)) {
      throw new AppError('Todas las líneas deben indicar una variante válida.', 400);
    }
    if (!Number.isInteger(cantidad) || cantidad <= 0) {
      throw new AppError('La cantidad de cada línea debe ser mayor a 0.', 400);
    }
    if (!Number.isFinite(costo_unitario_base) || costo_unitario_base < 0) {
      throw new AppError('El costo unitario debe ser un número válido mayor o igual a 0.', 400);
    }

    const variante = await varianteRepository.obtenerPorId(fk_variante);
    if (!variante || variante.estado_variante !== 'A' || variante.estado_prod !== 'A') {
      throw new AppError(`La variante #${fk_variante} no existe o está inactiva.`, 400);
    }

    let seriales = null;
    if (variante.requiere_serial) {
      seriales = normalizarSeriales(item.seriales);
      if (seriales.length !== cantidad) {
        throw new AppError('Debes indicar un serial por cada moto comprada.', 400);
      }
      const unicosLinea = new Set(seriales);
      if (unicosLinea.size !== seriales.length) {
        throw new AppError('Los seriales deben ser válidos y distintos.', 400);
      }
      for (const s of seriales) {
        if (serialesGlobalesCompra.has(s)) {
          throw new AppError(`El serial ${s} está repetido dentro de la misma compra.`, 400);
        }
        serialesGlobalesCompra.add(s);
      }
    }

    const subtotal_base = redondear(cantidad * costo_unitario_base, 2);
    lineasPreparadas.push({
      fk_variante,
      fk_producto: variante.fk_producto,
      cantidad,
      costo_unitario_base,
      subtotal_base,
      seriales
    });
  }

  const total_base = redondear(
    lineasPreparadas.reduce((acc, l) => acc + l.subtotal_base, 0),
    2
  );

  // Si es contado, validar el pago inicial antes de escribir
  const monedaBase = settingsStore.leerConfiguracion().moneda_base || 'USD';
  let pagoInicial = null;
  if (tipo_pago === 'contado') {
    const pagoEntrada = datos.pago || {
      moneda: monedaBase,
      metodo_pago: 'efectivo',
      monto_recibido: total_base,
      tasa_cambio: 1,
      notas: 'Pago inicial de compra al contado'
    };
    pagoInicial = validarYCalcularPago(pagoEntrada, monedaBase);
    if (Math.abs(pagoInicial.monto_base - total_base) <= 0.01) {
      pagoInicial.monto_base = total_base;
    }
    if (pagoInicial.monto_base > total_base) {
      throw new AppError('El monto del pago inicial no puede superar el total de la compra.', 400);
    }
  } else if (datos.pago && Number(datos.pago.monto_recibido) > 0) {
    pagoInicial = validarYCalcularPago(datos.pago, monedaBase);
    if (pagoInicial.monto_base > total_base) {
      throw new AppError('El abono inicial no puede superar el total de la compra.', 400);
    }
  }

  const MONEDAS_PACTADAS = ['USD', 'VES', 'COP', 'USDT'];
  const moneda_pactada = String(datos.moneda_pactada || pagoInicial?.moneda || monedaBase)
    .trim()
    .toUpperCase();
  if (!MONEDAS_PACTADAS.includes(moneda_pactada)) {
    throw new AppError(`Moneda pactada inválida: "${moneda_pactada}".`, 400);
  }
  const tasaRaw =
    moneda_pactada === 'USD'
      ? 1
      : Number(datos.tasa_pactada || pagoInicial?.tasa_cambio || 0);
  if (!Number.isFinite(tasaRaw) || tasaRaw <= 0) {
    throw new AppError(`Ingresa una tasa de cambio válida para ${moneda_pactada}.`, 400);
  }
  const tasa_pactada = redondear(tasaRaw, 4);

  return db.withTransaction(async (client) => {
    const numero_compra = await siguienteNumero(client, {
      tabla: 'compras',
      columna: 'numero_compra',
      prefijo: 'C'
    });

    const id_compra = await compraRepository.agregarCompra(
      {
        numero_compra,
        fk_proveedor,
        fk_usuario: actor.id_usuario,
        fk_ubicacion_destino,
        total_base,
        tipo_pago,
        estado_compra: 'completada'
      },
      client
    );

    await compraRepository.actualizarMonedaPactada(
      id_compra,
      { moneda_pactada, tasa_pactada },
      client
    );

    // Insertar detalles -> el trigger trg_detalle_compra_kardex crea movimiento, unidades y suma stock
    for (const linea of lineasPreparadas) {
      await compraRepository.agregarDetalle(
        {
          fk_compra: id_compra,
          fk_variante: linea.fk_variante,
          cantidad: linea.cantidad,
          costo_unitario_base: linea.costo_unitario_base,
          subtotal_base: linea.subtotal_base,
          seriales: linea.seriales
        },
        client
      );

      // Si cambió el costo base del producto, actualizarlo y dejar registro en historial_precios
      const prodActual = await productoRepository.obtenerPorCodigo(linea.fk_producto, client);
      if (prodActual && Number(prodActual.precio_compra_base) !== linea.costo_unitario_base) {
        await productoRepository.modificar(
          {
            codigo: prodActual.codigo,
            nombre: prodActual.nombre,
            descripcion: prodActual.descripcion,
            fk_categoria: prodActual.fk_categoria,
            fk_proveedor: prodActual.fk_proveedor,
            requiere_serial: prodActual.requiere_serial,
            precio_compra_base: linea.costo_unitario_base,
            precio_venta_base: Number(prodActual.precio_venta_base),
            estado_prod: prodActual.estado_prod
          },
          client
        );

        await productoRepository.registrarHistorialPrecio(
          {
            fk_producto: prodActual.codigo,
            precio_costo_anterior: Number(prodActual.precio_compra_base),
            precio_costo_nuevo: linea.costo_unitario_base,
            precio_venta_anterior: Number(prodActual.precio_venta_base),
            precio_venta_nuevo: Number(prodActual.precio_venta_base),
            fk_usuario: actor.id_usuario
          },
          client
        );
      }
    }

    if (pagoInicial) {
      await compraRepository.agregarPago({ fk_compra: id_compra, ...pagoInicial }, client);
    }

    const compra = await compraRepository.obtenerPorId(id_compra, client);
    const detalles = await compraRepository.obtenerDetalles(id_compra, client);
    const pagos = await compraRepository.obtenerPagos(id_compra, client);
    const resultado = { ...compra, detalles, pagos };

    await auditoriaHelper.registrar({
      tabla: 'compras',
      operacion: 'INSERT',
      idRegistro: id_compra,
      datosAnteriores: null,
      datosNuevos: resultado,
      idUsuario: actor.id_usuario,
      ip,
      client
    });

    return resultado;
  });
}

async function anular(idCompra, actor, ip) {
  const anterior = await compraRepository.obtenerPorId(idCompra);
  if (!anterior) throw new AppError('Compra no encontrada.', 404);
  if (anterior.estado_compra === 'anulada') {
    throw new AppError('La compra ya se encuentra anulada.', 409);
  }

  return db.withTransaction(async (client) => {
    // Anulación comercial únicamente: el kardex es inmutable y no descuenta stock
    await compraRepository.modificarCompra(
      {
        id_compra: anterior.id_compra,
        numero_compra: anterior.numero_compra,
        fk_proveedor: anterior.fk_proveedor,
        fk_usuario: anterior.fk_usuario,
        fk_ubicacion_destino: anterior.fk_ubicacion_destino,
        total_base: Number(anterior.total_base),
        tipo_pago: anterior.tipo_pago,
        estado_compra: 'anulada'
      },
      client
    );

    const actualizada = await compraRepository.obtenerPorId(idCompra, client);

    await auditoriaHelper.registrar({
      tabla: 'compras',
      operacion: 'UPDATE',
      idRegistro: idCompra,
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
  obtenerDetalle,
  crear,
  anular
};
