const db = require('../database/db');
const settingsStore = require('../config/settingsStore');
const ventaRepository = require('../repository/ventaRepository');
const cierreRepository = require('../repository/cierreRepository');
const clienteRepository = require('../repository/clienteRepository');
const ubicacionRepository = require('../repository/ubicacionRepository');
const productoRepository = require('../repository/productoRepository');
const varianteRepository = require('../repository/varianteRepository');
const auditoriaHelper = require('../utils/auditoriaHelper');
const { siguienteNumero, normalizarSerial, normalizarSeriales, redondear } = require('../utils/numeracion');
const { validarYCalcularPago } = require('../utils/moneda');
const { resolverUbicacionOrigen } = require('../middleware/ubicacion');
const { esPaginado, parsearPaginacion } = require('../utils/paginacion');
const { AppError } = require('../middleware/errores');

const MONEDAS_BASE = ['USD', 'VES', 'COP'];
const MONEDAS_PACTADAS = ['USD', 'VES', 'COP', 'USDT'];

async function listar(filtros = {}, actor = null) {
  const filtrosAplicados = { ...filtros };
  if (actor?.fk_ubicacion && !filtrosAplicados.ubicacion) {
    filtrosAplicados.ubicacion = actor.fk_ubicacion;
  }
  if (esPaginado(filtrosAplicados)) {
    Object.assign(filtrosAplicados, parsearPaginacion(filtrosAplicados, { page: 1, limit: 25, maxLimit: 200 }));
  }
  return ventaRepository.listar(filtrosAplicados);
}

async function obtenerDetalle(idVenta) {
  const venta = await ventaRepository.obtenerPorId(idVenta);
  if (!venta) throw new AppError('Venta no encontrada.', 404);
  const [detalles, pagos] = await Promise.all([
    ventaRepository.obtenerDetalles(idVenta),
    ventaRepository.obtenerPagos(idVenta)
  ]);
  return { ...venta, detalles, pagos };
}

