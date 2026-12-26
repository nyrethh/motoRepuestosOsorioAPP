const db = require('../database/db');
const { extraerPaginacion } = require('../utils/paginacion');

async function listar({
  desde = null,
  hasta = null,
  fk_cliente = null,
  ubicacion = null,
  estado = null,
  tipo_pago = null,
  busqueda = null,
  page = null,
  limit = null,
  offset = 0
} = {}) {
  const filtros = [];
  const params = [];

  if (desde) {
    params.push(desde);
    filtros.push(`v.fecha >= $${params.length}::timestamptz`);
  }
  if (hasta) {
    params.push(hasta);
    filtros.push(`v.fecha <= ($${params.length}::date + INTERVAL '1 day' - INTERVAL '1 second')`);
  }
  if (fk_cliente) {
    params.push(parseInt(fk_cliente, 10));
    filtros.push(`v.fk_cliente = $${params.length}`);
  }
  if (ubicacion) {
    params.push(ubicacion);
    filtros.push(`v.fk_ubicacion_origen = $${params.length}`);
  }
  if (estado) {
    params.push(estado);
    filtros.push(`v.estado_venta = $${params.length}::estado_venta_enum`);
  }
  if (tipo_pago) {
    params.push(tipo_pago);
    filtros.push(`v.tipo_pago = $${params.length}::tipo_pago_enum`);
  }
  if (busqueda) {
    params.push(`%${busqueda}%`);
    filtros.push(
      `(v.numero_venta ILIKE $${params.length} OR COALESCE(f.numero_factura,'') ILIKE $${params.length} OR COALESCE(c.nombre || ' ' || c.apellidos, '') ILIKE $${params.length})`
    );
  }

  const where = filtros.length ? `WHERE ${filtros.join(' AND ')}` : '';
  const paginado = limit !== null && limit !== undefined;
  let limitClause = '';
  if (paginado) {
    params.push(limit, offset);
    limitClause = `LIMIT $${params.length - 1} OFFSET $${params.length}`;
  }
  const { rows } = await db.query(
    `SELECT
       v.*,
       ${paginado ? 'COUNT(*) OVER()::int AS _total_count,' : ''}
       c.nombre || ' ' || c.apellidos AS cliente_nombre,
       c.tipo_documento AS cliente_tipo_documento,
       c.numero_documento AS cliente_documento,
       c.telefono AS cliente_telefono,
       u.usuario AS usuario_login,
       u.nombre || ' ' || u.apellidos AS usuario_nombre,
       ub.nombre AS ubicacion_nombre,
       f.id_factura,
       f.numero_factura,
       f.estado_fact,
       COALESCE(
         (SELECT SUM(pv.monto_base) FROM pagos_ventas pv WHERE pv.fk_venta = v.id_venta),
         0
       )::numeric(10,2) AS abonado_base,
       GREATEST(
         0,
         v.total_base - COALESCE(
           (SELECT SUM(pv.monto_base) FROM pagos_ventas pv WHERE pv.fk_venta = v.id_venta),
           0
         )
       )::numeric(10,2) AS saldo_base
     FROM ventas v
     LEFT JOIN clientes c ON c.id_cliente = v.fk_cliente
     JOIN usuarios u ON u.id_usuario = v.fk_usuario
     JOIN ubicaciones ub ON ub.id_ubicacion = v.fk_ubicacion_origen
     LEFT JOIN facturas f ON f.fk_venta = v.id_venta
     ${where}
     ORDER BY v.fecha DESC, v.id_venta DESC
     ${limitClause}`,
    params
  );
  return paginado ? extraerPaginacion(rows, { page: page || 1, limit }) : rows;
}

async function obtenerPorId(idVenta, client = null) {
  const executor = client || db;
  const { rows } = await executor.query(
    `SELECT
       v.*,
       c.nombre || ' ' || c.apellidos AS cliente_nombre,
       c.tipo_documento AS cliente_tipo_documento,
       c.numero_documento AS cliente_documento,
       c.telefono AS cliente_telefono,
       u.usuario AS usuario_login,
       u.nombre || ' ' || u.apellidos AS usuario_nombre,
       ub.nombre AS ubicacion_nombre,
       f.id_factura,
       f.numero_factura,
       f.estado_fact,
       f.fecha_emision,
       COALESCE(
         (SELECT SUM(pv.monto_base) FROM pagos_ventas pv WHERE pv.fk_venta = v.id_venta),
         0
       )::numeric(10,2) AS abonado_base,
       GREATEST(
         0,
         v.total_base - COALESCE(
           (SELECT SUM(pv.monto_base) FROM pagos_ventas pv WHERE pv.fk_venta = v.id_venta),
           0
         )
       )::numeric(10,2) AS saldo_base
     FROM ventas v
     LEFT JOIN clientes c ON c.id_cliente = v.fk_cliente
     JOIN usuarios u ON u.id_usuario = v.fk_usuario
     JOIN ubicaciones ub ON ub.id_ubicacion = v.fk_ubicacion_origen
     LEFT JOIN facturas f ON f.fk_venta = v.id_venta
     WHERE v.id_venta = $1`,
    [idVenta]
  );
  return rows[0] || null;
}

