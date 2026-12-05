/* Helper multimoneda con moneda base fija en USD (tasas ingresadas directo en cada operación) */
globalThis.ErpMoneda = (function () {
  const MONEDA_BASE = 'USD';
  const MONEDAS = ['USD', 'VES', 'COP', 'USDT'];
  const MONEDAS_LABELS = {
    USD: 'USD (Dólares)',
    VES: 'VES (Bolívares)',
    COP: 'COP (Pesos)',
    USDT: 'USDT (Tether)'
  };
  const PLACEHOLDERS_TASA = {
    USD: '1.00',
    VES: 'Ej: 36.50',
    COP: 'Ej: 4000.00',
    USDT: '1.00'
  };
  const METODOS = [
    ['efectivo', 'Efectivo'],
    ['zelle', 'Zelle'],
    ['pago_movil', 'Pago móvil'],
    ['transferencia_ves', 'Transferencia VES'],
    ['bancolombia', 'Bancolombia'],
    ['nequi', 'Nequi'],
    ['binance_usdt', 'Binance / USDT'],
    ['tarjeta', 'Tarjeta']
  ];

  let empresa = 'Moto Repuestos Osorio';

  function redondear(n, dec = 2) {
    const f = Math.pow(10, dec);
    return Math.round((Number(n || 0) + Number.EPSILON) * f) / f;
  }

  function actualizarLocal(cfg = {}) {
    if (cfg.empresa) empresa = cfg.empresa;
    return { moneda_base: MONEDA_BASE, empresa };
  }

  async function cargar() {
    try {
      const res = await ErpApi.get('/configuracion');
      if (res?.data) actualizarLocal(res.data);
    } catch {
      // mantener valor por defecto
    }
    return { moneda_base: MONEDA_BASE, empresa };
  }

  function getBase() {
    return MONEDA_BASE;
  }

  function esBase(moneda) {
    return String(moneda || MONEDA_BASE).toUpperCase() === MONEDA_BASE;
  }

  // Sugiere únicamente si existe última tasa registrada en BD (o 1 para USD/USDT); si no, '' para escribirla
  function tasaSugerida(moneda, ultimasTasas = null) {
    const m = String(moneda || MONEDA_BASE).toUpperCase();
    if (m === 'USD') return 1;
    const ultima = Number(ultimasTasas?.[m]);
    if (Number.isFinite(ultima) && ultima > 0) return redondear(ultima, 2);
    if (m === 'USDT') return 1;
    return null;
  }

  function placeholderTasa(moneda) {
    return PLACEHOLDERS_TASA[String(moneda || 'USD').toUpperCase()] || 'Tasa por 1 USD';
  }

  // Convierte monto en otra moneda -> USD dividiendo entre unidades por 1 USD
  function aBase(montoMoneda, moneda, tasa) {
    const val = Number(montoMoneda || 0);
    if (!Number.isFinite(val) || val <= 0) return 0;
    if (esBase(moneda)) return redondear(val, 2);
    const t = Number(tasa || 0);
    return t > 0 ? redondear(val / t, 2) : 0;
  }

  // Convierte monto en USD -> otra moneda multiplicando por unidades por 1 USD
  function desdeBase(montoUSD, moneda, tasa) {
    const val = Number(montoUSD || 0);
    if (!Number.isFinite(val) || val <= 0) return 0;
    if (esBase(moneda)) return redondear(val, 2);
    const t = Number(tasa || 0);
    return t > 0 ? redondear(val * t, 2) : 0;
  }

  function opcionesMonedaHtml(seleccionada = 'USD') {
    const sel = String(seleccionada || 'USD').toUpperCase();
    return MONEDAS.map(
      (m) => `<option value="${m}" ${m === sel ? 'selected' : ''}>${MONEDAS_LABELS[m]}</option>`
    ).join('');
  }

  function opcionesMetodoHtml(seleccionado = 'efectivo') {
    return METODOS.map(
      ([v, lbl]) => `<option value="${v}" ${v === seleccionado ? 'selected' : ''}>${lbl}</option>`
    ).join('');
  }

  return {
    MONEDA_BASE,
    MONEDAS,
    MONEDAS_LABELS,
    METODOS,
    cargar,
    actualizarLocal,
    getBase,
    esBase,
    tasaSugerida,
    placeholderTasa,
    aBase,
    desdeBase,
    opcionesMonedaHtml,
    opcionesMetodoHtml
  };
})();