async function crear(datos, actor, ip) {
  // Ubicación de origen: fija para usuarios de sucursal, libre para admin
  const fk_ubicacion_origen = resolverUbicacionOrigen(
    actor,
    datos.fk_ubicacion_origen || datos.ubicacion
  );

  const tipo_pago = String(datos.tipo_pago || 'contado').trim().toLowerCase();
  if (!['contado', 'credito'].includes(tipo_pago)) {
    throw new AppError("El tipo de pago debe ser 'contado' o 'credito'.", 400);
  }

  const moneda_base = String(
    datos.moneda_base || settingsStore.leerConfiguracion().moneda_base || 'USD'
  )
    .trim()
    .toUpperCase();
  if (!MONEDAS_BASE.includes(moneda_base)) {
    throw new AppError(`Moneda base inválida. Use: ${MONEDAS_BASE.join(', ')}.`, 400);
  }

  const fk_cliente =
    datos.fk_cliente !== undefined && datos.fk_cliente !== null && datos.fk_cliente !== ''
      ? parseInt(datos.fk_cliente, 10)
      : null;

  if (tipo_pago === 'credito' && !fk_cliente) {
    throw new AppError('El cliente es obligatorio para ventas a crédito.', 400);
  }

  if (fk_cliente !== null) {
    if (!Number.isInteger(fk_cliente)) {
      throw new AppError('Cliente inválido.', 400);
    }
    const cliente = await clienteRepository.obtenerPorId(fk_cliente);
    if (!cliente || cliente.estado_cli !== 'A') {
      throw new AppError('El cliente seleccionado no existe o está inactivo.', 400);
    }
  }

  const ubicacion = await ubicacionRepository.obtenerPorId(fk_ubicacion_origen);
  if (!ubicacion) {
    throw new AppError(`La ubicación de origen "${fk_ubicacion_origen}" no existe.`, 400);
  }

  const detallesEntrada = Array.isArray(datos.detalles) ? datos.detalles : [];
  if (!detallesEntrada.length) {
    throw new AppError('La venta debe incluir al menos un producto/variante.', 400);
  }

  // Preparar líneas: para motos 1 línea por serial con cantidad = 1; para accesorios cantidad libre
  const lineasPreparadas = [];
  const serialesUsados = new Set();

  for (const item of detallesEntrada) {
    const fk_variante = parseInt(item.fk_variante, 10);
    if (!Number.isInteger(fk_variante)) {
      throw new AppError('Todas las líneas deben indicar una variante válida.', 400);
    }

    const variante = await varianteRepository.obtenerPorId(fk_variante);
    if (!variante || variante.estado_variante !== 'A' || variante.estado_prod !== 'A') {
      throw new AppError(`La variante #${fk_variante} no existe o está inactiva.`, 400);
    }

    const precio_unitario_base = redondear(
      item.precio_unitario_base !== undefined && item.precio_unitario_base !== ''
        ? item.precio_unitario_base
        : variante.precio_venta_base,
      2
    );
    if (!Number.isFinite(precio_unitario_base) || precio_unitario_base < 0) {
      throw new AppError('El precio unitario es inválido.', 400);
    }

    if (variante.requiere_serial) {
      // Soportar tanto { serial: 'ABC' } como { seriales: ['ABC', 'DEF'] } expandiendo a 1 línea por moto
      const listaSeriales = Array.isArray(item.seriales)
        ? normalizarSeriales(item.seriales)
        : item.serial
          ? [normalizarSerial(item.serial)]
          : [];

      if (!listaSeriales.length) {
        throw new AppError('Debes indicar un serial por cada moto.', 400);
      }

      for (const serial of listaSeriales) {
        if (serialesUsados.has(serial)) {
          throw new AppError(`El serial ${serial} está repetido dentro de la misma venta.`, 400);
        }
        serialesUsados.add(serial);
        lineasPreparadas.push({
          fk_variante,
          cantidad: 1,
          precio_unitario_base,
          subtotal_base: precio_unitario_base,
          serial
        });
      }
    } else {
      const cantidad = parseInt(item.cantidad, 10);
      if (!Number.isInteger(cantidad) || cantidad <= 0) {
        throw new AppError('La cantidad de accesorios/repuestos debe ser mayor a 0.', 400);
      }
      lineasPreparadas.push({
        fk_variante,
        cantidad,
        precio_unitario_base,
        subtotal_base: redondear(cantidad * precio_unitario_base, 2),
        serial: null
      });
    }
  }

  const subtotal = redondear(
    lineasPreparadas.reduce((acc, l) => acc + l.subtotal_base, 0),
    2
  );
  const descuento = redondear(datos.descuento ?? 0, 2);
  const impuesto = redondear(datos.impuesto ?? 0, 2);

  if (descuento < 0 || impuesto < 0) {
    throw new AppError('El descuento y el impuesto no pueden ser negativos.', 400);
  }

  const total_base = redondear(subtotal + impuesto - descuento, 2);
  if (total_base <= 0) {
    throw new AppError('El total de la venta debe ser mayor a 0.', 400);
  }

  // Validar pago inicial si es contado (obligatorio) o abono inicial en crédito (opcional)
  let pagoInicial = null;
  if (tipo_pago === 'contado') {
    const pagoEntrada = datos.pago || {
      moneda: moneda_base,
      metodo_pago: 'efectivo',
      monto_recibido: total_base,
      tasa_cambio: 1,
      notas: 'Pago de contado'
    };
    pagoInicial = validarYCalcularPago(pagoEntrada, moneda_base);
    if (Math.abs(pagoInicial.monto_base - total_base) <= 0.01) {
      pagoInicial.monto_base = total_base;
    }
    if (pagoInicial.monto_base > total_base) {
      throw new AppError('El pago inicial no puede superar el total de la venta.', 400);
    }
  } else if (datos.pago && Number(datos.pago.monto_recibido) > 0) {
    pagoInicial = validarYCalcularPago(datos.pago, moneda_base);
    if (pagoInicial.monto_base > total_base) {
      throw new AppError('El abono inicial no puede superar el total de la venta.', 400);
    }
  }

  const moneda_pactada = String(datos.moneda_pactada || pagoInicial?.moneda || moneda_base)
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
    const numero_venta = await siguienteNumero(client, {
      tabla: 'ventas',
      columna: 'numero_venta',
      prefijo: 'V'
    });
    const numero_factura = await siguienteNumero(client, {
      tabla: 'facturas',
      columna: 'numero_factura',
      prefijo: 'F'
    });

    const id_venta = await ventaRepository.agregarVenta(
      {
        numero_venta,
        fk_cliente,
        fk_usuario: actor.id_usuario,
        fk_ubicacion_origen,
        moneda_base,
        subtotal,
        impuesto,
        descuento,
        total_base,
        tipo_pago,
        estado_venta: 'completada'
      },
      client
    );

    await ventaRepository.actualizarMonedaPactada(
      id_venta,
      { moneda_pactada, tasa_pactada },
      client
    );

    // Insertar detalles -> trigger trg_detalle_venta_kardex genera salida, descuenta stock y marca vendida
    for (const linea of lineasPreparadas) {
      await ventaRepository.agregarDetalle(
        {
          fk_venta: id_venta,
          fk_variante: linea.fk_variante,
          cantidad: linea.cantidad,
          precio_unitario_base: linea.precio_unitario_base,
          subtotal_base: linea.subtotal_base,
          serial: linea.serial
        },
        client
      );
    }

    if (pagoInicial) {
      await ventaRepository.agregarPago(
        {
          fk_venta: id_venta,
          fk_usuario: actor.id_usuario,
          ...pagoInicial
        },
        client
      );
    }

    const pagadoTotal = pagoInicial && pagoInicial.monto_base >= total_base;
    const estado_fact = tipo_pago === 'contado' || pagadoTotal ? 'pagada' : 'pendiente';

    await ventaRepository.agregarFactura(
      {
        numero_factura,
        fk_venta: id_venta,
        total_base,
        estado_fact
      },
      client
    );

    const venta = await ventaRepository.obtenerPorId(id_venta, client);
    const detalles = await ventaRepository.obtenerDetalles(id_venta, client);
    const pagos = await ventaRepository.obtenerPagos(id_venta, client);
    const resultado = { ...venta, detalles, pagos };

    await auditoriaHelper.registrar({
      tabla: 'ventas',
      operacion: 'INSERT',
      idRegistro: id_venta,
      datosAnteriores: null,
      datosNuevos: resultado,
      idUsuario: actor.id_usuario,
      ip,
      client
    });

    return resultado;
  });
}

