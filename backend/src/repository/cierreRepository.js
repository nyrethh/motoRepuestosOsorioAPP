const db = require('../database/db');
const { extraerPaginacion } = require('../utils/paginacion');

const MONEDAS = ['USD', 'COP', 'VES', 'USDT'];
const TZ = 'America/Caracas';

function mapaMonedasCero() {
  return { USD: 0, COP: 0, VES: 0, USDT: 0 };
}

function redondear2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

async function obtenerResumenDia({ fecha, ubicacion = null }) {
  const paramsV = [fecha];
  const filtroUbiV = ubicacion ? (paramsV.push(ubicacion), `AND v.fk_ubicacion_origen = $2`) : '';

  // Resumen de facturas/ventas emitidas en la fecha indicada (zona horaria Venezuela)
  const { rows: factRows } = await db.query(
    `SELECT
       COUNT(*) FILTER (WHERE v.estado_venta = 'completada')::int AS facturas_total,
       COUNT(*) FILTER (WHERE v.estado_venta = 'completada' AND v.tipo_pago = 'contado')::int AS facturas_contado,
       COUNT(*) FILTER (WHERE v.estado_venta = 'completada' AND v.tipo_pago = 'credito')::int AS facturas_credito,
       COUNT(*) FILTER (WHERE v.estado_venta = 'anulada')::int AS facturas_anuladas,
       COALESCE(SUM(v.total_base) FILTER (WHERE v.estado_venta = 'completada'), 0)::numeric(14,2) AS total_facturado_base,
       COALESCE(SUM(v.total_base) FILTER (WHERE v.estado_venta = 'completada' AND v.tipo_pago = 'contado'), 0)::numeric(14,2) AS total_contado_base,
       COALESCE(SUM(v.total_base) FILTER (WHERE v.estado_venta = 'completada' AND v.tipo_pago = 'credito'), 0)::numeric(14,2) AS total_credito_base
     FROM ventas v
     WHERE (v.fecha AT TIME ZONE '${TZ}')::date = $1::date
       ${filtroUbiV}`,
    paramsV
  );

  // Ingresos reales cobrados ese día en pagos_ventas (contado + abonos CxC cobrados hoy)
  const paramsP = [fecha];
  const filtroUbiP = ubicacion ? (paramsP.push(ubicacion), `AND v.fk_ubicacion_origen = $2`) : '';
  const { rows: pagosRows } = await db.query(
    `SELECT
       pv.moneda::text AS moneda,
       pv.metodo_pago::text AS metodo_pago,
       COUNT(*)::int AS cantidad,
       COALESCE(SUM(pv.monto_recibido), 0)::numeric(14,2) AS total_moneda,
       COALESCE(SUM(pv.monto_base), 0)::numeric(14,2) AS total_base
     FROM pagos_ventas pv
     JOIN ventas v ON v.id_venta = pv.fk_venta
     WHERE v.estado_venta = 'completada'
       AND (pv.fecha_pago AT TIME ZONE '${TZ}')::date = $1::date
       ${filtroUbiP}
     GROUP BY pv.moneda, pv.metodo_pago
     ORDER BY pv.moneda, pv.metodo_pago`,
    paramsP
  );

  // Movimientos de caja del día (gastos, retiros/traslados, fondos)
  const paramsM = [fecha];
  const filtroUbiM = ubicacion
    ? (paramsM.push(ubicacion), `AND (mc.fk_ubicacion_origen = $2 OR mc.fk_ubicacion_destino = $2)`)
    : '';
  const { rows: movRows } = await db.query(
    `SELECT
       mc.id_mov_caja,
       mc.numero_movimiento,
       mc.tipo,
       mc.categoria_gasto,
       mc.fk_ubicacion_origen,
       mc.fk_ubicacion_destino,
       uo.nombre AS origen_nombre,
       ud.nombre AS destino_nombre,
       mc.moneda,
       mc.metodo_pago,
       mc.monto::numeric(14,2) AS monto,
       mc.monto_base::numeric(12,2) AS monto_base,
       mc.concepto,
       mc.responsable
     FROM movimientos_caja mc
     LEFT JOIN ubicaciones uo ON uo.id_ubicacion = mc.fk_ubicacion_origen
     LEFT JOIN ubicaciones ud ON ud.id_ubicacion = mc.fk_ubicacion_destino
     WHERE mc.estado = 'activo'
       AND (mc.fecha AT TIME ZONE '${TZ}')::date = $1::date
       ${filtroUbiM}
     ORDER BY mc.fecha DESC, mc.id_mov_caja DESC`,
    paramsM
  );

  // Facturas a crédito emitidas en esa fecha
  const paramsC = [fecha];
  const filtroUbiC = ubicacion ? (paramsC.push(ubicacion), `AND v.fk_ubicacion_origen = $2`) : '';
  const { rows: creditosRows } = await db.query(
    `SELECT
       v.id_venta,
       v.numero_venta,
       f.numero_factura,
       v.fecha,
       v.moneda_base,
       COALESCE(v.moneda_pactada, 'USD') AS moneda_pactada,
       COALESCE(v.tasa_pactada, 1)::numeric(12,4) AS tasa_pactada,
       v.total_base::numeric(12,2) AS total_base,
       v.fk_ubicacion_origen,
       ub.nombre AS ubicacion_nombre,
       COALESCE(c.nombre || ' ' || c.apellidos, 'Cliente general') AS cliente_nombre,
       c.numero_documento AS cliente_documento,
       COALESCE((SELECT SUM(pv.monto_base) FROM pagos_ventas pv WHERE pv.fk_venta = v.id_venta), 0)::numeric(12,2) AS abonado_base,
       GREATEST(0, v.total_base - COALESCE((SELECT SUM(pv.monto_base) FROM pagos_ventas pv WHERE pv.fk_venta = v.id_venta), 0))::numeric(12,2) AS saldo_base
     FROM ventas v
     LEFT JOIN facturas f ON f.fk_venta = v.id_venta
     LEFT JOIN clientes c ON c.id_cliente = v.fk_cliente
     JOIN ubicaciones ub ON ub.id_ubicacion = v.fk_ubicacion_origen
     WHERE v.estado_venta = 'completada'
       AND v.tipo_pago = 'credito'
       AND (v.fecha AT TIME ZONE '${TZ}')::date = $1::date
       ${filtroUbiC}
     ORDER BY v.fecha DESC, v.id_venta DESC`,
    paramsC
  );

  // Armar totales por moneda
  const ingresosPorMoneda = mapaMonedasCero();
  const egresosPorMoneda = mapaMonedasCero();
  const retirosPorMoneda = mapaMonedasCero();
  const ingresosDetalle = [];
  const gastosLista = [];
  const trasladosLista = [];

  for (const r of pagosRows) {
    const mon = r.moneda;
    const monto = Number(r.total_moneda || 0);
    if (MONEDAS.includes(mon)) {
      ingresosPorMoneda[mon] = redondear2(ingresosPorMoneda[mon] + monto);
    }
    ingresosDetalle.push({
      moneda: mon,
      metodo_pago: r.metodo_pago,
      cantidad: Number(r.cantidad || 0),
      total_moneda: redondear2(monto),
      total_base: redondear2(r.total_base)
    });
  }

  for (const m of movRows) {
    const mon = m.moneda;
    const monto = Number(m.monto || 0);
    if (m.tipo === 'egreso_gasto') {
      if (MONEDAS.includes(mon)) {
        egresosPorMoneda[mon] = redondear2(egresosPorMoneda[mon] + monto);
      }
      gastosLista.push(m);
    } else if (m.tipo === 'traslado_caja') {
      if (ubicacion) {
        if (m.fk_ubicacion_origen === ubicacion && MONEDAS.includes(mon)) {
          retirosPorMoneda[mon] = redondear2(retirosPorMoneda[mon] + monto);
        } else if (m.fk_ubicacion_destino === ubicacion && MONEDAS.includes(mon)) {
          ingresosPorMoneda[mon] = redondear2(ingresosPorMoneda[mon] + monto);
        }
      }
      trasladosLista.push(m);
    } else if (m.tipo === 'ingreso_servicio' || m.tipo === 'fondo_inicial') {
      if (MONEDAS.includes(mon)) {
        ingresosPorMoneda[mon] = redondear2(ingresosPorMoneda[mon] + monto);
      }
    }
  }

  const netoDiaPorMoneda = mapaMonedasCero();
  for (const mon of MONEDAS) {
    netoDiaPorMoneda[mon] = redondear2(
      ingresosPorMoneda[mon] - egresosPorMoneda[mon] - retirosPorMoneda[mon]
    );
  }

  // Verificar si ya existen cierres registrados para esta fecha y sede
  const paramsEx = [fecha];
  const filtroEx = ubicacion
    ? (paramsEx.push(ubicacion), `AND cc.fk_ubicacion = $2`)
    : `AND cc.fk_ubicacion IS NULL`;
  const { rows: cierresPrevios } = await db.query(
    `SELECT cc.id_cierre, cc.numero_cierre, cc.creado_en, cc.estado, u.usuario AS usuario_login
     FROM cierres_caja cc
     JOIN usuarios u ON u.id_usuario = cc.fk_usuario
     WHERE cc.fecha_cierre = $1::date ${filtroEx}
     ORDER BY cc.id_cierre DESC`,
    paramsEx
  );

  const efectivoDiaDetalle = ingresosDetalle.filter((i) => i.metodo_pago === 'efectivo');
  const electronicosDiaDetalle = ingresosDetalle.filter((i) => i.metodo_pago !== 'efectivo');

  const f = factRows[0] || {};
  return {
    fecha,
    ubicacion: ubicacion || null,
    facturacion: {
      facturas_total: Number(f.facturas_total || 0),
      facturas_contado: Number(f.facturas_contado || 0),
      facturas_credito: Number(f.facturas_credito || 0),
      facturas_anuladas: Number(f.facturas_anuladas || 0),
      total_facturado_base: redondear2(f.total_facturado_base),
      total_contado_base: redondear2(f.total_contado_base),
      total_credito_base: redondear2(f.total_credito_base)
    },
    ingresos_por_moneda: ingresosPorMoneda,
    egresos_por_moneda: egresosPorMoneda,
    retiros_por_moneda: retirosPorMoneda,
    neto_dia_por_moneda: netoDiaPorMoneda,
    ingresos_detalle: ingresosDetalle,
    efectivo_dia_detalle: efectivoDiaDetalle,
    electronicos_dia_detalle: electronicosDiaDetalle,
    gastos_lista: gastosLista,
    traslados_lista: trasladosLista,
    facturas_credito: creditosRows,
    cierres_previos: cierresPrevios
  };
}

