const db = require('../database/db');
const clienteRepository = require('../repository/clienteRepository');
const auditoriaHelper = require('../utils/auditoriaHelper');
const { AppError } = require('../middleware/errores');

const TIPOS_DOC = ['DNI', 'RUC', 'Cedula', 'Pasaporte'];

async function listar(filtros = {}) {
  return clienteRepository.listar(filtros);
}

async function obtenerPorId(idCliente) {
  const cliente = await clienteRepository.obtenerPorId(idCliente);
  if (!cliente) throw new AppError('Cliente no encontrado.', 404);
  return cliente;
}

async function obtenerHistorial(idCliente) {
  const cliente = await obtenerPorId(idCliente);
  const ventas = await clienteRepository.obtenerHistorialCompras(idCliente);
  return { cliente, ventas };
}

async function crear(datos, actor, ip) {
  const nombre = String(datos.nombre || '').trim();
  const apellidos = String(datos.apellidos || '').trim();
  const tipo_documento = String(datos.tipo_documento || 'DNI').trim();
  const numero_documento = String(datos.numero_documento || '').trim();
  const telefono = datos.telefono ? String(datos.telefono).trim() : null;
  const correo = datos.correo ? String(datos.correo).trim().toLowerCase() : null;
  const direccion = datos.direccion ? String(datos.direccion).trim() : null;
  const estado_cli = (datos.estado_cli || 'A').toUpperCase();

  if (!nombre || !apellidos || !numero_documento) {
    throw new AppError('Nombre, apellidos y número de documento son obligatorios.', 400);
  }
  if (!TIPOS_DOC.includes(tipo_documento)) {
    throw new AppError(`Tipo de documento inválido. Use: ${TIPOS_DOC.join(', ')}.`, 400);
  }
  if (!['A', 'I'].includes(estado_cli)) {
    throw new AppError("El estado debe ser 'A' o 'I'.", 400);
  }

  return db.withTransaction(async (client) => {
    const idCliente = await clienteRepository.agregar(
      { nombre, apellidos, tipo_documento, numero_documento, telefono, correo, direccion, estado_cli },
      client
    );
    const creado = await clienteRepository.obtenerPorId(idCliente, client);

    await auditoriaHelper.registrar({
      tabla: 'clientes',
      operacion: 'INSERT',
      idRegistro: idCliente,
      datosAnteriores: null,
      datosNuevos: creado,
      idUsuario: actor.id_usuario,
      ip,
      client
    });

    return creado;
  });
}

async function actualizar(idCliente, datos, actor, ip) {
  const anterior = await clienteRepository.obtenerPorId(idCliente);
  if (!anterior) throw new AppError('Cliente no encontrado.', 404);

  const nombre = datos.nombre !== undefined ? String(datos.nombre).trim() : anterior.nombre;
  const apellidos =
    datos.apellidos !== undefined ? String(datos.apellidos).trim() : anterior.apellidos;
  const tipo_documento =
    datos.tipo_documento !== undefined
      ? String(datos.tipo_documento).trim()
      : anterior.tipo_documento;
  const numero_documento =
    datos.numero_documento !== undefined
      ? String(datos.numero_documento).trim()
      : anterior.numero_documento;
  const telefono =
    datos.telefono !== undefined
      ? datos.telefono
        ? String(datos.telefono).trim()
        : null
      : anterior.telefono;
  const correo =
    datos.correo !== undefined
      ? datos.correo
        ? String(datos.correo).trim().toLowerCase()
        : null
      : anterior.correo;
  const direccion =
    datos.direccion !== undefined
      ? datos.direccion
        ? String(datos.direccion).trim()
        : null
      : anterior.direccion;
  const estado_cli =
    datos.estado_cli !== undefined
      ? String(datos.estado_cli).toUpperCase()
      : anterior.estado_cli;

  if (!nombre || !apellidos || !numero_documento) {
    throw new AppError('Nombre, apellidos y número de documento son obligatorios.', 400);
  }
  if (!TIPOS_DOC.includes(tipo_documento)) {
    throw new AppError(`Tipo de documento inválido. Use: ${TIPOS_DOC.join(', ')}.`, 400);
  }
  if (!['A', 'I'].includes(estado_cli)) {
    throw new AppError("El estado debe ser 'A' o 'I'.", 400);
  }

  return db.withTransaction(async (client) => {
    await clienteRepository.modificar(
      {
        id_cliente: idCliente,
        nombre,
        apellidos,
        tipo_documento,
        numero_documento,
        telefono,
        correo,
        direccion,
        estado_cli
      },
      client
    );
    const actualizado = await clienteRepository.obtenerPorId(idCliente, client);

    await auditoriaHelper.registrar({
      tabla: 'clientes',
      operacion: 'UPDATE',
      idRegistro: idCliente,
      datosAnteriores: anterior,
      datosNuevos: actualizado,
      idUsuario: actor.id_usuario,
      ip,
      client
    });

    return actualizado;
  });
}

async function eliminar(idCliente, actor, ip) {
  return actualizar(idCliente, { estado_cli: 'I' }, actor, ip);
}

module.exports = {
  listar,
  obtenerPorId,
  obtenerHistorial,
  crear,
  actualizar,
  eliminar
};