async function anular(idVenta, actor, ip) {
  const anterior = await ventaRepository.obtenerPorId(idVenta);
  if (!anterior) throw new AppError('Venta no encontrada.', 404);
  if (anterior.estado_venta === 'anulada') {
    throw new AppError('La venta ya se encuentra anulada.', 409);
  }

  const timestamps = [anterior.fecha, ...(anterior.pagos || []).map((p) => p.fecha_pago)].filter(Boolean);
  for (const ts of timestamps) {
    const cierreBloq = await cierreRepository.buscarCierreBloqueantePorTimestamp({
      timestamp: ts,
      ubicaciones: [anterior.fk_ubicacion_origen]
    });
    if (cierreBloq) {
      throw new AppError(
        `No se puede anular la venta ${anterior.numero_venta}: la caja de ${cierreBloq.ubicacion_nombre} para el ${cierreBloq.fecha_str} ya fue cerrada (${cierreBloq.numero_cierre}).`,
        409
      );
    }
  }

  return db.withTransaction(async (client) => {
    // Anulación comercial/financiera: NO revierte stock ni unidades (kardex inmutable)
    await ventaRepository.modificarVenta(
      {
        id_venta: anterior.id_venta,
        numero_venta: anterior.numero_venta,
        fk_cliente: anterior.fk_cliente,
        fk_usuario: anterior.fk_usuario,
        fk_ubicacion_origen: anterior.fk_ubicacion_origen,
        moneda_base: anterior.moneda_base,
        subtotal: Number(anterior.subtotal),
        impuesto: Number(anterior.impuesto),
        descuento: Number(anterior.descuento),
        total_base: Number(anterior.total_base),
        tipo_pago: anterior.tipo_pago,
        estado_venta: 'anulada'
      },
      client
    );

    if (anterior.id_factura) {
      await ventaRepository.modificarFactura(
        {
          id_factura: anterior.id_factura,
          numero_factura: anterior.numero_factura,
          fk_venta: anterior.id_venta,
          total_base: Number(anterior.total_base),
          estado_fact: 'anulada'
        },
        client
      );
    }

    const actualizada = await ventaRepository.obtenerPorId(idVenta, client);

    await auditoriaHelper.registrar({
      tabla: 'ventas',
      operacion: 'UPDATE',
      idRegistro: idVenta,
      datosAnteriores: anterior,
      datosNuevos: actualizada,
      idUsuario: actor.id_usuario,
      ip,
      client
    });

    return actualizada;
  });
}

