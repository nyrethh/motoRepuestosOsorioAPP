const fs = require('fs');
const path = require('path');

const SETTINGS_PATH = path.resolve(__dirname, 'app-settings.json');
const MONEDA_BASE_FIJA = 'USD';

function leerConfiguracion() {
  try {
    if (fs.existsSync(SETTINGS_PATH)) {
      const raw = JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf8'));
      return {
        moneda_base: MONEDA_BASE_FIJA,
        empresa: raw.empresa || 'Moto Repuestos Osorio',
        actualizado_en: raw.actualizado_en || null
      };
    }
  } catch (err) {
    console.warn('[CONFIG] No se pudo leer app-settings.json, usando valores por defecto.');
  }
  return {
    moneda_base: MONEDA_BASE_FIJA,
    empresa: 'Moto Repuestos Osorio',
    actualizado_en: null
  };
}

function guardarConfiguracion({ empresa }) {
  const actual = leerConfiguracion();
  const nombreEmpresa = empresa ? String(empresa).trim() : actual.empresa;
  if (!nombreEmpresa) {
    throw new Error('El nombre de la empresa es obligatorio.');
  }

  const nuevo = {
    moneda_base: MONEDA_BASE_FIJA,
    empresa: nombreEmpresa,
    actualizado_en: new Date().toISOString()
  };
  fs.writeFileSync(SETTINGS_PATH, JSON.stringify(nuevo, null, 2), 'utf8');
  return nuevo;
}

module.exports = {
  MONEDA_BASE_FIJA,
  leerConfiguracion,
  guardarConfiguracion
};
