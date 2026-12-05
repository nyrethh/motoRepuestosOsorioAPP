const auditoriaRepository = require('../repository/auditoriaRepository');
const { parsearPaginacion } = require('../utils/paginacion');
const { AppError } = require('../middleware/errores');

async function listar(query = {}) {
  const { page, limit, offset } = parsearPaginacion(query, { page: 1, limit: 25, maxLimit: 500 });
  return auditoriaRepository.listar({
    tabla: query.tabla || null,
    operacion: query.operacion || null,
    fk_usuario: query.fk_usuario || null,
    desde: query.desde || null,
    hasta: query.hasta || null,
    page,
    limit,
    offset
  });
}

async function obtenerPorId(idAuditoria) {
  const registro = await auditoriaRepository.obtenerPorId(idAuditoria);
  if (!registro) throw new AppError('Registro de auditoría no encontrado.', 404);
  return registro;
}

module.exports = {
  listar,
  obtenerPorId
};
