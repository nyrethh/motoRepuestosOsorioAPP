const db = require('../database/db');

async function listarFacturas({ estado = 'pendiente', fk_cliente = null, ubicacion = null, busqueda = null } = {}) {
  const filtros = [];
  const params = [];

  if (estado && estado !== 'todas') {
    params.push(estado);
    filtros.push(`f.estado_fact = $${params.length}::estado_factura_enum`);
  }
  if (fk_cliente) {
    params.push(parseInt(fk_cliente, 10));
    filtros.push(`v.fk_cliente = $${params.length}`);
  }
  if (ubicacion) {
    params.push(ubicacion);
    filtros.push(`v.fk_ubicacion_origen = $${params.length}`);
  }
  if (busqueda) {
    params.push(`%${busqueda}%`);
    filtros.push(
      `(f.numero_factura ILIKE $${params.length} OR v.numero_venta ILIKE $${params.length} OR COALESCE(c.nombre || ' ' || c.apellidos, '') ILIKE $${params.length} OR COALESCE(c.numero_documento, '') ILIKE $${params.length})`
    );
  }

  const where = filtros.length ? `WHERE ${filtros.join(' AND ')}` : '';
  const { rows } = await db.query(
    `SELECT
       f.id_factura,
       f.numero_factura,
       f.fk_venta,
       f.fecha_emision,
       f.total_base,
       f.estado_fact,
       v.numero_venta,
       v.fk_cliente,
       v.fk_ubicacion_origen,
       v.moneda_base,
       COALESCE(v.moneda_pactada, 'USD') AS moneda_pactada,
       COALESCE(v.tasa_pactada, 1)::numeric(12,4) AS tasa_pactada,
       v.tipo_pago,
       v.estado_venta,
       c.nombre || ' ' || c.apellidos AS cliente_nombre,
       c.numero_documento AS cliente_documento,
       c.telefono AS cliente_telefono,
       ub.nombre AS ubicacion_nombre,
       COALESCE(SUM(pv.monto_base), 0)::numeric(10,2) AS abonado_base,
       GREATEST(0, f.total_base - COALESCE(SUM(pv.monto_base), 0))::numeric(10,2) AS saldo_base,
       GREATEST(0, EXTRACT(DAY FROM (NOW() - f.fecha_emision))::int) AS antiguedad_dias,
       COUNT(pv.id_pago_venta)::int AS cantidad_pagos
     FROM facturas_listado() f
     JOIN ventas v ON v.id_venta = f.fk_venta
     LEFT JOIN clientes c ON c.id_cliente = v.fk_cliente
     JOIN ubicaciones ub ON ub.id_ubicacion = v.fk_ubicacion_origen
     LEFT JOIN pagos_ventas pv ON pv.fk_venta = v.id_venta
     ${where}
     GROUP BY f.id_factura, f.numero_factura, f.fk_venta, f.fecha_emision, f.total_base, f.estado_fact,
              v.numero_venta, v.fk_cliente, v.fk_ubicacion_origen, v.moneda_base, v.moneda_pactada, v.tasa_pactada, v.tipo_pago, v.estado_venta,
              c.nombre, c.apellidos, c.numero_documento, c.telefono, ub.nombre
     ORDER BY f.fecha_emision ASC, f.id_factura ASC`,
    params
  );
  return rows;
}

async function obtenerFacturaPorId(idFactura, { bloquear = false, client = null } = {}) {
  const executor = client || db;
  const lockClause = bloquear ? 'FOR UPDATE OF f' : '';
  const { rows } = await executor.query(
    `SELECT
       f.id_factura,
       f.numero_factura,
       f.fk_venta,
       f.fecha_emision,
       f.total_base,
       f.estado_fact,
       v.numero_venta,
       v.fk_cliente,
       v.fk_ubicacion_origen,
       v.moneda_base,
       COALESCE(v.moneda_pactada, 'USD') AS moneda_pactada,
       COALESCE(v.tasa_pactada, 1)::numeric(12,4) AS tasa_pactada,
       v.tipo_pago,
       v.estado_venta,
       c.nombre || ' ' || c.apellidos AS cliente_nombre,
       c.numero_documento AS cliente_documento
     FROM facturas f
     JOIN ventas v ON v.id_venta = f.fk_venta
     LEFT JOIN clientes c ON c.id_cliente = v.fk_cliente
     WHERE f.id_factura = $1
     ${lockClause}`,
    [idFactura]
  );
  return rows[0] || null;
}