async function obtenerSaldosAlCorte({ fecha, ubicacion = null } = {}, client = null) {
  const executor = client || db;
  const params = [fecha];
  const filtroUbic = ubicacion ? (params.push(ubicacion), `WHERE f.id_ubicacion = $2`) : '';

  const { rows } = await executor.query(
    `WITH flujos AS (
       SELECT
         v.fk_ubicacion_origen AS id_ubicacion,
         pv.moneda::text AS moneda,
         pv.metodo_pago::text AS metodo_pago,
         pv.monto_recibido::numeric(14,2) AS delta_original
       FROM pagos_ventas pv
       JOIN ventas v ON v.id_venta = pv.fk_venta
       WHERE v.estado_venta = 'completada'
         AND (pv.fecha_pago AT TIME ZONE '${TZ}')::date <= $1::date

       UNION ALL

       SELECT
         mc.fk_ubicacion_destino AS id_ubicacion,
         mc.moneda::text AS moneda,
         mc.metodo_pago::text AS metodo_pago,
         mc.monto::numeric(14,2) AS delta_original
       FROM movimientos_caja mc
       WHERE mc.estado = 'activo'
         AND mc.fk_ubicacion_destino IS NOT NULL
         AND (mc.fecha AT TIME ZONE '${TZ}')::date <= $1::date

       UNION ALL

       SELECT
         mc.fk_ubicacion_origen AS id_ubicacion,
         mc.moneda::text AS moneda,
         mc.metodo_pago::text AS metodo_pago,
         (-mc.monto)::numeric(14,2) AS delta_original
       FROM movimientos_caja mc
       WHERE mc.estado = 'activo'
         AND mc.fk_ubicacion_origen IS NOT NULL
         AND (mc.fecha AT TIME ZONE '${TZ}')::date <= $1::date
     )
     SELECT
       f.moneda,
       f.metodo_pago,
       COALESCE(SUM(f.delta_original), 0)::numeric(14,2) AS saldo_original
     FROM flujos f
     ${filtroUbic}
     GROUP BY f.moneda, f.metodo_pago`,
    params
  );

  const esperadoEfectivo = mapaMonedasCero();
  const saldoTotalCorte = mapaMonedasCero();
  const saldoElectronicosCorte = mapaMonedasCero();

  for (const r of rows) {
    const mon = r.moneda;
    if (!MONEDAS.includes(mon)) continue;
    const monto = Number(r.saldo_original || 0);
    saldoTotalCorte[mon] = redondear2(saldoTotalCorte[mon] + monto);
    if (r.metodo_pago === 'efectivo') {
      esperadoEfectivo[mon] = redondear2(esperadoEfectivo[mon] + monto);
    } else {
      saldoElectronicosCorte[mon] = redondear2(saldoElectronicosCorte[mon] + monto);
    }
  }

  return {
    esperado_efectivo_por_moneda: esperadoEfectivo,
    saldo_total_al_corte: saldoTotalCorte,
    saldo_electronicos_al_corte: saldoElectronicosCorte
  };
}

