const db = require('../database/db');
const cajaRepository = require('../repository/cajaRepository');
const cierreRepository = require('../repository/cierreRepository');
const ubicacionRepository = require('../repository/ubicacionRepository');
const auditoriaHelper = require('../utils/auditoriaHelper');
const { validarYCalcularPago } = require('../utils/moneda');
const { siguienteNumero } = require('../utils/numeracion');
const { parsearPaginacion } = require('../utils/paginacion');
const { AppError } = require('../middleware/errores');

const TIPOS_VALIDOS = ['ingreso_servicio', 'egreso_gasto', 'traslado_caja', 'fondo_inicial'];
const CATEGORIAS_GASTO = [
  'Pago a proveedor',
  'Gasto operativo',
  'Flete / transporte',
  'Personal / comisiones',
  'Retiro propietario',
  'Otro'
];

function puedeVerTodasSucursales(actor) {
  if (!actor) return false;
  const permisos = actor.permisos || [];
  return !actor.fk_ubicacion || permisos.includes('reportes.sucursales');
}

function resolverUbicacionConsulta(ubicacionSolicitada, actor) {
  if (puedeVerTodasSucursales(actor)) {
    const solic = String(ubicacionSolicitada || '').trim();
    return solic && solic !== 'todas' ? solic : null;
  }
  return actor?.fk_ubicacion || null;
}

async function obtenerSaldos(query = {}, actor = null) {
  const ubicacion = resolverUbicacionConsulta(query.ubicacion, actor);
  const data = await cajaRepository.obtenerSaldos({ ubicacion });
  return {
    puede_ver_todas: puedeVerTodasSucursales(actor),
    ubicacion_filtrada: ubicacion,
    categorias_gasto: CATEGORIAS_GASTO,
    ...data
  };
}

async function listarMovimientos(query = {}, actor = null) {
  const ubicacion = resolverUbicacionConsulta(query.ubicacion, actor);
  const { page, limit, offset } = parsearPaginacion(query, { page: 1, limit: 25, maxLimit: 200 });
  return cajaRepository.listarMovimientos({
    ubicacion,
    tipo: query.tipo || null,
    moneda: query.moneda || null,
    estado: query.estado || null,
    desde: query.desde || null,
    hasta: query.hasta || null,
    busqueda: query.busqueda || null,
    page,
    limit,
    offset
  });
}

async function obtenerUltimasTasas() {
  return cajaRepository.obtenerUltimasTasas();
}

async function obtenerOrigenSaldo(ubicacionSolicitada, actor = null) {
  const ubicacion = resolverUbicacionConsulta(ubicacionSolicitada, actor);
  if (!ubicacion) {
    throw new AppError('Debes indicar una sucursal para consultar el origen del saldo.', 400);
  }
  return cajaRepository.obtenerOrigenSaldo(ubicacion);
}