async function asegurarVarianteServicioGenerico(client) {
  // 1. Buscar un producto activo marcado como servicio (priorizando SERV-REP)
  const { rows: existentes } = await client.query(
    `SELECT p.codigo, v.id_variante
     FROM productos p
     LEFT JOIN producto_variantes v ON v.fk_producto = p.codigo AND v.estado_variante = 'A'
     WHERE COALESCE(p.es_servicio, FALSE) = TRUE AND p.estado_prod = 'A'
     ORDER BY (p.codigo = 'SERV-REP') DESC, p.codigo ASC
     LIMIT 1`
  );

  if (existentes.length) {
    if (existentes[0].id_variante) {
      return Number(existentes[0].id_variante);
    }
    const idVar = await varianteRepository.agregar(
      {
        fk_producto: existentes[0].codigo,
        cilindrada: null,
        color: null,
        anio_modelo: null,
        codigo_barras: null,
        stock_minimo: 0,
        estado_variante: 'A'
      },
      client
    );
    return Number(idVar);
  }

  // 2. Si no existe ningún producto servicio, crear automáticamente SERV-REP
  const { rows: cats } = await client.query(
    `SELECT id_categoria FROM categoria_productos
     WHERE estado_cat = 'A'
     ORDER BY (nombre ILIKE '%repuesto%' OR nombre ILIKE '%servicio%' OR nombre ILIKE '%accesorio%') DESC, id_categoria ASC
     LIMIT 1`
  );
  const { rows: provs } = await client.query(
    `SELECT id_proveedor FROM proveedores WHERE estado_prov = 'A' ORDER BY id_proveedor ASC LIMIT 1`
  );
  if (!cats.length || !provs.length) {
    throw new AppError(
      'Crea al menos una categoría y un proveedor activos para registrar ventas de servicios.',
      400
    );
  }

  const codigo = 'SERV-REP';
  const { rows: yaCodigo } = await client.query('SELECT codigo FROM productos WHERE codigo = $1', [codigo]);
  if (yaCodigo.length) {
    await client.query(
      "UPDATE productos SET es_servicio = TRUE, requiere_serial = FALSE, estado_prod = 'A' WHERE codigo = $1",
      [codigo]
    );
  } else {
    await productoRepository.agregar(
      {
        codigo,
        nombre: 'Venta de Repuestos / Servicio',
        descripcion: 'Ítem genérico sin control de inventario para ventas de repuestos y servicios',
        fk_categoria: cats[0].id_categoria,
        fk_proveedor: provs[0].id_proveedor,
        requiere_serial: false,
        precio_compra_base: 0,
        precio_venta_base: 0,
        estado_prod: 'A'
      },
      client
    );
    await productoRepository.actualizarEsServicio(codigo, true, client);
  }

  const { rows: vars } = await client.query(
    "SELECT id_variante FROM producto_variantes WHERE fk_producto = $1 AND estado_variante = 'A' LIMIT 1",
    [codigo]
  );
  if (vars.length) return Number(vars[0].id_variante);

  const idVar = await varianteRepository.agregar(
    {
      fk_producto: codigo,
      cilindrada: null,
      color: null,
      anio_modelo: null,
      codigo_barras: null,
      stock_minimo: 0,
      estado_variante: 'A'
    },
    client
  );
  return Number(idVar);
}

