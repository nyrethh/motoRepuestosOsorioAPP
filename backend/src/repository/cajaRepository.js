const db = require('../database/db');
const { extraerPaginacion } = require('../utils/paginacion');

/**
 * Calcula los saldos en vivo por (ubicación, moneda, método de pago) combinando:
 *  (+) pagos_ventas de ventas completadas en la sede
 *  (+) movimientos_caja activos donde la sede es destino (ingreso_servicio, fondo_inicial, traslado_caja)
 *  (-) movimientos_caja activos donde la sede es origen (egreso_gasto, traslado_caja)
 *
 * Nota: Las compras de inventario (pagos_compras) NO se descuentan automáticamente de la caja
 * de la sucursal destino para evitar saldos negativos cuando la administración paga proveedores.
 * Si una sucursal paga un proveedor desde su caja chica, se registra como egreso_gasto.
 */
async function obtenerSaldos({ ubicacion = null } = {}, client = null) {
  const executor = client || db;
  const paramsUbic = [];
  const filtroUbic = ubicacion ? (paramsUbic.push(ubicacion), `WHERE ub.id_ubicacion = $1`) : '';

  const [ubicRes, movsRes] = await Promise.all([
    executor.query(
      `SELECT id_ubicacion, nombre AS ubicacion_nombre
       FROM ubicaciones ub
       ${filtroUbic}
       ORDER BY id_ubicacion ASC`,
      paramsUbic
    ),
    executor.query(
      `WITH flujos AS (
         -- Cobros de ventas (contado y abonos CxC) -> suman a la sede de la venta
         SELECT
           v.fk_ubicacion_origen AS id_ubicacion,
           pv.moneda::text AS moneda,
           pv.metodo_pago::text AS metodo_pago,
           pv.monto_recibido::numeric(14,2) AS delta_original,
           pv.monto_base::numeric(12,2) AS delta_base
         FROM pagos_ventas pv
         JOIN ventas v ON v.id_venta = pv.fk_venta
         WHERE v.estado_venta = 'completada'

         UNION ALL

         -- Entradas en movimientos_caja (ingreso_servicio, fondo_inicial, destino de traslado_caja)
         SELECT
           mc.fk_ubicacion_destino AS id_ubicacion,
           mc.moneda::text AS moneda,
           mc.metodo_pago::text AS metodo_pago,
           mc.monto::numeric(14,2) AS delta_original,
           mc.monto_base::numeric(12,2) AS delta_base
         FROM movimientos_caja mc
         WHERE mc.estado = 'activo' AND mc.fk_ubicacion_destino IS NOT NULL

         UNION ALL

         -- Salidas en movimientos_caja (egreso_gasto, origen de traslado_caja)
         SELECT
           mc.fk_ubicacion_origen AS id_ubicacion,
           mc.moneda::text AS moneda,
           mc.metodo_pago::text AS metodo_pago,
           (-mc.monto)::numeric(14,2) AS delta_original,
           (-mc.monto_base)::numeric(12,2) AS delta_base
         FROM movimientos_caja mc
         WHERE mc.estado = 'activo' AND mc.fk_ubicacion_origen IS NOT NULL
       )
       SELECT
         f.id_ubicacion,
         f.moneda,
         f.metodo_pago,
         COALESCE(SUM(f.delta_original), 0)::numeric(14,2) AS saldo_original,
         COALESCE(SUM(f.delta_base), 0)::numeric(12,2) AS saldo_base
       FROM flujos f
       ${ubicacion ? 'WHERE f.id_ubicacion = $1' : ''}
       GROUP BY f.id_ubicacion, f.moneda, f.metodo_pago
       ORDER BY f.id_ubicacion ASC, f.moneda ASC, f.metodo_pago ASC`,
      paramsUbic
    )
  ]);

  const porSucursalMap = new Map(
    ubicRes.rows.map((u) => [
      u.id_ubicacion,
      {
        id_ubicacion: u.id_ubicacion,
        ubicacion_nombre: u.ubicacion_nombre,
        totales_moneda: { USD: 0, COP: 0, VES: 0, USDT: 0 },
        total_equivalente_usd: 0,
        detalle_metodos: []
      }
    ])
  );

  const resumenMonedas = { USD: 0, COP: 0, VES: 0, USDT: 0 };

  for (const r of movsRes.rows) {
    const suc = porSucursalMap.get(r.id_ubicacion);
    if (!suc) continue;
    const orig = Number(r.saldo_original || 0);
    const base = Number(r.saldo_base || 0);
    if (Math.abs(orig) < 0.005 && Math.abs(base) < 0.005) continue;

    suc.detalle_metodos.push({
      moneda: r.moneda,
      metodo_pago: r.metodo_pago,
      saldo_original: Number(orig.toFixed(2)),
      saldo_base: Number(base.toFixed(2))
    });

    if (Object.prototype.hasOwnProperty.call(suc.totales_moneda, r.moneda)) {
      suc.totales_moneda[r.moneda] = Number((suc.totales_moneda[r.moneda] + orig).toFixed(2));
      resumenMonedas[r.moneda] = Number((resumenMonedas[r.moneda] + orig).toFixed(2));
    }
    suc.total_equivalente_usd = Number((suc.total_equivalente_usd + base).toFixed(2));
  }

  return {
    por_sucursal: Array.from(porSucursalMap.values()),
    resumen_monedas: resumenMonedas
  };
}

