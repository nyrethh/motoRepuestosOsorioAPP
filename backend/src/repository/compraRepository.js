const db = require('../database/db');
const { extraerPaginacion } = require('../utils/paginacion');

async function listar({
  desde = null,
  hasta = null,
  fk_proveedor = null,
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
    filtros.push(`c.fecha >= $${params.length}::timestamptz`);
  }
  if (hasta) {
    params.push(hasta);
    filtros.push(`c.fecha <= ($${params.length}::date + INTERVAL '1 day' - INTERVAL '1 second')`);
  }
  if (fk_proveedor) {
    params.push(parseInt(fk_proveedor, 10));
    filtros.push(`c.fk_proveedor = $${params.length}`);
  }
  if (ubicacion) {
    params.push(ubicacion);
    filtros.push(`c.fk_ubicacion_destino = $${params.length}`);
  }
  if (estado) {
    params.push(estado);
    filtros.push(`c.estado_compra = $${params.length}::estado_compra_enum`);
  }
  if (tipo_pago) {
    params.push(tipo_pago);
    filtros.push(`c.tipo_pago = $${params.length}::tipo_pago_enum`);
  }
  if (busqueda) {
    params.push(`%${busqueda}%`);
    filtros.push(`(c.numero_compra ILIKE $${params.length} OR pr.nombre_o_empresa ILIKE $${params.length} OR ub.nombre ILIKE $${params.length})`);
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
       c.*,
       ${paginado ? 'COUNT(*) OVER()::int AS _total_count,' : ''}
       pr.nombre_o_empresa AS proveedor_nombre,
       u.usuario AS usuario_login,
       u.nombre || ' ' || u.apellidos AS usuario_nombre,
       ub.nombre AS ubicacion_nombre,
       COALESCE(
         (SELECT SUM(pc.monto_base) FROM pagos_compras pc WHERE pc.fk_compra = c.id_compra),
         0
       )::numeric(10,2) AS abonado_base,
       GREATEST(
         0,
         c.total_base - COALESCE(
           (SELECT SUM(pc.monto_base) FROM pagos_compras pc WHERE pc.fk_compra = c.id_compra),
           0
         )
       )::numeric(10,2) AS saldo_base
     FROM compras c
     JOIN proveedores pr ON pr.id_proveedor = c.fk_proveedor
     JOIN usuarios u ON u.id_usuario = c.fk_usuario
     JOIN ubicaciones ub ON ub.id_ubicacion = c.fk_ubicacion_destino
     ${where}
     ORDER BY c.fecha DESC, c.id_compra DESC
     ${limitClause}`,
    params
  );
  return paginado ? extraerPaginacion(rows, { page: page || 1, limit }) : rows;
}

async function obtenerPorId(idCompra, client = null) {
  const executor = client || db;
  const { rows } = await executor.query(
    `SELECT
       c.*,
       pr.nombre_o_empresa AS proveedor_nombre,
       u.usuario AS usuario_login,
       u.nombre || ' ' || u.apellidos AS usuario_nombre,
       ub.nombre AS ubicacion_nombre,
       COALESCE(
         (SELECT SUM(pc.monto_base) FROM pagos_compras pc WHERE pc.fk_compra = c.id_compra),
         0
       )::numeric(10,2) AS abonado_base,
       GREATEST(
         0,
         c.total_base - COALESCE(
           (SELECT SUM(pc.monto_base) FROM pagos_compras pc WHERE pc.fk_compra = c.id_compra),
           0
         )
       )::numeric(10,2) AS saldo_base
     FROM compras c
     JOIN proveedores pr ON pr.id_proveedor = c.fk_proveedor
     JOIN usuarios u ON u.id_usuario = c.fk_usuario
     JOIN ubicaciones ub ON ub.id_ubicacion = c.fk_ubicacion_destino
     WHERE c.id_compra = $1`,
    [idCompra]
  );
  return rows[0] || null;
}

async function obtenerDetalles(idCompra, client = null) {
  const executor = client || db;
  const { rows } = await executor.query(
    `SELECT
       dc.*,
       v.fk_producto,
       v.cilindrada,
       v.color,
       v.anio_modelo,
       p.nombre AS producto_nombre,
       p.requiere_serial
     FROM detalle_compras dc
     JOIN producto_variantes v ON v.id_variante = dc.fk_variante
     JOIN productos p ON p.codigo = v.fk_producto
     WHERE dc.fk_compra = $1
     ORDER BY dc.id_detalle_compra ASC`,
    [idCompra]
  );
  return rows;
}

async function obtenerPagos(idCompra, client = null) {
  const executor = client || db;
  const { rows } = await executor.query(
    `SELECT *
     FROM pagos_compras
     WHERE fk_compra = $1
     ORDER BY fecha_pago ASC, id_pago_compra ASC`,
    [idCompra]
  );
  return rows;
}

async function agregarCompra(c, client) {
  const { rows } = await client.query(
    `SELECT compras_agregar($1, $2, $3, $4, $5, $6::tipo_pago_enum, $7::estado_compra_enum) AS id_compra`,
    [
      c.numero_compra,
      c.fk_proveedor,
      c.fk_usuario,
      c.fk_ubicacion_destino,
      c.total_base,
      c.tipo_pago,
      c.estado_compra
    ]
  );
  return rows[0].id_compra;
}

async function modificarCompra(c, client) {
  const { rows } = await client.query(
    `SELECT compras_modificar($1, $2, $3, $4, $5, $6, $7::tipo_pago_enum, $8::estado_compra_enum) AS id_compra`,
    [
      c.id_compra,
      c.numero_compra,
      c.fk_proveedor,
      c.fk_usuario,
      c.fk_ubicacion_destino,
      c.total_base,
      c.tipo_pago,
      c.estado_compra
    ]
  );
  return rows[0]?.id_compra || null;
}

async function agregarDetalle(d, client) {
  const { rows } = await client.query(
    'SELECT detalle_compras_agregar($1, $2, $3, $4, $5, $6::text[]) AS id_detalle_compra',
    [
      d.fk_compra,
      d.fk_variante,
      d.cantidad,
      d.costo_unitario_base,
      d.subtotal_base,
      d.seriales
    ]
  );
  return rows[0].id_detalle_compra;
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

async function actualizarMonedaPactada(idCompra, { moneda_pactada = 'USD', tasa_pactada = 1 }, client) {
  await client.query(
    `UPDATE compras
     SET moneda_pactada = $2,
         tasa_pactada = $3
     WHERE id_compra = $1`,
    [idCompra, moneda_pactada, tasa_pactada]
  );
}

module.exports = {
  listar,
  obtenerPorId,
  obtenerDetalles,
  obtenerPagos,
  agregarCompra,
  actualizarMonedaPactada,
  modificarCompra,
  agregarDetalle,
  agregarPago
};
