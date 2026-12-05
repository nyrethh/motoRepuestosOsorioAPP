function esPaginado(query = {}) {
  return query.page !== undefined || query.limit !== undefined;
}

function parsearPaginacion(query = {}, defaults = { page: 1, limit: 25, maxLimit: 200 }) {
  const page = Math.max(1, parseInt(query.page || defaults.page, 10) || 1);
  const rawLimit = parseInt(query.limit || defaults.limit, 10) || defaults.limit;
  const limit = Math.min(defaults.maxLimit || 200, Math.max(1, rawLimit));
  const offset = (page - 1) * limit;
  return { page, limit, offset };
}

function extraerPaginacion(rows = [], { page = 1, limit = 25 } = {}) {
  const total = rows.length ? Number(rows[0]._total_count || rows.length) : 0;
  const cleanRows = rows.map((r) => {
    const copia = { ...r };
    delete copia._total_count;
    return copia;
  });
  return {
    rows: cleanRows,
    paginacion: {
      page,
      limit,
      total,
      total_pages: Math.max(1, Math.ceil(total / limit))
    }
  };
}

module.exports = {
  esPaginado,
  parsearPaginacion,
  extraerPaginacion
};
