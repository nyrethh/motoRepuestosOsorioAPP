const db = require('../database/db');
const pagoVentaRepository = require('../repository/pagoVentaRepository');
const clienteRepository = require('../repository/clienteRepository');
const auditoriaHelper = require('../utils/auditoriaHelper');
const { validarYCalcularPago } = require('../utils/moneda');
const { redondear } = require('../utils/numeracion');
const { AppError } = require('../middleware/errores');

async function listar(filtros = {}) {
  return pagoVentaRepository.listarFacturas(filtros);
}

async function obtenerDetalleFactura(idFactura) {
  const factura = await pagoVentaRepository.obtenerFacturaPorId(idFactura);
  if (!factura) throw new AppError('Factura no encontrada.', 404);

  const pagos = await pagoVentaRepository.obtenerPagosDeVenta(factura.fk_venta);
  const abonado_base = redondear(
    pagos.reduce((acc, p) => acc + Number(p.monto_base), 0),
    2
  );
  const saldo_base = redondear(Math.max(0, Number(factura.total_base) - abonado_base), 2);

  return {
    ...factura,
    abonado_base,
    saldo_base,
    pagos
  };
}

async function obtenerUltimasTasas() {
  return pagoVentaRepository.obtenerUltimasTasas();
}

async function obtenerEstadoCuentaCliente(idCliente) {
  const cliente = await clienteRepository.obtenerPorId(idCliente);
  if (!cliente) throw new AppError('Cliente no encontrado.', 404);

  const [facturas, pagos] = await Promise.all([
    pagoVentaRepository.listarFacturas({ estado: 'todas', fk_cliente: idCliente }),
    pagoVentaRepository.obtenerPagosPorCliente(idCliente)
  ]);

  const facturasActivas = facturas.filter((f) => f.estado_fact !== 'anulada');
  const total_facturado = redondear(
    facturasActivas.reduce((acc, f) => acc + Number(f.total_base), 0),
    2
  );
  const total_abonado = redondear(
    facturasActivas.reduce((acc, f) => acc + Number(f.abonado_base), 0),
    2
  );
  const saldo_total = redondear(Math.max(0, total_facturado - total_abonado), 2);

  return {
    cliente,
    resumen: {
      total_facturado,
      total_abonado,
      saldo_total,
      facturas_pendientes: facturas.filter((f) => f.estado_fact === 'pendiente').length
    },
    facturas,
    pagos
  };
}

async function registrarPago(idFactura, datosPago, actor, ip) {
  const pagoValidado = validarYCalcularPago(datosPago);

  return db.withTransaction(async (client) => {
    const factura = await pagoVentaRepository.obtenerFacturaPorId(idFactura, {
      bloquear: true,
      client
    });
    if (!factura) {
      throw new AppError('Factura no encontrada.', 404);
    }
    if (factura.estado_fact === 'anulada' || factura.estado_venta === 'anulada') {
      throw new AppError('No se pueden registrar pagos sobre una factura anulada.', 409);
    }
    if (factura.estado_fact === 'pagada') {
      throw new AppError('La factura ya se encuentra pagada en su totalidad.', 409);
    }

    const abonadoActual = await pagoVentaRepository.obtenerTotalAbonadoVenta(
      factura.fk_venta,
      client
    );
    const saldoActual = redondear(Number(factura.total_base) - abonadoActual, 2);

    if (saldoActual <= 0) {
      throw new AppError('La factura no tiene saldo pendiente.', 409);
    }
    if (pagoValidado.monto_base > saldoActual) {
      throw new AppError(
        `El pago (${pagoValidado.monto_base.toFixed(2)} USD) excede el saldo pendiente (${saldoActual.toFixed(2)} USD).`,
        400
      );
    }

    const idPagoVenta = await pagoVentaRepository.agregarPago(
      {
        fk_venta: factura.fk_venta,
        fk_usuario: actor.id_usuario,
        ...pagoValidado
      },
      client
    );

    const nuevoAbonado = redondear(abonadoActual + pagoValidado.monto_base, 2);
    const nuevoSaldo = redondear(Math.max(0, Number(factura.total_base) - nuevoAbonado), 2);
    let nuevoEstadoFactura = factura.estado_fact;

    if (nuevoSaldo <= 0) {
      nuevoEstadoFactura = 'pagada';
      await pagoVentaRepository.actualizarEstadoFactura(factura, 'pagada', client);
    }

    const resultado = {
      id_pago_venta: idPagoVenta,
      id_factura: factura.id_factura,
      numero_factura: factura.numero_factura,
      fk_venta: factura.fk_venta,
      ...pagoValidado,
      abonado_base: nuevoAbonado,
      saldo_base: nuevoSaldo,
      estado_fact: nuevoEstadoFactura
    };

    await auditoriaHelper.registrar({
      tabla: 'pagos_ventas',
      operacion: 'INSERT',
      idRegistro: idPagoVenta,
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
  obtenerDetalleFactura,
  obtenerUltimasTasas,
  obtenerEstadoCuentaCliente,
  registrarPago
};
