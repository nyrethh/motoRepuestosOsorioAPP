/**
 * Genera el siguiente código secuencial formateado (ej: V-000001, F-000001, C-000001).
 * Debe ejecutarse dentro de una transacción para consistencia.
 */
async function siguienteNumero(client, { tabla, columna, prefijo, longitud = 6 }) {
  const patron = `^${prefijo}-([0-9]+)$`;
  const { rows } = await client.query(
    `SELECT COALESCE(MAX(CAST(substring(${columna} FROM $1) AS INTEGER)), 0) AS ultimo
     FROM ${tabla}
     WHERE ${columna} ~ $1`,
    [patron]
  );
  const siguiente = Number(rows[0]?.ultimo || 0) + 1;
  return `${prefijo}-${String(siguiente).padStart(longitud, '0')}`;
}

function normalizarSerial(serial) {
  return String(serial ?? '').trim().toUpperCase().replace(/\s+/g, '');
}

function normalizarSeriales(lista) {
  if (!Array.isArray(lista)) return [];
  return lista.map(normalizarSerial).filter(Boolean);
}

function redondear(valor, decimales = 2) {
  const factor = 10 ** decimales;
  return Math.round((Number(valor || 0) + Number.EPSILON) * factor) / factor;
}

module.exports = {
  siguienteNumero,
  normalizarSerial,
  normalizarSeriales,
  redondear
};
