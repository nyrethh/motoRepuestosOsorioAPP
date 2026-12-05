const dashboardRepository = require('../repository/dashboardRepository');
const settingsStore = require('../config/settingsStore');

async function obtenerResumen(actor = null, ubicacionQuery = null) {
  const ubicacion = actor?.fk_ubicacion || ubicacionQuery || null;
  const [
    ventas,
    cxc,
    cxp,
    stockPorUbicacion,
    variantesStockBajo,
    pendientesIdentificar,
    ultimasVentas,
    topProductosMes
  ] = await Promise.all([
    dashboardRepository.obtenerMetricasVentas(ubicacion),
    dashboardRepository.obtenerMetricasCxc(ubicacion),
    dashboardRepository.obtenerMetricasCxp(ubicacion),
    dashboardRepository.obtenerStockPorUbicacion(ubicacion),
    dashboardRepository.obtenerVariantesStockBajo(ubicacion),
    dashboardRepository.obtenerPendientesIdentificar(ubicacion),
    dashboardRepository.obtenerUltimasVentas(ubicacion),
    dashboardRepository.obtenerTopProductosMes(ubicacion)
  ]);

  const configuracion = settingsStore.leerConfiguracion();

  return {
    moneda_base: configuracion.moneda_base,
    ubicacion_filtrada: ubicacion,
    ventas,
    cxc,
    cxp,
    stock_por_ubicacion: stockPorUbicacion,
    variantes_stock_bajo: variantesStockBajo,
    cantidad_stock_bajo: variantesStockBajo.length,
    unidades_pendientes_identificar: pendientesIdentificar,
    ultimas_ventas: ultimasVentas,
    top_productos_mes: topProductosMes
  };
}

module.exports = {
  obtenerResumen
};
