const db = require('../database/db');

/**
 * Registra una entrada en la tabla auditoria usando la función PL/pgSQL auditoria_agregar.
 * Respeta el CHECK chk_auditoria_datos:
 *   INSERT -> datosAnteriores = null, datosNuevos != null
 *   UPDATE -> datosAnteriores != null, datosNuevos != null
 *   DELETE -> datosAnteriores != null, datosNuevos = null
 *
 * @param {object} params
 * @param {string} params.tabla
 * @param {'INSERT'|'UPDATE'|'DELETE'} params.operacion
 * @param {number|string} params.idRegistro
 * @param {object|null} params.datosAnteriores
 * @param {object|null} params.datosNuevos
 * @param {number|null} params.idUsuario
 * @param {string|null} params.ip
 * @param {object|null} [params.client] - cliente pg opcional si se llama dentro de una transacción
 */
async function registrar({
  tabla,
  operacion,
  idRegistro,
  datosAnteriores = null,
  datosNuevos = null,
  idUsuario = null,
  ip = null,
  client = null
}) {
  const idNumerico = Number.isFinite(Number(idRegistro)) ? Number(idRegistro) : 0;
  const executor = client || db;

  const ant = operacion === 'INSERT' ? null : (datosAnteriores || {});
  const nue = operacion === 'DELETE' ? null : (datosNuevos || {});

  await executor.query(
    'SELECT auditoria_agregar($1, $2::operacion_auditoria_enum, $3, $4::jsonb, $5::jsonb, $6, $7)',
    [
      tabla,
      operacion,
      idNumerico,
      ant === null ? null : JSON.stringify(ant),
      nue === null ? null : JSON.stringify(nue),
      idUsuario || null,
      ip ? String(ip).slice(0, 45) : null
    ]
  );
}

function obtenerIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (forwarded) {
    return String(forwarded).split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || null;
}

module.exports = {
  registrar,
  obtenerIp
};
