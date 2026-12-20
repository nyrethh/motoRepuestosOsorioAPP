const db = require('../database/db');

async function obtenerMetricasVentas(ubicacion = null) {
  const params = [];
  const filtroUbic = ubicacion ? (params.push(ubicacion), `AND fk_ubicacion_origen = $1`) : '';
  const { rows } = await db.query(
    `SELECT
       COALESCE(SUM(total_base) FILTER (WHERE fecha >= date_trunc('day', NOW())), 0)::numeric(12,2) AS ventas_dia_monto,
       COUNT(*) FILTER (WHERE fecha >= date_trunc('day', NOW()))::int AS ventas_dia_cantidad,
       COALESCE(SUM(total_base) FILTER (WHERE fecha >= date_trunc('month', NOW())), 0)::numeric(12,2) AS ventas_mes_monto,
       COUNT(*) FILTER (WHERE fecha >= date_trunc('month', NOW()))::int AS ventas_mes_cantidad
     FROM ventas
     WHERE estado_venta = 'completada'
     ${filtroUbic}`,
    params
  );
  return rows[0];
}

async function obtenerMetricasCxc(ubicacion = null) {
  const params = [];
  const filtroUbic = ubicacion ? (params.push(ubicacion), `AND v.fk_ubicacion_origen = $1`) : '';
  const { rows } = await db.query(
    `SELECT
       COUNT(*)::int AS facturas_pendientes,
       COALESCE(SUM(saldo), 0)::numeric(12,2) AS saldo_pendiente
     FROM (
       SELECT
         f.id_factura,
         GREATEST(0, f.total_base - COALESCE(SUM(pv.monto_base), 0)) AS saldo
       FROM facturas f
       JOIN ventas v ON v.id_venta = f.fk_venta
       LEFT JOIN pagos_ventas pv ON pv.fk_venta = f.fk_venta
       WHERE f.estado_fact = 'pendiente'
       ${filtroUbic}
       GROUP BY f.id_factura, f.total_base
     ) t`,
    params
  );
  return rows[0];
}

async function obtenerMetricasCxp(ubicacion = null) {
  const params = [];
  const filtroUbic = ubicacion ? (params.push(ubicacion), `AND c.fk_ubicacion_destino = $1`) : '';
  const { rows } = await db.query(
    `SELECT
       COUNT(*) FILTER (WHERE saldo > 0)::int AS compras_pendientes,
       COALESCE(SUM(saldo) FILTER (WHERE saldo > 0), 0)::numeric(12,2) AS saldo_pendiente
     FROM (
       SELECT
         c.id_compra,
         GREATEST(0, c.total_base - COALESCE(SUM(pc.monto_base), 0)) AS saldo
       FROM compras c
       LEFT JOIN pagos_compras pc ON pc.fk_compra = c.id_compra
       WHERE c.estado_compra = 'completada'
       ${filtroUbic}
       GROUP BY c.id_compra, c.total_base
     ) t`,
    params
  );
  return rows[0];
}

async function obtenerStockPorUbicacion(ubicacion = null) {
  const params = [];
  const filtroUbic = ubicacion ? (params.push(ubicacion), `WHERE ub.id_ubicacion = $1`) : '';
  const { rows } = await db.query(
    `SELECT
       ub.id_ubicacion,
       ub.nombre,
       COALESCE(
         (SELECT COUNT(*)::int FROM unidades_motos um WHERE um.fk_ubicacion = ub.id_ubicacion AND NOT um.vendida),
         0
       ) AS motos_disponibles,
       COALESCE(
         (SELECT COUNT(*)::int FROM unidades_motos um WHERE um.fk_ubicacion = ub.id_ubicacion AND NOT um.vendida AND um.serial IS NULL),
         0
       ) AS motos_pendientes_serial,
       COALESCE(
         (SELECT SUM(s.cantidad)::int FROM stock s WHERE s.fk_ubicacion = ub.id_ubicacion),
         0
       ) AS stock_total_unidades
     FROM ubicaciones ub
     ${filtroUbic}
     ORDER BY ub.id_ubicacion ASC`,
    params
  );
  return rows;
}

