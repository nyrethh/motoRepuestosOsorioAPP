const db = require('../database/db');

function construirFiltroFecha(columna, { desde, hasta, ubicacion, colUbicacion }, params) {
  const filtros = [];
  if (desde) {
    params.push(desde);
    filtros.push(`${columna} >= $${params.length}::timestamptz`);
  }
  if (hasta) {
    params.push(hasta);
    filtros.push(`${columna} <= ($${params.length}::date + INTERVAL '1 day' - INTERVAL '1 second')`);
  }
  if (ubicacion && colUbicacion) {
    params.push(ubicacion);
    filtros.push(`${colUbicacion} = $${params.length}`);
  }
  return filtros.length ? `AND ${filtros.join(' AND ')}` : '';
}

async function reporteVentas({ desde = null, hasta = null, ubicacion = null } = {}) {
  const paramsPeriodo = [];
  const filtroPeriodo = construirFiltroFecha(
    'v.fecha',
    { desde, hasta, ubicacion, colUbicacion: 'v.fk_ubicacion_origen' },
    paramsPeriodo
  );

  const [porDia, porMes, porUsuario, porUbicacion] = await Promise.all([
    db.query(
      `SELECT
         TO_CHAR(v.fecha AT TIME ZONE 'America/Caracas', 'YYYY-MM-DD') AS periodo,
         COUNT(*)::int AS cantidad_ventas,
         COALESCE(SUM(v.total_base), 0)::numeric(12,2) AS total_base
       FROM ventas v
       WHERE v.estado_venta = 'completada' ${filtroPeriodo}
       GROUP BY periodo
       ORDER BY periodo DESC`,
      paramsPeriodo
    ),
    db.query(
      `SELECT
         TO_CHAR(v.fecha AT TIME ZONE 'America/Caracas', 'YYYY-MM') AS periodo,
         COUNT(*)::int AS cantidad_ventas,
         COALESCE(SUM(v.total_base), 0)::numeric(12,2) AS total_base
       FROM ventas v
       WHERE v.estado_venta = 'completada' ${filtroPeriodo}
       GROUP BY periodo
       ORDER BY periodo DESC`,
      paramsPeriodo
    ),
    db.query(
      `SELECT
         u.id_usuario,
         u.usuario,
         u.nombre || ' ' || u.apellidos AS nombre_completo,
         COUNT(v.id_venta)::int AS cantidad_ventas,
         COALESCE(SUM(v.total_base), 0)::numeric(12,2) AS total_base
       FROM ventas v
       JOIN usuarios u ON u.id_usuario = v.fk_usuario
       WHERE v.estado_venta = 'completada' ${filtroPeriodo}
       GROUP BY u.id_usuario, u.usuario, u.nombre, u.apellidos
       ORDER BY total_base DESC`,
      paramsPeriodo
    ),
    db.query(
      `SELECT
         ub.id_ubicacion,
         ub.nombre AS ubicacion_nombre,
         COUNT(v.id_venta)::int AS cantidad_ventas,
         COALESCE(SUM(v.total_base), 0)::numeric(12,2) AS total_base
       FROM ventas v
       JOIN ubicaciones ub ON ub.id_ubicacion = v.fk_ubicacion_origen
       WHERE v.estado_venta = 'completada' ${filtroPeriodo}
       GROUP BY ub.id_ubicacion, ub.nombre
       ORDER BY total_base DESC`,
      paramsPeriodo
    )
  ]);

  return {
    por_dia: porDia.rows,
    por_mes: porMes.rows,
    por_usuario: porUsuario.rows,
    por_ubicacion: porUbicacion.rows
  };
}

async function reporteCobranzas({ desde = null, hasta = null, ubicacion = null } = {}) {
  const params = [];
  const filtro = construirFiltroFecha(
    'pv.fecha_pago',
    { desde, hasta, ubicacion, colUbicacion: 'v.fk_ubicacion_origen' },
    params
  );

  const { rows } = await db.query(
    `SELECT
       pv.metodo_pago,
       pv.moneda,
       COUNT(*)::int AS cantidad_pagos,
       COALESCE(SUM(pv.monto_recibido), 0)::numeric(14,2) AS total_moneda_original,
       COALESCE(SUM(pv.monto_base), 0)::numeric(12,2) AS total_base
     FROM pagos_ventas pv
     JOIN ventas v ON v.id_venta = pv.fk_venta
     WHERE v.estado_venta = 'completada' ${filtro}
     GROUP BY pv.metodo_pago, pv.moneda
     ORDER BY total_base DESC`,
    params
  );
  return rows;
}

