const reporteRepository = require('../repository/reporteRepository');
const unidadService = require('../service/unidadService');

/**
 * Un usuario puede consultar todas las sucursales de forma individual o consolidada si:
 * - No tiene sucursal restringida (admin global por defecto), O
 * - Posee el permiso explícito `reportes.sucursales` (asignado por un admin).
 */
function puedeVerTodasSucursales(actor) {
  if (!actor) return false;
  const permisos = actor.permisos || [];
  return !actor.fk_ubicacion || permisos.includes('reportes.sucursales');
}

function resolverUbicacionReporte(filtros = {}, actor = null) {
  if (puedeVerTodasSucursales(actor)) {
    const solic = String(filtros.ubicacion || '').trim();
    return solic && solic !== 'todas' ? solic : null;
  }
  return actor?.fk_ubicacion || null;
}

async function ventas(filtros = {}, actor = null) {
  const ubicacion = resolverUbicacionReporte(filtros, actor);
  return reporteRepository.reporteVentas({ ...filtros, ubicacion });
}

async function cobranzas(filtros = {}, actor = null) {
  const ubicacion = resolverUbicacionReporte(filtros, actor);
  return reporteRepository.reporteCobranzas({ ...filtros, ubicacion });
}

async function rentabilidad(filtros = {}, actor = null) {
  const ubicacion = resolverUbicacionReporte(filtros, actor);
  return reporteRepository.reporteRentabilidad({ ...filtros, ubicacion });
}

async function valorInventario(filtros = {}, actor = null) {
  const ubicacion = resolverUbicacionReporte(filtros, actor);
  return reporteRepository.reporteValorInventario({ ubicacion });
}

async function resumenSucursales(filtros = {}, actor = null) {
  const ubicacion = resolverUbicacionReporte(filtros, actor);
  const sucursales = await reporteRepository.reporteResumenSucursales({ ...filtros, ubicacion });
  return {
    puede_ver_todas: puedeVerTodasSucursales(actor),
    ubicacion_filtrada: ubicacion,
    sucursales
  };
}

async function historialMoto(serial) {
  return unidadService.consultarPorSerial(serial);
}

module.exports = {
  puedeVerTodasSucursales,
  ventas,
  cobranzas,
  rentabilidad,
  valorInventario,
  resumenSucursales,
  historialMoto
};
