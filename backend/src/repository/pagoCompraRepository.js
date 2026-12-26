const db = require('../database/db');

async function listarCompras({ estado = 'pendiente', fk_proveedor = null, ubicacion = null, busqueda = null } = {}) {
  const filtros = [];
  const params = [];

  if (fk_proveedor) {
    params.push(parseInt(fk_proveedor, 10));
    filtros.push(`c.fk_proveedor = $${params.length}`);
  }
  if (ubicacion) {
    params.push(ubicacion);
    filtros.push(`c.fk_ubicacion_destino = $${params.length}`);
  }
  if (busqueda) {
    params.push(`%${busqueda}%`);
    filtros.push(
      `(c.numero_compra ILIKE $${params.length} OR pr.nombre_o_empresa ILIKE $${params.length} OR pr.numero_documento ILIKE $${params.length})`
    );
  }

  let filtroEstadoCuenta = '';
  if (estado === 'pendiente') {
    filtros.push(`c.estado_compra = 'completada'`);
    filtroEstadoCuenta = 'HAVING (c.total_base - COALESCE(SUM(pc.monto_base), 0)) > 0';
  } else if (estado === 'pagada') {
    filtros.push(`c.estado_compra = 'completada'`);
    filtroEstadoCuenta = 'HAVING (c.total_base - COALESCE(SUM(pc.monto_base), 0)) <= 0';
  } else if (estado === 'anulada') {
    filtros.push(`c.estado_compra = 'anulada'`);
  }

  const where = filtros.length ? `WHERE ${filtros.join(' AND ')}` : '';
  const { rows } = await db.query(
    `SELECT
       c.id_compra,
       c.numero_compra,
       c.fecha,
       c.fk_proveedor,
       c.fk_ubicacion_destino,
       c.total_base,
       COALESCE(c.moneda_pactada, 'USD') AS moneda_pactada,
       COALESCE(c.tasa_pactada, 1)::numeric(12,4) AS tasa_pactada,
       c.tipo_pago,
       c.estado_compra,
       pr.nombre_o_empresa AS proveedor_nombre,
       pr.numero_documento AS proveedor_documento,
       pr.telefono AS proveedor_telefono,
       ub.nombre AS ubicacion_nombre,
       COALESCE(SUM(pc.monto_base), 0)::numeric(10,2) AS abonado_base,
       GREATEST(0, c.total_base - COALESCE(SUM(pc.monto_base), 0))::numeric(10,2) AS saldo_base,
       GREATEST(0, EXTRACT(DAY FROM (NOW() - c.fecha))::int) AS antiguedad_dias,
       CASE
         WHEN c.estado_compra = 'anulada' THEN 'anulada'
         WHEN (c.total_base - COALESCE(SUM(pc.monto_base), 0)) <= 0 THEN 'pagada'
         ELSE 'pendiente'
       END AS estado_cuenta,
       COUNT(pc.id_pago_compra)::int AS cantidad_pagos
     FROM compras c
     JOIN proveedores pr ON pr.id_proveedor = c.fk_proveedor
     JOIN ubicaciones ub ON ub.id_ubicacion = c.fk_ubicacion_destino
     LEFT JOIN pagos_compras pc ON pc.fk_compra = c.id_compra
     ${where}
     GROUP BY c.id_compra, c.numero_compra, c.fecha, c.fk_proveedor, c.fk_ubicacion_destino,
              c.total_base, c.moneda_pactada, c.tasa_pactada, c.tipo_pago, c.estado_compra,
              pr.nombre_o_empresa, pr.numero_documento, pr.telefono, ub.nombre
     ${filtroEstadoCuenta}
     ORDER BY c.fecha ASC, c.id_compra ASC`,
    params
  );
  return rows;
}

async function obtenerCompraPorId(idCompra, { bloquear = false, client = null } = {}) {
  const executor = client || db;
  const lockClause = bloquear ? 'FOR UPDATE OF c' : '';
  const { rows } = await executor.query(
    `SELECT
       c.*,
       pr.nombre_o_empresa AS proveedor_nombre,
       pr.numero_documento AS proveedor_documento
     FROM compras c
     JOIN proveedores pr ON pr.id_proveedor = c.fk_proveedor
     WHERE c.id_compra = $1
     ${lockClause}`,
    [idCompra]
  );
  return rows[0] || null;
}

async function obtenerPagosDeCompra(fkCompra, client = null) {
  const executor = client || db;
  const { rows } = await executor.query(
    `SELECT *
     FROM pagos_compras
     WHERE fk_compra = $1
     ORDER BY fecha_pago ASC, id_pago_compra ASC`,
    [fkCompra]
  );
  return rows;
}

async function obtenerTotalAbonadoCompra(fkCompra, client = null) {
  const executor = client || db;
  const { rows } = await executor.query(
    'SELECT COALESCE(SUM(monto_base), 0)::numeric(10,2) AS abonado FROM pagos_compras WHERE fk_compra = $1',
    [fkCompra]
  );
  return Number(rows[0]?.abonado || 0);
}

async function agregarPago(p, client) {
  const { rows } = await client.query(
    `SELECT pagos_compras_agregar(
       $1, $2::moneda_pago_enum, $3::metodo_pago_enum, $4, $5, $6, $7, $8, $9, $10
     ) AS id_pago_compra`,
    [
      p.fk_compra,
      p.moneda,
      p.metodo_pago,
      p.monto_recibido,
      p.tasa_cambio,
      p.monto_base,
      p.referencia,
      p.titular_origen,
      p.comprobante_url,
      p.notas
    ]
  );
  return rows[0].id_pago_compra;
}

async function obtenerPagosPorProveedor(idProveedor) {
  const { rows } = await db.query(
    `SELECT
       pc.*,
       c.numero_compra
     FROM pagos_compras pc
     JOIN compras c ON c.id_compra = pc.fk_compra
     WHERE c.fk_proveedor = $1
     ORDER BY pc.fecha_pago DESC`,
    [idProveedor]
  );
  return rows;
}

module.exports = {
  listarCompras,
  obtenerCompraPorId,
  obtenerPagosDeCompra,
  obtenerTotalAbonadoCompra,
  agregarPago,
  obtenerPagosPorProveedor
};