async function registrarMovimiento(datos = {}, actor, ip) {
  const tipo = String(datos.tipo || '').trim();
  if (!TIPOS_VALIDOS.includes(tipo)) {
    throw new AppError('Tipo de movimiento de caja inválido.', 400);
  }

  const concepto = String(datos.concepto || '').trim();
  if (!concepto || concepto.length < 3) {
    throw new AppError('Describe el concepto del movimiento (mínimo 3 caracteres).', 400);
  }

  const responsable = datos.responsable ? String(datos.responsable).trim().slice(0, 120) : null;
  const categoriaGasto =
    tipo === 'egreso_gasto' ? String(datos.categoria_gasto || 'Gasto operativo').trim().slice(0, 50) : null;

  // Validar moneda, método, monto y conversión a USD
  const pago = validarYCalcularPago(
    {
      moneda: datos.moneda || 'USD',
      metodo_pago: datos.metodo_pago || 'efectivo',
      monto_recibido: datos.monto,
      tasa_cambio: datos.tasa_cambio,
      referencia: datos.referencia || null
    },
    'USD'
  );

  // Resolver origen / destino según tipo y sucursal asignada al usuario
  let fk_ubicacion_origen = null;
  let fk_ubicacion_destino = null;

  if (tipo === 'ingreso_servicio' || tipo === 'fondo_inicial') {
    fk_ubicacion_destino = String(datos.fk_ubicacion_destino || actor?.fk_ubicacion || '').trim();
    if (!fk_ubicacion_destino) {
      throw new AppError('Debes seleccionar la sucursal donde ingresa el dinero.', 400);
    }
    if (actor?.fk_ubicacion && fk_ubicacion_destino !== actor.fk_ubicacion) {
      throw new AppError(`Solo puedes registrar ingresos en tu sucursal asignada (${actor.fk_ubicacion}).`, 403);
    }
  } else if (tipo === 'egreso_gasto') {
    fk_ubicacion_origen = String(datos.fk_ubicacion_origen || actor?.fk_ubicacion || '').trim();
    if (!fk_ubicacion_origen) {
      throw new AppError('Debes seleccionar la sucursal de donde sale el gasto.', 400);
    }
    if (actor?.fk_ubicacion && fk_ubicacion_origen !== actor.fk_ubicacion) {
      throw new AppError(`Solo puedes registrar egresos desde tu sucursal asignada (${actor.fk_ubicacion}).`, 403);
    }
  } else if (tipo === 'traslado_caja') {
    fk_ubicacion_origen = String(datos.fk_ubicacion_origen || actor?.fk_ubicacion || '').trim();
    fk_ubicacion_destino = String(datos.fk_ubicacion_destino || '').trim();
    if (!fk_ubicacion_origen || !fk_ubicacion_destino) {
      throw new AppError('Debes seleccionar la sucursal de origen y la sucursal de destino.', 400);
    }
    if (fk_ubicacion_origen === fk_ubicacion_destino) {
      throw new AppError('La sucursal de origen y destino deben ser distintas.', 400);
    }
    if (actor?.fk_ubicacion && fk_ubicacion_origen !== actor.fk_ubicacion && !puedeVerTodasSucursales(actor)) {
      throw new AppError(`Solo puedes retirar dinero de tu sucursal asignada (${actor.fk_ubicacion}).`, 403);
    }
    if (!responsable) {
      throw new AppError('Indica quién retira o recibe el dinero (Responsable).', 400);
    }
  }

  // Validar existencia de ubicaciones
  if (fk_ubicacion_origen) {
    const uOri = await ubicacionRepository.obtenerPorId(fk_ubicacion_origen);
    if (!uOri) throw new AppError('La ubicación de origen no existe.', 400);
  }
  if (fk_ubicacion_destino) {
    const uDes = await ubicacionRepository.obtenerPorId(fk_ubicacion_destino);
    if (!uDes) throw new AppError('La ubicación de destino no existe.', 400);
  }

  return db.withTransaction(async (client) => {
    // Validar saldo disponible en origen antes de egresar o trasladar
    if (fk_ubicacion_origen && !datos.permitir_negativo) {
      const disp = await cajaRepository.obtenerSaldoExacto(
        {
          ubicacion: fk_ubicacion_origen,
          moneda: pago.moneda,
          metodo_pago: pago.metodo_pago
        },
        client
      );
      if (pago.monto_recibido > disp.saldo_original + 0.009) {
        throw new AppError(
          `Saldo insuficiente en ${fk_ubicacion_origen} para ${pago.moneda} (${pago.metodo_pago}). Disponible: ${pago.moneda} ${disp.saldo_original.toFixed(2)}.`,
          400
        );
      }
    }

    const numero_movimiento = await siguienteNumero(client, {
      tabla: 'movimientos_caja',
      columna: 'numero_movimiento',
      prefijo: 'CAJ'
    });

    const idMov = await cajaRepository.insertar(
      {
        numero_movimiento,
        tipo,
        categoria_gasto: categoriaGasto,
        fk_ubicacion_origen,
        fk_ubicacion_destino,
        moneda: pago.moneda,
        metodo_pago: pago.metodo_pago,
        monto: pago.monto_recibido,
        tasa_cambio: pago.tasa_cambio,
        monto_base: pago.monto_base,
        concepto,
        responsable,
        referencia: pago.referencia,
        fk_usuario: actor.id_usuario
      },
      client
    );

    const creado = await cajaRepository.obtenerPorId(idMov, client);

    await auditoriaHelper.registrar({
      tabla: 'movimientos_caja',
      operacion: 'INSERT',
      idRegistro: idMov,
      datosAnteriores: null,
      datosNuevos: creado,
      idUsuario: actor.id_usuario,
      ip,
      client
    });

    return creado;
  });
}