async function crearCierre(c, client) {
  const { rows } = await client.query(
    `INSERT INTO cierres_caja (
       numero_cierre, fecha_cierre, fk_ubicacion, fk_usuario,
       facturas_total, facturas_contado, facturas_credito, facturas_anuladas,
       total_facturado_base, ingresos_por_moneda, egresos_por_moneda,
       esperado_por_moneda, contado_por_moneda, diferencia_por_moneda,
       resumen_detalle, observaciones, estado
     )
     VALUES ($1, $2::date, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11::jsonb, $12::jsonb, $13::jsonb, $14::jsonb, $15::jsonb, $16, $17)
     RETURNING id_cierre`,
    [
      c.numero_cierre,
      c.fecha_cierre,
      c.fk_ubicacion,
      c.fk_usuario,
      c.facturas_total,
      c.facturas_contado,
      c.facturas_credito,
      c.facturas_anuladas,
      c.total_facturado_base,
      JSON.stringify(c.ingresos_por_moneda),
      JSON.stringify(c.egresos_por_moneda),
      JSON.stringify(c.esperado_por_moneda),
      JSON.stringify(c.contado_por_moneda),
      JSON.stringify(c.diferencia_por_moneda),
      JSON.stringify(c.resumen_detalle),
      c.observaciones,
      c.estado
    ]
  );
  return rows[0].id_cierre;
}