async function obtenerDetalles(idVenta, client = null) {
  const executor = client || db;
  const { rows } = await executor.query(
    `SELECT
       dv.*,
       va.fk_producto,
       va.cilindrada,
       va.color,
       va.anio_modelo,
       p.nombre AS producto_nombre,
       p.requiere_serial,
       COALESCE(p.es_servicio, FALSE) AS es_servicio
     FROM detalle_ventas dv
     JOIN producto_variantes va ON va.id_variante = dv.fk_variante
     JOIN productos p ON p.codigo = va.fk_producto
     WHERE dv.fk_venta = $1
     ORDER BY dv.id_detalle ASC`,
    [idVenta]
  );
  return rows;
}

async function obtenerPagos(idVenta, client = null) {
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
    [idVenta]
  );
  return rows;
}

async function agregarVenta(v, client) {
  const { rows } = await client.query(
    `SELECT ventas_agregar(
       $1, $2, $3, $4, $5::moneda_base_enum, $6, $7, $8, $9,
       $10::tipo_pago_enum, $11::estado_venta_enum
     ) AS id_venta`,
    [
      v.numero_venta,
      v.fk_cliente,
      v.fk_usuario,
      v.fk_ubicacion_origen,
      v.moneda_base,
      v.subtotal,
      v.impuesto,
      v.descuento,
      v.total_base,
      v.tipo_pago,
      v.estado_venta
    ]
  );
  return rows[0].id_venta;
}

async function modificarVenta(v, client) {
  const { rows } = await client.query(
    `SELECT ventas_modificar(
       $1, $2, $3, $4, $5, $6::moneda_base_enum, $7, $8, $9, $10,
       $11::tipo_pago_enum, $12::estado_venta_enum
     ) AS id_venta`,
    [
      v.id_venta,
      v.numero_venta,
      v.fk_cliente,
      v.fk_usuario,
      v.fk_ubicacion_origen,
      v.moneda_base,
      v.subtotal,
      v.impuesto,
      v.descuento,
      v.total_base,
      v.tipo_pago,
      v.estado_venta
    ]
  );
  return rows[0]?.id_venta || null;
}

async function agregarDetalle(d, client) {
  const { rows } = await client.query(
    'SELECT detalle_ventas_agregar($1, $2, $3, $4, $5, $6) AS id_detalle',
    [d.fk_venta, d.fk_variante, d.cantidad, d.precio_unitario_base, d.subtotal_base, d.serial]
  );
  return rows[0].id_detalle;
}

async function agregarFactura(f, client) {
  const { rows } = await client.query(
    'SELECT facturas_agregar($1, $2, $3, $4::estado_factura_enum) AS id_factura',
    [f.numero_factura, f.fk_venta, f.total_base, f.estado_fact]
  );
  return rows[0].id_factura;
}

async function modificarFactura(f, client) {
  const { rows } = await client.query(
    'SELECT facturas_modificar($1, $2, $3, $4, $5::estado_factura_enum) AS id_factura',
    [f.id_factura, f.numero_factura, f.fk_venta, f.total_base, f.estado_fact]
  );
  return rows[0]?.id_factura || null;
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

async function actualizarMonedaPactada(idVenta, { moneda_pactada = 'USD', tasa_pactada = 1 }, client) {
  await client.query(
    `UPDATE ventas
     SET moneda_pactada = $2,
         tasa_pactada = $3
     WHERE id_venta = $1`,
    [idVenta, moneda_pactada, tasa_pactada]
  );
}

module.exports = {
  listar,
  obtenerPorId,
  obtenerDetalles,
  obtenerPagos,
  agregarVenta,
  actualizarMonedaPactada,
  modificarVenta,
  agregarDetalle,
  agregarFactura,
  modificarFactura,
  agregarPago
};