async function obtenerPagosDeVenta(fkVenta, client = null) {
  const executor = client || db;
  const { rows } = await executor.query(
    `SELECT
       pv.*,
       u.usuario AS usuario_login,
       u.nombre || ' ' || u.apellidos AS usuario_nombre
     FROM pagos_ventas pv
     JOIN usuarios u ON u.id_usuario = pv.fk_usuario
     WHERE pv.fk_venta = $1
     ORDER BY pv.fecha_pago ASC, pv.id_pago_venta ASC`,
    [fkVenta]
  );
  return rows;
}

async function obtenerTotalAbonadoVenta(fkVenta, client = null) {
  const executor = client || db;
  const { rows } = await executor.query(
    'SELECT COALESCE(SUM(monto_base), 0)::numeric(10,2) AS abonado FROM pagos_ventas WHERE fk_venta = $1',
    [fkVenta]
  );
  return Number(rows[0]?.abonado || 0);
}

async function agregarPago(p, client) {
  const { rows } = await client.query(
    `SELECT pagos_ventas_agregar(
       $1, $2::moneda_pago_enum, $3::metodo_pago_enum, $4, $5, $6, $7, $8, $9, $10, $11
     ) AS id_pago_venta`,
    [
      p.fk_venta,
      p.moneda,
      p.metodo_pago,
      p.monto_recibido,
      p.tasa_cambio,
      p.monto_base,
      p.fk_usuario,
      p.referencia,
      p.titular_origen,
      p.comprobante_url,
      p.notas
    ]
  );
  return rows[0].id_pago_venta;
}

async function actualizarEstadoFactura(f, nuevoEstado, client) {
  await client.query(
    'SELECT facturas_modificar($1, $2, $3, $4, $5::estado_factura_enum)',
    [f.id_factura, f.numero_factura, f.fk_venta, Number(f.total_base), nuevoEstado]
  );
}

async function obtenerUltimasTasas() {
  const { rows } = await db.query(
    `SELECT DISTINCT ON (moneda)
       moneda,
       tasa_cambio,
       fecha_pago
     FROM (
       SELECT moneda, tasa_cambio, fecha_pago FROM pagos_ventas
       UNION ALL
       SELECT moneda, tasa_cambio, fecha_pago FROM pagos_compras
     ) todos
     ORDER BY moneda, fecha_pago DESC`
  );
  const mapa = { USD: 1 };
  for (const r of rows) {
    mapa[r.moneda] = Number(r.tasa_cambio);
  }
  return mapa;
}

async function obtenerPagosPorCliente(idCliente) {
  const { rows } = await db.query(
    `SELECT
       pv.*,
       v.numero_venta,
       f.numero_factura,
       u.usuario AS usuario_login
     FROM pagos_ventas pv
     JOIN ventas v ON v.id_venta = pv.fk_venta
     LEFT JOIN facturas f ON f.fk_venta = v.id_venta
     JOIN usuarios u ON u.id_usuario = pv.fk_usuario
     WHERE v.fk_cliente = $1
     ORDER BY pv.fecha_pago DESC`,
    [idCliente]
  );
  return rows;
}

module.exports = {
  listarFacturas,
  obtenerFacturaPorId,
  obtenerPagosDeVenta,
  obtenerTotalAbonadoVenta,
  agregarPago,
  actualizarEstadoFactura,
  obtenerUltimasTasas,
  obtenerPagosPorCliente
};
