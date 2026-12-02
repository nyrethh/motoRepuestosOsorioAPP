const reporteRepository = require('../repository/reporteRepository');
const unidadService = require('../service/unidadService');

async function ventas(filtros = {}, actor = null) {
  const ubicacion = actor?.fk_ubicacion || filtros.ubicacion || null;
  return reporteRepository.reporteVentas({ ...filtros, ubicacion });
}

async function cobranzas(filtros = {}) {
  return reporteRepository.reporteCobranzas(filtros);
}

async function rentabilidad(filtros = {}, actor = null) {
  const ubicacion = actor?.fk_ubicacion || filtros.ubicacion || null;
  return reporteRepository.reporteRentabilidad({ ...filtros, ubicacion });
}

async function valorInventario(filtros = {}, actor = null) {
  const ubicacion = actor?.fk_ubicacion || filtros.ubicacion || null;
  return reporteRepository.reporteValorInventario({ ubicacion });
}

async function historialMoto(serial) {
  return unidadService.consultarPorSerial(serial);
}

module.exports = {
  ventas,
  cobranzas,
  rentabilidad,
  valorInventario,
  historialMoto
};
