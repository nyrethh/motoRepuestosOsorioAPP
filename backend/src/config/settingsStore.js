const fs = require('fs');
const path = require('path');
const config = require('./environment');

const SETTINGS_PATH = path.resolve(__dirname, 'app-settings.json');
const MONEDAS_BASE_VALIDAS = ['USD', 'VES', 'COP'];

function leerConfiguracion() {
  try {
    if (fs.existsSync(SETTINGS_PATH)) {
      const raw = JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf8'));
      if (MONEDAS_BASE_VALIDAS.includes(raw.moneda_base)) {
        return {
          moneda_base: raw.moneda_base,
          empresa: raw.empresa || 'Moto Repuestos Osorio',
          actualizado_en: raw.actualizado_en || null
        };
      }
    }
  } catch (err) {
    console.warn('[CONFIG] No se pudo leer app-settings.json, usando valores por defecto.');
  }
  return {
    moneda_base: MONEDAS_BASE_VALIDAS.includes(config.monedaBaseDefecto)
      ? config.monedaBaseDefecto
      : 'USD',
    empresa: 'Moto Repuestos Osorio',
    actualizado_en: null
  };
}

function guardarConfiguracion({ moneda_base, empresa }) {
  const actual = leerConfiguracion();
  const moneda = String(moneda_base || actual.moneda_base).trim().toUpperCase();
  if (!MONEDAS_BASE_VALIDAS.includes(moneda)) {
    throw new Error(`Moneda base inválida. Use: ${MONEDAS_BASE_VALIDAS.join(', ')}.`);
  }
  const nuevo = {
    moneda_base: moneda,
    empresa: empresa ? String(empresa).trim() : actual.empresa,
    actualizado_en: new Date().toISOString()
  };
  fs.writeFileSync(SETTINGS_PATH, JSON.stringify(nuevo, null, 2), 'utf8');
  return nuevo;
}

module.exports = {
  MONEDAS_BASE_VALIDAS,
  leerConfiguracion,
  guardarConfiguracion
};