async function crearRapida(datos, actor, ip) {
  const fk_ubicacion_origen = resolverUbicacionOrigen(
    actor,
    datos.fk_ubicacion_origen || datos.ubicacion
  );

  const ubicacion = await ubicacionRepository.obtenerPorId(fk_ubicacion_origen);
  if (!ubicacion) {
    throw new AppError(`La ubicación "${fk_ubicacion_origen}" no existe.`, 400);
  }

  const moneda_base = String(settingsStore.leerConfiguracion().moneda_base || 'USD')
    .trim()
    .toUpperCase();

  const concepto = String(datos.concepto || '').trim() || 'Venta de repuestos / servicio';

  const pagoInicial = validarYCalcularPago(
    {
      moneda: datos.moneda || moneda_base,
      metodo_pago: datos.metodo_pago || 'efectivo',
      monto_recibido: datos.monto_recibido,
      tasa_cambio: datos.tasa_cambio,
      referencia: datos.referencia || null,
      notas: concepto
    },
    moneda_base
  );

  const total_base = redondear(pagoInicial.monto_base, 2);
  if (total_base <= 0) {
    throw new AppError('El monto de la venta debe ser mayor a 0.', 400);
  }

  return db.withTransaction(async (client) => {
    const fk_variante = await asegurarVarianteServicioGenerico(client);
    const numero_venta = await siguienteNumero(client, {
      tabla: 'ventas',
      columna: 'numero_venta',
      prefijo: 'V'
    });
    const numero_factura = await siguienteNumero(client, {
      tabla: 'facturas',
      columna: 'numero_factura',
      prefijo: 'F'
    });

    const id_venta = await ventaRepository.agregarVenta(
      {
        numero_venta,
        fk_cliente: null,
        fk_usuario: actor.id_usuario,
        fk_ubicacion_origen,
        moneda_base,
        subtotal: total_base,
        impuesto: 0,
        descuento: 0,
        total_base,
        tipo_pago: 'contado',
        estado_venta: 'completada'
      },
      client
    );

    await ventaRepository.actualizarMonedaPactada(
      id_venta,
      {
        moneda_pactada: pagoInicial.moneda || 'USD',
        tasa_pactada: pagoInicial.moneda === 'USD' ? 1 : pagoInicial.tasa_cambio
      },
      client
    );

    await ventaRepository.agregarDetalle(
      {
        fk_venta: id_venta,
        fk_variante,
        cantidad: 1,
        precio_unitario_base: total_base,
        subtotal_base: total_base,
        serial: null
      },
      client
    );

    await ventaRepository.agregarPago(
      {
        fk_venta: id_venta,
        fk_usuario: actor.id_usuario,
        ...pagoInicial
      },
      client
    );

    await ventaRepository.agregarFactura(
      {
        numero_factura,
        fk_venta: id_venta,
        total_base,
        estado_fact: 'pagada'
      },
      client
    );

    const venta = await ventaRepository.obtenerPorId(id_venta, client);
    const detalles = await ventaRepository.obtenerDetalles(id_venta, client);
    const pagos = await ventaRepository.obtenerPagos(id_venta, client);
    const resultado = { ...venta, detalles, pagos };

    await auditoriaHelper.registrar({
      tabla: 'ventas',
      operacion: 'INSERT',
      idRegistro: id_venta,
      datosAnteriores: null,
      datosNuevos: resultado,
      idUsuario: actor.id_usuario,
      ip,
      client
    });

    return resultado;
  });
}

module.exports = {
  listar,
  obtenerDetalle,
  crear,
  crearRapida,
  anular
};