async function obtenerCierrePorId(idCierre, client = null) {
  const executor = client || db;
  const { rows } = await executor.query(
    `SELECT
       cc.*,
       COALESCE(ub.nombre, 'Todas las sedes') AS ubicacion_nombre,
       u.usuario AS usuario_login,
       u.nombre || ' ' || u.apellidos AS usuario_nombre
     FROM cierres_caja cc
     LEFT JOIN ubicaciones ub ON ub.id_ubicacion = cc.fk_ubicacion
     JOIN usuarios u ON u.id_usuario = cc.fk_usuario
     WHERE cc.id_cierre = $1`,
    [idCierre]
  );
  return rows[0] || null;
}

async function listarCierres({
  ubicacion = null,
  desde = null,
  hasta = null,
  page = 1,
  limit = 25,
  offset = 0
} = {}) {
  const filtros = [];
  const params = [];

  if (ubicacion) {
    params.push(ubicacion);
    filtros.push(`cc.fk_ubicacion = $${params.length}`);
  }
  if (desde) {
    params.push(desde);
    filtros.push(`cc.fecha_cierre >= $${params.length}::date`);
  }
  if (hasta) {
    params.push(hasta);
    filtros.push(`cc.fecha_cierre <= $${params.length}::date`);
  }

  const where = filtros.length ? `WHERE ${filtros.join(' AND ')}` : '';
  params.push(limit, offset);

  const { rows } = await db.query(
    `SELECT
       cc.*,
       COUNT(*) OVER()::int AS _total_count,
       COALESCE(ub.nombre, 'Todas las sedes') AS ubicacion_nombre,
       u.usuario AS usuario_login,
       u.nombre || ' ' || u.apellidos AS usuario_nombre
     FROM cierres_caja cc
     LEFT JOIN ubicaciones ub ON ub.id_ubicacion = cc.fk_ubicacion
     JOIN usuarios u ON u.id_usuario = cc.fk_usuario
     ${where}
     ORDER BY cc.fecha_cierre DESC, cc.id_cierre DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  return extraerPaginacion(rows, { page: page || 1, limit });
}

async function buscarCierreBloqueante({ fecha, ubicaciones = [] }, client = db) {
  const lista = [...new Set((ubicaciones || []).filter(Boolean))];
  if (!fecha || !lista.length) return null;

  const { rows } = await client.query(
    `SELECT
       cc.id_cierre,
       cc.numero_cierre,
       TO_CHAR(cc.fecha_cierre, 'YYYY-MM-DD') AS fecha_str,
       cc.fk_ubicacion,
       COALESCE(ub.nombre, 'Todas las sedes') AS ubicacion_nombre
     FROM cierres_caja cc
     LEFT JOIN ubicaciones ub ON ub.id_ubicacion = cc.fk_ubicacion
     WHERE cc.fecha_cierre = $1::date
       AND (cc.fk_ubicacion = ANY($2::text[]) OR cc.fk_ubicacion IS NULL)
     ORDER BY cc.id_cierre DESC
     LIMIT 1`,
    [fecha, lista]
  );
  return rows[0] || null;
}

async function buscarCierreBloqueantePorTimestamp({ timestamp, ubicaciones = [] }, client = db) {
  const lista = [...new Set((ubicaciones || []).filter(Boolean))];
  if (!timestamp || !lista.length) return null;

  const { rows } = await client.query(
    `SELECT
       cc.id_cierre,
       cc.numero_cierre,
       TO_CHAR(cc.fecha_cierre, 'YYYY-MM-DD') AS fecha_str,
       cc.fk_ubicacion,
       COALESCE(ub.nombre, 'Todas las sedes') AS ubicacion_nombre
     FROM cierres_caja cc
     LEFT JOIN ubicaciones ub ON ub.id_ubicacion = cc.fk_ubicacion
     WHERE cc.fecha_cierre = ($1::timestamptz AT TIME ZONE '${TZ}')::date
       AND (cc.fk_ubicacion = ANY($2::text[]) OR cc.fk_ubicacion IS NULL)
     ORDER BY cc.id_cierre DESC
     LIMIT 1`,
    [timestamp, lista]
  );
  return rows[0] || null;
}

module.exports = {
  MONEDAS,
  obtenerResumenDia,
  obtenerSaldosAlCorte,
  buscarCierreBloqueante,
  buscarCierreBloqueantePorTimestamp,
  crearCierre,
  obtenerCierrePorId,
  listarCierres
};
