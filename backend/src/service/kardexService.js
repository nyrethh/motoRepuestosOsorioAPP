const kardexRepository = require('../repository/kardexRepository');
const { parsearPaginacion } = require('../utils/paginacion');
const { AppError } = require('../middleware/errores');

async function listar(query = {}, actor = null) {
  const { page, limit, offset } = parsearPaginacion(query, { page: 1, limit: 25, maxLimit: 500 });
  const ubicacion = actor?.fk_ubicacion || query.ubicacion || null;
  return kardexRepository.listarMovimientos({
    tipo: query.tipo || null,
    fk_variante: query.fk_variante || null,
    fk_producto: query.fk_producto || null,
    ubicacion,
    desde: query.desde || null,
    hasta: query.hasta || null,
    busqueda: query.busqueda || null,
    page,
    limit,
    offset
  });
}

async function obtenerDetalle(idMovimiento) {
  const movimiento = await kardexRepository.obtenerPorId(idMovimiento);
  if (!movimiento) throw new AppError('Movimiento no encontrado en el kardex.', 404);
  const unidades = await kardexRepository.obtenerUnidadesVinculadas(idMovimiento);
  return { ...movimiento, unidades };
}

module.exports = {
  listar,
  obtenerDetalle
};