async function obtenerSaldoExacto({ ubicacion, moneda, metodo_pago }, client = null) {
  const { por_sucursal } = await obtenerSaldos({ ubicacion }, client);
  const suc = por_sucursal[0];
  if (!suc) return { saldo_original: 0, saldo_base: 0 };
  const fila = suc.detalle_metodos.find((d) => d.moneda === moneda && d.metodo_pago === metodo_pago);
  return fila ? { saldo_original: fila.saldo_original, saldo_base: fila.saldo_base } : { saldo_original: 0, saldo_base: 0 };
}

async function listarMovimientos({
  ubicacion = null,
  tipo = null,
  moneda = null,
  estado = null,
  desde = null,
  hasta = null,
  busqueda = null,
  page = 1,
  limit = 25,
  offset = 0
} = {}) {
  const filtros = [];
  const params = [];

  if (ubicacion) {
    params.push(ubicacion);
    filtros.push(`(mc.fk_ubicacion_origen = $${params.length} OR mc.fk_ubicacion_destino = $${params.length})`);
  }
  if (tipo) {
    params.push(tipo);
    filtros.push(`mc.tipo = $${params.length}`);
  }
  if (moneda) {
    params.push(String(moneda).toUpperCase());
    filtros.push(`mc.moneda = $${params.length}`);
  }
  if (estado) {
    params.push(estado);
    filtros.push(`mc.estado = $${params.length}`);
  }
  if (desde) {
    params.push(desde);
    filtros.push(`mc.fecha >= $${params.length}::timestamptz`);
  }
  if (hasta) {
    params.push(hasta);
    filtros.push(`mc.fecha <= ($${params.length}::date + INTERVAL '1 day' - INTERVAL '1 second')`);
  }
  if (busqueda) {
    params.push(`%${busqueda}%`);
    filtros.push(
      `(mc.numero_movimiento ILIKE $${params.length} OR mc.concepto ILIKE $${params.length} OR COALESCE(mc.responsable,'') ILIKE $${params.length} OR COALESCE(mc.categoria_gasto,'') ILIKE $${params.length} OR COALESCE(mc.referencia,'') ILIKE $${params.length})`
    );
  }

  const where = filtros.length ? `WHERE ${filtros.join(' AND ')}` : '';
  params.push(limit, offset);

  const { rows } = await db.query(
    `SELECT
       mc.*,
       COUNT(*) OVER()::int AS _total_count,
       uo.nombre AS origen_nombre,
       ud.nombre AS destino_nombre,
       u.usuario AS usuario_login,
       u.nombre || ' ' || u.apellidos AS usuario_nombre
     FROM movimientos_caja mc
     LEFT JOIN ubicaciones uo ON uo.id_ubicacion = mc.fk_ubicacion_origen
     LEFT JOIN ubicaciones ud ON ud.id_ubicacion = mc.fk_ubicacion_destino
     JOIN usuarios u ON u.id_usuario = mc.fk_usuario
     ${where}
     ORDER BY mc.fecha DESC, mc.id_mov_caja DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  return extraerPaginacion(rows, { page: page || 1, limit });
}

async function obtenerPorId(idMovCaja, client = null) {
  const executor = client || db;
  const { rows } = await executor.query(
    `SELECT
       mc.*,
       uo.nombre AS origen_nombre,
       ud.nombre AS destino_nombre,
       u.usuario AS usuario_login,
       u.nombre || ' ' || u.apellidos AS usuario_nombre
     FROM movimientos_caja mc
     LEFT JOIN ubicaciones uo ON uo.id_ubicacion = mc.fk_ubicacion_origen
     LEFT JOIN ubicaciones ud ON ud.id_ubicacion = mc.fk_ubicacion_destino
     JOIN usuarios u ON u.id_usuario = mc.fk_usuario
     WHERE mc.id_mov_caja = $1`,
    [idMovCaja]
  );
  return rows[0] || null;
}

async function insertar(datos, client) {
  const { rows } = await client.query(
    `INSERT INTO movimientos_caja (
       numero_movimiento, tipo, categoria_gasto,
       fk_ubicacion_origen, fk_ubicacion_destino,
       moneda, metodo_pago, monto, tasa_cambio, monto_base,
       concepto, responsable, referencia, estado, fk_usuario
     )
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'activo',$14)
     RETURNING id_mov_caja`,
    [
      datos.numero_movimiento,
      datos.tipo,
      datos.categoria_gasto || null,
      datos.fk_ubicacion_origen || null,
      datos.fk_ubicacion_destino || null,
      datos.moneda,
      datos.metodo_pago,
      datos.monto,
      datos.tasa_cambio,
      datos.monto_base,
      datos.concepto,
      datos.responsable || null,
      datos.referencia || null,
      datos.fk_usuario
    ]
  );
  return rows[0].id_mov_caja;
}

async function marcarAnulado(idMovCaja, client) {
  await client.query(
    `UPDATE movimientos_caja SET estado = 'anulado' WHERE id_mov_caja = $1`,
    [idMovCaja]
  );
}

async function obtenerUltimasTasas() {
  const { rows } = await db.query(
    `SELECT moneda, tasa_cambio
     FROM (
       SELECT moneda::text AS moneda, tasa_cambio, fecha_pago AS fecha FROM pagos_ventas
       UNION ALL
       SELECT moneda::text AS moneda, tasa_cambio, fecha FROM movimientos_caja WHERE estado = 'activo'
     ) t
     WHERE tasa_cambio > 0
     ORDER BY fecha DESC`
  );
  const mapa = {};
  for (const r of rows) {
    if (!mapa[r.moneda]) mapa[r.moneda] = Number(r.tasa_cambio);
  }
  return mapa;
}

async function obtenerOrigenSaldo(ubicacion) {
  const [ventasRes, cajaEntRes, cajaSalRes] = await Promise.all([
    db.query(
      `SELECT pv.moneda::text AS moneda, pv.metodo_pago::text AS metodo_pago,
              COUNT(*)::int AS cantidad,
              COALESCE(SUM(pv.monto_recibido), 0)::numeric(14,2) AS total_original
       FROM pagos_ventas pv
       JOIN ventas v ON v.id_venta = pv.fk_venta
       WHERE v.estado_venta = 'completada' AND v.fk_ubicacion_origen = $1
       GROUP BY pv.moneda, pv.metodo_pago
       ORDER BY pv.moneda, pv.metodo_pago`,
      [ubicacion]
    ),
    db.query(
      `SELECT mc.tipo, mc.moneda::text AS moneda, mc.metodo_pago::text AS metodo_pago,
              COUNT(*)::int AS cantidad,
              COALESCE(SUM(mc.monto), 0)::numeric(14,2) AS total_original
       FROM movimientos_caja mc
       WHERE mc.estado = 'activo' AND mc.fk_ubicacion_destino = $1
       GROUP BY mc.tipo, mc.moneda, mc.metodo_pago
       ORDER BY mc.moneda, mc.metodo_pago`,
      [ubicacion]
    ),
    db.query(
      `SELECT mc.tipo, mc.moneda::text AS moneda, mc.metodo_pago::text AS metodo_pago,
              COUNT(*)::int AS cantidad,
              COALESCE(SUM(mc.monto), 0)::numeric(14,2) AS total_original
       FROM movimientos_caja mc
       WHERE mc.estado = 'activo' AND mc.fk_ubicacion_origen = $1
       GROUP BY mc.tipo, mc.moneda, mc.metodo_pago
       ORDER BY mc.moneda, mc.metodo_pago`,
      [ubicacion]
    )
  ]);

  return {
    ubicacion,
    ventas_cobradas: ventasRes.rows,
    caja_entradas: cajaEntRes.rows,
    caja_salidas: cajaSalRes.rows
  };
}

module.exports = {
  obtenerSaldos,
  obtenerSaldoExacto,
  obtenerOrigenSaldo,
  listarMovimientos,
  obtenerPorId,
  insertar,
  marcarAnulado,
  obtenerUltimasTasas
};
