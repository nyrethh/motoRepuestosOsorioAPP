const db = require('../database/db');

async function listar({ tabla = null, operacion = null, fk_usuario = null, desde = null, hasta = null, limit = 100, offset = 0 } = {}) {
  const filtros = [];
  const params = [];

  if (tabla) {
    params.push(tabla);
    filtros.push(`a.tabla_afectada = $${params.length}`);
  }
  if (operacion) {
    params.push(operacion.toUpperCase());
    filtros.push(`a.operacion = $${params.length}::operacion_auditoria_enum`);
  }
  if (fk_usuario) {
    params.push(parseInt(fk_usuario, 10));
    filtros.push(`a.fk_usuario = $${params.length}`);
  }
  if (desde) {
    params.push(desde);
    filtros.push(`a.fecha_hora >= $${params.length}::timestamptz`);
  }
  if (hasta) {
    params.push(hasta);
    filtros.push(`a.fecha_hora <= ($${params.length}::date + INTERVAL '1 day' - INTERVAL '1 second')`);
  }

  const where = filtros.length ? `WHERE ${filtros.join(' AND ')}` : '';
  params.push(limit, offset);

  const { rows } = await db.query(
    `SELECT
       a.*,
       u.usuario AS usuario_login,
       COALESCE(u.nombre || ' ' || u.apellidos, 'Sistema') AS usuario_nombre
     FROM auditoria_listado() a
     LEFT JOIN usuarios u ON u.id_usuario = a.fk_usuario
     ${where}
     ORDER BY a.fecha_hora DESC, a.id_auditoria DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  return rows;
}

async function obtenerPorId(idAuditoria) {
  const { rows } = await db.query(
    `SELECT
       a.*,
       u.usuario AS usuario_login,
       COALESCE(u.nombre || ' ' || u.apellidos, 'Sistema') AS usuario_nombre
     FROM auditoria a
     LEFT JOIN usuarios u ON u.id_usuario = a.fk_usuario
     WHERE a.id_auditoria = $1`,
    [idAuditoria]
  );
  return rows[0] || null;
}

module.exports = {
  listar,
  obtenerPorId
};
