function parsearPaginacion(query = {}, defaults = { page: 1, limit: 50, maxLimit: 500 }) {
  const page = Math.max(1, parseInt(query.page || defaults.page, 10) || 1);
  const rawLimit = parseInt(query.limit || defaults.limit, 10) || defaults.limit;
  const limit = Math.min(defaults.maxLimit || 500, Math.max(1, rawLimit));
  const offset = (page - 1) * limit;
  return { page, limit, offset };
}

module.exports = { parsearPaginacion };