async function anularMovimiento(idMovCaja, actor, ip) {
  const id = parseInt(idMovCaja, 10);
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError('ID de movimiento de caja inválido.', 400);
  }

  const anterior = await cajaRepository.obtenerPorId(id);
  if (!anterior) throw new AppError('Movimiento de caja no encontrado.', 404);
  if (anterior.estado === 'anulado') {
    throw new AppError('Este movimiento ya fue anulado.', 400);
  }

  const cierreBloq = await cierreRepository.buscarCierreBloqueantePorTimestamp({
    timestamp: anterior.fecha,
    ubicaciones: [anterior.fk_ubicacion_origen, anterior.fk_ubicacion_destino]
  });
  if (cierreBloq) {
    throw new AppError(
      `No se puede anular ${anterior.numero_movimiento}: la caja de ${cierreBloq.ubicacion_nombre} para el ${cierreBloq.fecha_str} ya fue cerrada (${cierreBloq.numero_cierre}). Registra un movimiento de ajuste en la fecha actual.`,
      409
    );
  }

  return db.withTransaction(async (client) => {
    await cajaRepository.marcarAnulado(id, client);
    const actualizado = await cajaRepository.obtenerPorId(id, client);

    await auditoriaHelper.registrar({
      tabla: 'movimientos_caja',
      operacion: 'UPDATE',
      idRegistro: id,
      datosAnteriores: anterior,
      datosNuevos: actualizado,
      idUsuario: actor.id_usuario,
      ip,
      client
    });

    return actualizado;
  });
}

function fechaHoyCaracas() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Caracas' }).format(new Date());
}

function normalizarFechaISO(fechaParam) {
  const txt = String(fechaParam || '').trim();
  if (!txt) return fechaHoyCaracas();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(txt)) {
    throw new AppError('Formato de fecha inválido. Usa YYYY-MM-DD.', 400);
  }
  return txt;
}

function redondear2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

async function obtenerCierreDia(query = {}, actor = null) {
  const fecha = normalizarFechaISO(query.fecha);
  const ubicacion = resolverUbicacionConsulta(query.ubicacion, actor);

  const [resumen, saldosCorte] = await Promise.all([
    cierreRepository.obtenerResumenDia({ fecha, ubicacion }),
    cierreRepository.obtenerSaldosAlCorte({ fecha, ubicacion })
  ]);

  let ubicacionNombre = 'Todas las sedes';
  if (ubicacion) {
    const ub = await ubicacionRepository.obtenerPorId(ubicacion);
    ubicacionNombre = ub?.nombre || ubicacion;
  }

  return {
    ...resumen,
    ubicacion_nombre: ubicacionNombre,
    esperado_por_moneda: saldosCorte.esperado_efectivo_por_moneda,
    esperado_efectivo_por_moneda: saldosCorte.esperado_efectivo_por_moneda,
    saldo_total_al_corte: saldosCorte.saldo_total_al_corte,
    saldo_electronicos_al_corte: saldosCorte.saldo_electronicos_al_corte
  };
}

