const { AppError } = require('../middleware/errores');
const { redondear } = require('./numeracion');

const MONEDAS_PAGO = ['USD', 'VES', 'COP', 'USDT'];
const METODOS_PAGO = [
  'efectivo',
  'zelle',
  'pago_movil',
  'transferencia_ves',
  'bancolombia',
  'nequi',
  'binance_usdt',
  'tarjeta'
];
const METODOS_ELECTRONICOS = new Set([
  'zelle',
  'pago_movil',
  'transferencia_ves',
  'bancolombia',
  'nequi',
  'binance_usdt',
  'tarjeta'
]);

/**
 * Valida y normaliza un pago multimoneda con moneda base fija en USD:
 * - moneda: USD/VES/COP/USDT
 * - metodo_pago: enum válido
 * - tasa_cambio: unidades de la moneda elegida por 1 USD (para USD siempre 1; 2 decimales)
 * - monto_recibido: > 0, 2 decimales
 * - monto_base (USD) = ROUND(monto_recibido / tasa_cambio, 2)
 * - referencia: obligatoria para métodos electrónicos, opcional (o null) para efectivo
 */
function validarYCalcularPago(pago = {}) {
  const moneda = String(pago.moneda || 'USD').trim().toUpperCase();
  const metodo_pago = String(pago.metodo_pago || 'efectivo').trim().toLowerCase();

  if (!MONEDAS_PAGO.includes(moneda)) {
    throw new AppError(`Moneda inválida. Use: ${MONEDAS_PAGO.join(', ')}.`, 400);
  }
  if (!METODOS_PAGO.includes(metodo_pago)) {
    throw new AppError(`Método de pago inválido. Use: ${METODOS_PAGO.join(', ')}.`, 400);
  }

  const monto_recibido = redondear(pago.monto_recibido, 2);
  if (!Number.isFinite(monto_recibido) || monto_recibido <= 0) {
    throw new AppError('El monto recibido debe ser mayor a 0.', 400);
  }

  const tasa_cambio = moneda === 'USD' ? 1 : redondear(pago.tasa_cambio, 2);
  if (!Number.isFinite(tasa_cambio) || tasa_cambio <= 0) {
    throw new AppError('La tasa de cambio (unidades por 1 USD) debe ser mayor a 0.', 400);
  }

  const monto_base = moneda === 'USD' ? monto_recibido : redondear(monto_recibido / tasa_cambio, 2);
  if (monto_base <= 0) {
    throw new AppError('El equivalente en USD debe ser mayor a 0.', 400);
  }

  const referenciaLimpia =
    pago.referencia !== undefined && pago.referencia !== null
      ? String(pago.referencia).trim()
      : '';

  if (METODOS_ELECTRONICOS.has(metodo_pago) && !referenciaLimpia) {
    throw new AppError(
      `La referencia es obligatoria para el método de pago "${metodo_pago}".`,
      400
    );
  }

  return {
    moneda,
    metodo_pago,
    monto_recibido,
    tasa_cambio,
    monto_base,
    referencia: referenciaLimpia || null,
    titular_origen: pago.titular_origen ? String(pago.titular_origen).trim() : null,
    comprobante_url: pago.comprobante_url ? String(pago.comprobante_url).trim() : null,
    notas: pago.notas ? String(pago.notas).trim() : null
  };
}

module.exports = {
  MONEDAS_PAGO,
  METODOS_PAGO,
  METODOS_ELECTRONICOS,
  validarYCalcularPago
};