async function obtenerVariantesStockBajo(ubicacion = null) {
  const params = [];
  const joinUbic = ubicacion ? (params.push(ubicacion), `AND s.fk_ubicacion = $1`) : '';
  const { rows } = await db.query(
    `SELECT
       v.id_variante,
       v.fk_producto,
       p.nombre AS producto_nombre,
       v.cilindrada,
       v.color,
       v.anio_modelo,
       v.stock_minimo,
       COALESCE(SUM(s.cantidad), 0)::int AS stock_total
     FROM producto_variantes v
     JOIN productos p ON p.codigo = v.fk_producto
     LEFT JOIN stock s ON s.fk_variante = v.id_variante ${joinUbic}
     WHERE v.estado_variante = 'A' AND p.estado_prod = 'A' AND COALESCE(p.es_servicio, FALSE) = FALSE
     GROUP BY v.id_variante, v.fk_producto, p.nombre, v.cilindrada, v.color, v.anio_modelo, v.stock_minimo
     HAVING COALESCE(SUM(s.cantidad), 0) <= v.stock_minimo
     ORDER BY stock_total ASC, p.nombre ASC`,
    params
  );
  return rows;
}

async function obtenerPendientesIdentificar(ubicacion = null) {
  const params = [];
  const filtroUbic = ubicacion ? (params.push(ubicacion), `AND fk_ubicacion = $1`) : '';
  const { rows } = await db.query(
    `SELECT COUNT(*)::int AS total
     FROM unidades_motos
     WHERE serial IS NULL AND NOT vendida
     ${filtroUbic}`,
    params
  );
  return rows[0]?.total || 0;
}

async function obtenerUltimasVentas(ubicacion = null) {
  const params = [];
  const filtroUbic = ubicacion ? (params.push(ubicacion), `WHERE v.fk_ubicacion_origen = $1`) : '';
  const { rows } = await db.query(
    `SELECT
       v.id_venta,
       v.numero_venta,
       v.fecha,
       v.fk_ubicacion_origen,
       ub.nombre AS ubicacion_nombre,
       v.total_base,
       v.tipo_pago,
       v.estado_venta,
       COALESCE(c.nombre || ' ' || c.apellidos, 'Cliente general') AS cliente_nombre,
       f.numero_factura,
       f.estado_fact
     FROM ventas v
     LEFT JOIN clientes c ON c.id_cliente = v.fk_cliente
     JOIN ubicaciones ub ON ub.id_ubicacion = v.fk_ubicacion_origen
     LEFT JOIN facturas f ON f.fk_venta = v.id_venta
     ${filtroUbic}
     ORDER BY v.fecha DESC
     LIMIT 5`,
    params
  );
  return rows;
}

async function obtenerTopProductosMes(ubicacion = null) {
  const params = [];
  const filtroUbic = ubicacion ? (params.push(ubicacion), `AND v.fk_ubicacion_origen = $1`) : '';
  const { rows } = await db.query(
    `SELECT
       p.codigo,
       p.nombre AS producto_nombre,
       p.requiere_serial,
       SUM(dv.cantidad)::int AS unidades_vendidas,
       SUM(dv.subtotal_base)::numeric(12,2) AS monto_total_base
     FROM detalle_ventas dv
     JOIN ventas v ON v.id_venta = dv.fk_venta
     JOIN producto_variantes va ON va.id_variante = dv.fk_variante
     JOIN productos p ON p.codigo = va.fk_producto
     WHERE v.estado_venta = 'completada'
       AND v.fecha >= date_trunc('month', NOW())
       ${filtroUbic}
     GROUP BY p.codigo, p.nombre, p.requiere_serial
     ORDER BY unidades_vendidas DESC, monto_total_base DESC
     LIMIT 5`,
    params
  );
  return rows;
}

module.exports = {
  obtenerMetricasVentas,
  obtenerMetricasCxc,
  obtenerMetricasCxp,
  obtenerStockPorUbicacion,
  obtenerVariantesStockBajo,
  obtenerPendientesIdentificar,
  obtenerUltimasVentas,
  obtenerTopProductosMes
};