async function registrarCierreDia(datos = {}, actor, ip) {
  const fecha = normalizarFechaISO(datos.fecha);
  const ubicacion = resolverUbicacionConsulta(datos.ubicacion, actor);

  if (!ubicacion) {
    throw new AppError(
      'Selecciona una sucursal específica para registrar el arqueo físico y guardar el cierre.',
      400
    );
  }

  const cierreExistente = await cierreRepository.buscarCierreBloqueante({
    fecha,
    ubicaciones: [ubicacion]
  });
  if (cierreExistente) {
    throw new AppError(
      `Ya existe un cierre registrado (${cierreExistente.numero_cierre}) para ${cierreExistente.ubicacion_nombre} en la fecha ${fecha}. El cierre diario (Corte Z) es único e inmutable.`,
      409
    );
  }

  const resumen = await obtenerCierreDia({ fecha, ubicacion }, actor);
  const esperado = resumen.esperado_por_moneda;
  const contadoInput = datos.contado_por_moneda || {};

  const contado = {};
  const diferencia = {};
  let hayDiferencia = false;

  for (const mon of cierreRepository.MONEDAS) {
    const esperadoVal = Number(esperado[mon] || 0);
    const raw = contadoInput[mon];
    const vacio = raw === undefined || raw === null || raw === '';

    if (vacio) {
      if (esperadoVal > 0) {
        throw new AppError(
          `Debes ingresar el efectivo contado en ${mon} (escribe 0 si la gaveta quedó vacía).`,
          400
        );
      }
      contado[mon] = 0;
    } else {
      const val = Number(raw);
      if (!Number.isFinite(val) || val < 0) {
        throw new AppError(`El monto contado en ${mon} debe ser un número mayor o igual a 0.`, 400);
      }
      contado[mon] = redondear2(val);
    }

    diferencia[mon] = redondear2(contado[mon] - esperadoVal);
    if (Math.abs(diferencia[mon]) > 0.01) {
      hayDiferencia = true;
    }
  }

  const observaciones = datos.observaciones
    ? String(datos.observaciones).trim().slice(0, 300)
    : null;

  if (hayDiferencia && (!observaciones || observaciones.length < 5)) {
    throw new AppError(
      'Hay una diferencia (faltante o sobrante) en el arqueo. Debes explicar el motivo en Observaciones (mínimo 5 caracteres).',
      400
    );
  }

  const estado = hayDiferencia ? 'con_diferencia' : 'cuadrada';

  return db.withTransaction(async (client) => {
    const numero_cierre = await siguienteNumero(client, {
      tabla: 'cierres_caja',
      columna: 'numero_cierre',
      prefijo: 'CC'
    });

    const idCierre = await cierreRepository.crearCierre(
      {
        numero_cierre,
        fecha_cierre: fecha,
        fk_ubicacion: ubicacion,
        fk_usuario: actor.id_usuario,
        facturas_total: resumen.facturacion.facturas_total,
        facturas_contado: resumen.facturacion.facturas_contado,
        facturas_credito: resumen.facturacion.facturas_credito,
        facturas_anuladas: resumen.facturacion.facturas_anuladas,
        total_facturado_base: resumen.facturacion.total_facturado_base,
        ingresos_por_moneda: resumen.ingresos_por_moneda,
        egresos_por_moneda: resumen.egresos_por_moneda,
        esperado_por_moneda: esperado,
        contado_por_moneda: contado,
        diferencia_por_moneda: diferencia,
        resumen_detalle: {
          facturacion: resumen.facturacion,
          retiros_por_moneda: resumen.retiros_por_moneda,
          neto_dia_por_moneda: resumen.neto_dia_por_moneda,
          ingresos_detalle: resumen.ingresos_detalle,
          efectivo_dia_detalle: resumen.efectivo_dia_detalle,
          electronicos_dia_detalle: resumen.electronicos_dia_detalle,
          saldo_total_al_corte: resumen.saldo_total_al_corte,
          gastos_lista: resumen.gastos_lista,
          facturas_credito: resumen.facturas_credito
        },
        observaciones,
        estado
      },
      client
    );

    const creado = await cierreRepository.obtenerCierrePorId(idCierre, client);

    await auditoriaHelper.registrar({
      tabla: 'cierres_caja',
      operacion: 'INSERT',
      idRegistro: idCierre,
      datosAnteriores: null,
      datosNuevos: creado,
      idUsuario: actor.id_usuario,
      ip,
      client
    });

    return creado;
  });
}

async function listarCierres(query = {}, actor = null) {
  const ubicacion = resolverUbicacionConsulta(query.ubicacion, actor);
  const { page, limit, offset } = parsearPaginacion(query, { page: 1, limit: 25, maxLimit: 200 });
  return cierreRepository.listarCierres({
    ubicacion,
    desde: query.desde || null,
    hasta: query.hasta || null,
    page,
    limit,
    offset
  });
}

module.exports = {
  CATEGORIAS_GASTO,
  obtenerSaldos,
  obtenerOrigenSaldo,
  listarMovimientos,
  obtenerUltimasTasas,
  registrarMovimiento,
  anularMovimiento,
  obtenerCierreDia,
  registrarCierreDia,
  listarCierres
};