async function reporteRentabilidad({ desde = null, hasta = null, ubicacion = null } = {}) {
  const params = [];
  const filtro = construirFiltroFecha(
    'v.fecha',
    { desde, hasta, ubicacion, colUbicacion: 'v.fk_ubicacion_origen' },
    params
  );

  const { rows } = await db.query(
    `SELECT
       p.codigo,
       p.nombre AS producto_nombre,
       p.requiere_serial,
       SUM(dv.cantidad)::int AS unidades_vendidas,
       SUM(dv.subtotal_base)::numeric(12,2) AS ingresos_base,
       SUM(dv.cantidad * p.precio_compra_base)::numeric(12,2) AS costo_estimado_base,
       (SUM(dv.subtotal_base) - SUM(dv.cantidad * p.precio_compra_base))::numeric(12,2) AS utilidad_base
     FROM detalle_ventas dv
     JOIN ventas v ON v.id_venta = dv.fk_venta
     JOIN producto_variantes va ON va.id_variante = dv.fk_variante
     JOIN productos p ON p.codigo = va.fk_producto
     WHERE v.estado_venta = 'completada' ${filtro}
     GROUP BY p.codigo, p.nombre, p.requiere_serial
     ORDER BY unidades_vendidas DESC, ingresos_base DESC`,
    params
  );
  return rows;
}

async function reporteValorInventario({ ubicacion = null } = {}) {
  const params = [];
  const filtroUbic = ubicacion ? (params.push(ubicacion), `WHERE s.fk_ubicacion = $1`) : '';

  const [porUbicacion, detalle] = await Promise.all([
    db.query(
      `SELECT
         ub.id_ubicacion,
         ub.nombre AS ubicacion_nombre,
         COALESCE(SUM(s.cantidad), 0)::int AS total_unidades,
         COALESCE(SUM(s.cantidad * p.precio_compra_base), 0)::numeric(14,2) AS valor_costo_base,
         COALESCE(SUM(s.cantidad * p.precio_venta_base), 0)::numeric(14,2) AS valor_venta_base
       FROM stock s
       JOIN ubicaciones ub ON ub.id_ubicacion = s.fk_ubicacion
       JOIN producto_variantes v ON v.id_variante = s.fk_variante
       JOIN productos p ON p.codigo = v.fk_producto
       ${filtroUbic}
       GROUP BY ub.id_ubicacion, ub.nombre
       ORDER BY ub.id_ubicacion ASC`,
      params
    ),
    db.query(
      `SELECT
         s.fk_ubicacion,
         ub.nombre AS ubicacion_nombre,
         p.codigo,
         p.nombre AS producto_nombre,
         v.id_variante,
         v.cilindrada,
         v.color,
         v.anio_modelo,
         s.cantidad,
         p.precio_compra_base,
         (s.cantidad * p.precio_compra_base)::numeric(14,2) AS valor_costo_base
       FROM stock s
       JOIN ubicaciones ub ON ub.id_ubicacion = s.fk_ubicacion
       JOIN producto_variantes v ON v.id_variante = s.fk_variante
       JOIN productos p ON p.codigo = v.fk_producto
       ${filtroUbic ? `${filtroUbic} AND s.cantidad > 0` : 'WHERE s.cantidad > 0'}
       ORDER BY s.fk_ubicacion ASC, valor_costo_base DESC`,
      params
    )
  ]);

  const total_costo = porUbicacion.rows.reduce((acc, r) => acc + Number(r.valor_costo_base), 0);
  const total_venta = porUbicacion.rows.reduce((acc, r) => acc + Number(r.valor_venta_base), 0);
  const total_unidades = porUbicacion.rows.reduce((acc, r) => acc + Number(r.total_unidades), 0);

  return {
    resumen_total: {
      total_unidades,
      valor_costo_base: Number(total_costo.toFixed(2)),
      valor_venta_base: Number(total_venta.toFixed(2))
    },
    por_ubicacion: porUbicacion.rows,
    detalle: detalle.rows
  };
}

