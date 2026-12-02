const db = require('../database/db');
const pagoCompraRepository = require('../repository/pagoCompraRepository');
const pagoVentaRepository = require('../repository/pagoVentaRepository');
const proveedorRepository = require('../repository/proveedorRepository');
const auditoriaHelper = require('../utils/auditoriaHelper');
const { validarYCalcularPago } = require('../utils/moneda');
const { redondear } = require('../utils/numeracion');
const { AppError } = require('../middleware/errores');

async function listar(filtros = {}) {
  return pagoCompraRepository.listarCompras(filtros);
}

async function obtenerDetalleCompra(idCompra) {
  const compra = await pagoCompraRepository.obtenerCompraPorId(idCompra);
  if (!compra) throw new AppError('Compra no encontrada.', 404);

  const pagos = await pagoCompraRepository.obtenerPagosDeCompra(idCompra);
  const abonado_base = redondear(
    pagos.reduce((acc, p) => acc + Number(p.monto_base), 0),
    2
  );
  const saldo_base = redondear(Math.max(0, Number(compra.total_base) - abonado_base), 2);
  const estado_cuenta =
    compra.estado_compra === 'anulada'
      ? 'anulada'
      : saldo_base <= 0
        ? 'pagada'
        : 'pendiente';

  return {
    ...compra,
    abonado_base,
    saldo_base,
    estado_cuenta,
    pagos
  };
}

async function obtenerUltimasTasas() {
  return pagoVentaRepository.obtenerUltimasTasas();
}

async function obtenerEstadoCuentaProveedor(idProveedor) {
  const proveedor = await proveedorRepository.obtenerPorId(idProveedor);
  if (!proveedor) throw new AppError('Proveedor no encontrado.', 404);

  const [compras, pagos] = await Promise.all([
    pagoCompraRepository.listarCompras({ estado: 'todas', fk_proveedor: idProveedor }),
    pagoCompraRepository.obtenerPagosPorProveedor(idProveedor)
  ]);

  const activas = compras.filter((c) => c.estado_compra !== 'anulada');
  const total_comprado = redondear(
    activas.reduce((acc, c) => acc + Number(c.total_base), 0),
    2
  );
  const total_abonado = redondear(
    activas.reduce((acc, c) => acc + Number(c.abonado_base), 0),
    2
  );
  const saldo_total = redondear(Math.max(0, total_comprado - total_abonado), 2);

  return {
    proveedor,
    resumen: {
      total_comprado,
      total_abonado,
      saldo_total,
      compras_pendientes: compras.filter((c) => c.estado_cuenta === 'pendiente').length
    },
    compras,
    pagos
  };
}

async function registrarPago(idCompra, datosPago, actor, ip) {
  const pagoValidado = validarYCalcularPago(datosPago);

  return db.withTransaction(async (client) => {
    const compra = await pagoCompraRepository.obtenerCompraPorId(idCompra, {
      bloquear: true,
      client
    });
    if (!compra) {
      throw new AppError('Compra no encontrada.', 404);
    }
    if (compra.estado_compra === 'anulada') {
      throw new AppError('No se pueden registrar pagos sobre una compra anulada.', 409);
    }

    const abonadoActual = await pagoCompraRepository.obtenerTotalAbonadoCompra(idCompra, client);
    const saldoActual = redondear(Number(compra.total_base) - abonadoActual, 2);

    if (saldoActual <= 0) {
      throw new AppError('La compra ya se encuentra pagada en su totalidad.', 409);
    }
    if (pagoValidado.monto_base > saldoActual) {
      throw new AppError(
        `El pago (${pagoValidado.monto_base.toFixed(2)} USD) excede el saldo pendiente (${saldoActual.toFixed(2)} USD).`,
        400
      );
    }

    const idPagoCompra = await pagoCompraRepository.agregarPago(
      {
        fk_compra: idCompra,
        ...pagoValidado
      },
      client
    );

    const nuevoAbonado = redondear(abonadoActual + pagoValidado.monto_base, 2);
    const nuevoSaldo = redondear(Math.max(0, Number(compra.total_base) - nuevoAbonado), 2);

    const resultado = {
      id_pago_compra: idPagoCompra,
      id_compra: compra.id_compra,
      numero_compra: compra.numero_compra,
      ...pagoValidado,
      abonado_base: nuevoAbonado,
      saldo_base: nuevoSaldo,
      estado_cuenta: nuevoSaldo <= 0 ? 'pagada' : 'pendiente'
    };

    await auditoriaHelper.registrar({
      tabla: 'pagos_compras',
      operacion: 'INSERT',
      idRegistro: idPagoCompra,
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
  obtenerDetalleCompra,
  obtenerUltimasTasas,
  obtenerEstadoCuentaProveedor,
  registrarPago
};
