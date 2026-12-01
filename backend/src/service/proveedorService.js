const db = require('../database/db');
const proveedorRepository = require('../repository/proveedorRepository');
const auditoriaHelper = require('../utils/auditoriaHelper');
const { AppError } = require('../middleware/errores');

const TIPOS_DOC = ['DNI', 'RUC', 'Cedula', 'Pasaporte'];

async function listar(filtros = {}) {
  return proveedorRepository.listar(filtros);
}

async function obtenerPorId(idProveedor) {
  const proveedor = await proveedorRepository.obtenerPorId(idProveedor);
  if (!proveedor) throw new AppError('Proveedor no encontrado.', 404);
  return proveedor;
}

async function crear(datos, actor, ip) {
  const nombre_o_empresa = String(datos.nombre_o_empresa || '').trim();
  const contacto = datos.contacto ? String(datos.contacto).trim() : null;
  const tipo_documento = String(datos.tipo_documento || 'RUC').trim();
  const numero_documento = String(datos.numero_documento || '').trim();
  const telefono = datos.telefono ? String(datos.telefono).trim() : null;
  const correo = datos.correo ? String(datos.correo).trim().toLowerCase() : null;
  const direccion = datos.direccion ? String(datos.direccion).trim() : null;
  const estado_prov = (datos.estado_prov || 'A').toUpperCase();

  if (!nombre_o_empresa || !numero_documento) {
    throw new AppError('Nombre/empresa y número de documento son obligatorios.', 400);
  }
  if (!TIPOS_DOC.includes(tipo_documento)) {
    throw new AppError(`Tipo de documento inválido. Use: ${TIPOS_DOC.join(', ')}.`, 400);
  }
  if (!['A', 'I'].includes(estado_prov)) {
    throw new AppError("El estado debe ser 'A' o 'I'.", 400);
  }

  return db.withTransaction(async (client) => {
    const idProveedor = await proveedorRepository.agregar(
      {
        nombre_o_empresa,
        contacto,
        tipo_documento,
        numero_documento,
        telefono,
        correo,
        direccion,
        estado_prov
      },
      client
    );
    const creado = await proveedorRepository.obtenerPorId(idProveedor, client);

    await auditoriaHelper.registrar({
      tabla: 'proveedores',
      operacion: 'INSERT',
      idRegistro: idProveedor,
      datosAnteriores: null,
      datosNuevos: creado,
      idUsuario: actor.id_usuario,
      ip,
      client
    });

    return creado;
  });
}

async function actualizar(idProveedor, datos, actor, ip) {
  const anterior = await proveedorRepository.obtenerPorId(idProveedor);
  if (!anterior) throw new AppError('Proveedor no encontrado.', 404);

  const nombre_o_empresa =
    datos.nombre_o_empresa !== undefined
      ? String(datos.nombre_o_empresa).trim()
      : anterior.nombre_o_empresa;
  const contacto =
    datos.contacto !== undefined
      ? datos.contacto
        ? String(datos.contacto).trim()
        : null
      : anterior.contacto;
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
  const estado_prov =
    datos.estado_prov !== undefined
      ? String(datos.estado_prov).toUpperCase()
      : anterior.estado_prov;

  if (!nombre_o_empresa || !numero_documento) {
    throw new AppError('Nombre/empresa y número de documento son obligatorios.', 400);
  }
  if (!TIPOS_DOC.includes(tipo_documento)) {
    throw new AppError(`Tipo de documento inválido. Use: ${TIPOS_DOC.join(', ')}.`, 400);
  }
  if (!['A', 'I'].includes(estado_prov)) {
    throw new AppError("El estado debe ser 'A' o 'I'.", 400);
  }

  return db.withTransaction(async (client) => {
    await proveedorRepository.modificar(
      {
        id_proveedor: idProveedor,
        nombre_o_empresa,
        contacto,
        tipo_documento,
        numero_documento,
        telefono,
        correo,
        direccion,
        estado_prov
      },
      client
    );
    const actualizado = await proveedorRepository.obtenerPorId(idProveedor, client);

    await auditoriaHelper.registrar({
      tabla: 'proveedores',
      operacion: 'UPDATE',
      idRegistro: idProveedor,
      datosAnteriores: anterior,
      datosNuevos: actualizado,
      idUsuario: actor.id_usuario,
      ip,
      client
    });

    return actualizado;
  });
}

async function eliminar(idProveedor, actor, ip) {
  return actualizar(idProveedor, { estado_prov: 'I' }, actor, ip);
}

module.exports = {
  listar,
  obtenerPorId,
  crear,
  actualizar,
  eliminar
};
