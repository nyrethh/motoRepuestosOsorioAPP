function ok(res, data = null, mensaje = 'Operación exitosa', status = 200) {
  const payload = { ok: true, data };
  if (mensaje) payload.mensaje = mensaje;
  return res.status(status).json(payload);
}

function creado(res, data = null, mensaje = 'Registro creado exitosamente') {
  return ok(res, data, mensaje, 201);
}

function error(res, mensaje = 'Error en la solicitud', status = 400, detalles = null) {
  const payload = { ok: false, mensaje };
  if (detalles) payload.detalles = detalles;
  return res.status(status).json(payload);
}

module.exports = { ok, creado, error };
