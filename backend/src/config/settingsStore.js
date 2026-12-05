const fs = require('fs');
const os = require('os');
const path = require('path');

const LOCAL_SETTINGS_PATH = path.resolve(__dirname, 'app-settings.json');
const TMP_SETTINGS_PATH = path.join(os.tmpdir(), 'kiro-erp-settings.json');
const MONEDA_BASE_FIJA = 'USD';

function obtenerRutaLectura() {
  if (process.env.VERCEL && fs.existsSync(TMP_SETTINGS_PATH)) {
    return TMP_SETTINGS_PATH;
  }
  return LOCAL_SETTINGS_PATH;
}

function leerConfiguracion() {
  const empresaDefecto = process.env.EMPRESA_NOMBRE || 'Moto Repuestos Osorio';
  try {
    const ruta = obtenerRutaLectura();
    if (fs.existsSync(ruta)) {
      const raw = JSON.parse(fs.readFileSync(ruta, 'utf8'));
      return {
        moneda_base: MONEDA_BASE_FIJA,
        empresa: raw.empresa || empresaDefecto,
        actualizado_en: raw.actualizado_en || null
      };
    }
  } catch (err) {
    console.warn('[CONFIG] No se pudo leer configuración, usando valores por defecto.');
  }
  return {
    moneda_base: MONEDA_BASE_FIJA,
    empresa: empresaDefecto,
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

  const destino = process.env.VERCEL ? TMP_SETTINGS_PATH : LOCAL_SETTINGS_PATH;
  try {
    fs.writeFileSync(destino, JSON.stringify(nuevo, null, 2), 'utf8');
  } catch (err) {
    // Fallback a /tmp si el sistema de archivos del paquete es de solo lectura
    fs.writeFileSync(TMP_SETTINGS_PATH, JSON.stringify(nuevo, null, 2), 'utf8');
  }
  return nuevo;
}

module.exports = {
  MONEDA_BASE_FIJA,
  leerConfiguracion,
  guardarConfiguracion
};
