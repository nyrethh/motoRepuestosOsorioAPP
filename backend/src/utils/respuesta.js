function ok(res, data = null, mensaje = 'Operación exitosa', status = 200) {
  const payload = { ok: true, data };
  if (mensaje) payload.mensaje = mensaje;
  return res.status(status).json(payload);
}

function okPaginado(res, resultado, mensaje = 'Operación exitosa', status = 200) {
  if (resultado && !Array.isArray(resultado) && Array.isArray(resultado.rows)) {
    const payload = {
      ok: true,
      data: resultado.rows,
      paginacion: resultado.paginacion
    };
    if (mensaje) payload.mensaje = mensaje;
    return res.status(status).json(payload);
  }
  return ok(res, resultado, mensaje, status);
}

function creado(res, data = null, mensaje = 'Registro creado exitosamente') {
  return ok(res, data, mensaje, 201);
}

function error(res, mensaje = 'Error en la solicitud', status = 400, detalles = null) {
  const payload = { ok: false, mensaje };
  if (detalles) payload.detalles = detalles;
  return res.status(status).json(payload);
}

module.exports = { ok, okPaginado, creado, error };