async function reporteResumenSucursales({ desde = null, hasta = null, ubicacion = null } = {}) {
  const paramsUbic = [];
  const filtroUbic = ubicacion ? (paramsUbic.push(ubicacion), `WHERE ub.id_ubicacion = $1`) : '';

  const paramsVen = [];
  const filtroVen = construirFiltroFecha(
    'v.fecha',
    { desde, hasta, ubicacion, colUbicacion: 'v.fk_ubicacion_origen' },
    paramsVen
  );

  const paramsCob = [];
  const filtroCob = construirFiltroFecha(
    'pv.fecha_pago',
    { desde, hasta, ubicacion, colUbicacion: 'v.fk_ubicacion_origen' },
    paramsCob
  );

  const paramsCxc = [];
  const filtroCxc = ubicacion ? (paramsCxc.push(ubicacion), `AND v.fk_ubicacion_origen = $1`) : '';

  const [ubicRes, stockRes, ventasRes, cobrosRes, rentRes, cxcRes] = await Promise.all([
    db.query(
      `SELECT id_ubicacion, nombre AS ubicacion_nombre
       FROM ubicaciones ub
       ${filtroUbic}
       ORDER BY id_ubicacion ASC`,
      paramsUbic
    ),
    db.query(
      `SELECT
         s.fk_ubicacion AS id_ubicacion,
         COALESCE(SUM(s.cantidad), 0)::int AS total_unidades,
         COALESCE(SUM(s.cantidad * p.precio_compra_base), 0)::numeric(14,2) AS valor_costo_base,
         COALESCE(SUM(s.cantidad * p.precio_venta_base), 0)::numeric(14,2) AS valor_venta_base
       FROM stock s
       JOIN producto_variantes v ON v.id_variante = s.fk_variante
       JOIN productos p ON p.codigo = v.fk_producto
       ${ubicacion ? 'WHERE s.fk_ubicacion = $1' : ''}
       GROUP BY s.fk_ubicacion`,
      ubicacion ? [ubicacion] : []
    ),
    db.query(
      `SELECT
         v.fk_ubicacion_origen AS id_ubicacion,
         COUNT(v.id_venta)::int AS cantidad_ventas,
         COALESCE(SUM(v.total_base), 0)::numeric(14,2) AS total_ventas_base
       FROM ventas v
       WHERE v.estado_venta = 'completada' ${filtroVen}
       GROUP BY v.fk_ubicacion_origen`,
      paramsVen
    ),
    db.query(
      `SELECT
         v.fk_ubicacion_origen AS id_ubicacion,
         COUNT(pv.id_pago_venta)::int AS cantidad_pagos,
         COALESCE(SUM(pv.monto_base), 0)::numeric(14,2) AS total_cobrado_base
       FROM pagos_ventas pv
       JOIN ventas v ON v.id_venta = pv.fk_venta
       WHERE v.estado_venta = 'completada' ${filtroCob}
       GROUP BY v.fk_ubicacion_origen`,
      paramsCob
    ),
    db.query(
      `SELECT
         v.fk_ubicacion_origen AS id_ubicacion,
         COALESCE(SUM(dv.subtotal_base) - SUM(dv.cantidad * p.precio_compra_base), 0)::numeric(14,2) AS utilidad_base
       FROM detalle_ventas dv
       JOIN ventas v ON v.id_venta = dv.fk_venta
       JOIN producto_variantes va ON va.id_variante = dv.fk_variante
       JOIN productos p ON p.codigo = va.fk_producto
       WHERE v.estado_venta = 'completada' ${filtroVen}
       GROUP BY v.fk_ubicacion_origen`,
      paramsVen
    ),
    db.query(
      `SELECT
         t.id_ubicacion,
         COALESCE(SUM(t.saldo), 0)::numeric(14,2) AS saldo_cxc_pendiente,
         COUNT(*) FILTER (WHERE t.saldo > 0.009)::int AS facturas_pendientes
       FROM (
         SELECT
           v.fk_ubicacion_origen AS id_ubicacion,
           GREATEST(v.total_base - COALESCE(SUM(pv.monto_base), 0), 0) AS saldo
         FROM ventas v
         LEFT JOIN pagos_ventas pv ON pv.fk_venta = v.id_venta
         WHERE v.estado_venta = 'completada' ${filtroCxc}
         GROUP BY v.id_venta, v.fk_ubicacion_origen, v.total_base
       ) t
       GROUP BY t.id_ubicacion`,
      paramsCxc
    )
  ]);

  const byId = (rows) => new Map(rows.map((r) => [r.id_ubicacion, r]));
  const stockMap = byId(stockRes.rows);
  const ventasMap = byId(ventasRes.rows);
  const cobrosMap = byId(cobrosRes.rows);
  const rentMap = byId(rentRes.rows);
  const cxcMap = byId(cxcRes.rows);

  return ubicRes.rows.map((u) => {
    const st = stockMap.get(u.id_ubicacion) || {};
    const vn = ventasMap.get(u.id_ubicacion) || {};
    const cb = cobrosMap.get(u.id_ubicacion) || {};
    const rn = rentMap.get(u.id_ubicacion) || {};
    const cx = cxcMap.get(u.id_ubicacion) || {};
    return {
      id_ubicacion: u.id_ubicacion,
      ubicacion_nombre: u.ubicacion_nombre,
      total_unidades: Number(st.total_unidades || 0),
      valor_costo_base: Number(st.valor_costo_base || 0),
      valor_venta_base: Number(st.valor_venta_base || 0),
      cantidad_ventas: Number(vn.cantidad_ventas || 0),
      total_ventas_base: Number(vn.total_ventas_base || 0),
      cantidad_pagos: Number(cb.cantidad_pagos || 0),
      total_cobrado_base: Number(cb.total_cobrado_base || 0),
      utilidad_base: Number(rn.utilidad_base || 0),
      saldo_cxc_pendiente: Number(cx.saldo_cxc_pendiente || 0),
      facturas_pendientes: Number(cx.facturas_pendientes || 0)
    };
  });
}

module.exports = {
  reporteVentas,
  reporteCobranzas,
  reporteRentabilidad,
  reporteValorInventario,
  reporteResumenSucursales
};
