const bcrypt = require('bcryptjs');
const db = require('../database/db');
const usuarioRepository = require('../repository/usuarioRepository');
const rolRepository = require('../repository/rolRepository');
const ubicacionRepository = require('../repository/ubicacionRepository');
const auditoriaHelper = require('../utils/auditoriaHelper');
const { AppError } = require('../middleware/errores');

const BCRYPT_ROUNDS = 10;

function generarCorreoInterno(usuario) {
  const slug = String(usuario || 'user')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9._-]/g, '') || 'user';
  return `${slug}@local.kiro`;
}

function sanitizarParaAuditoria(u) {
  if (!u) return null;
  const copia = { ...u };
  delete copia.contrasena;
  return copia;
}

async function listar() {
  return usuarioRepository.listar();
}

async function obtenerPorId(idUsuario) {
  const user = await usuarioRepository.obtenerPorId(idUsuario, false);
  if (!user) {
    throw new AppError('Usuario no encontrado.', 404);
  }
  return user;
}

async function crear(datos, actor, ip) {
  const usuario = String(datos.usuario || '').trim();
  const nombre = String(datos.nombre || '').trim() || usuario;
  const apellidos = datos.apellidos !== undefined ? String(datos.apellidos || '').trim() : '';
  const correo = String(datos.correo || '').trim().toLowerCase() || generarCorreoInterno(usuario);
  const contrasena = String(datos.contrasena || '');
  const fk_rol = parseInt(datos.fk_rol, 10);
  const fk_ubicacion = datos.fk_ubicacion ? String(datos.fk_ubicacion).trim() : null;
  const estado_usu = (datos.estado_usu || 'A').toUpperCase();

  if (!usuario) {
    throw new AppError('El nombre de usuario es obligatorio.', 400);
  }
  if (!contrasena || contrasena.length < 6) {
    throw new AppError('La contraseña es obligatoria y debe tener al menos 6 caracteres.', 400);
  }
  if (!Number.isInteger(fk_rol)) {
    throw new AppError('Debe asignar un rol válido al usuario.', 400);
  }
  if (!['A', 'I'].includes(estado_usu)) {
    throw new AppError("El estado del usuario debe ser 'A' o 'I'.", 400);
  }

  const rol = await rolRepository.obtenerPorId(fk_rol);
  if (!rol || rol.estado_rol !== 'A') {
    throw new AppError('El rol seleccionado no existe o está inactivo.', 400);
  }

  if (fk_ubicacion) {
    const ubicacion = await ubicacionRepository.obtenerPorId(fk_ubicacion);
    if (!ubicacion) {
      throw new AppError('La ubicación seleccionada no existe.', 400);
    }
  }

  const hash = await bcrypt.hash(contrasena, BCRYPT_ROUNDS);

  return db.withTransaction(async (client) => {
    const idUsuario = await usuarioRepository.agregar(
      {
        nombre,
        apellidos,
        usuario,
        correo,
        contrasena: hash,
        fk_rol,
        fk_ubicacion,
        estado_usu
      },
      client
    );

    const creado = await usuarioRepository.obtenerPorId(idUsuario, false, client);

    await auditoriaHelper.registrar({
      tabla: 'usuarios',
      operacion: 'INSERT',
      idRegistro: idUsuario,
      datosAnteriores: null,
      datosNuevos: sanitizarParaAuditoria(creado),
      idUsuario: actor.id_usuario,
      ip,
      client
    });

    return creado;
  });
}

async function actualizar(idUsuario, datos, actor, ip) {
  const anteriorConClave = await usuarioRepository.obtenerPorId(idUsuario, true);
  if (!anteriorConClave) {
    throw new AppError('Usuario no encontrado.', 404);
  }

  const usuario =
    datos.usuario !== undefined ? String(datos.usuario).trim() : anteriorConClave.usuario;
  const nombre =
    datos.nombre !== undefined
      ? String(datos.nombre).trim() || usuario
      : anteriorConClave.nombre === anteriorConClave.usuario
        ? usuario
        : anteriorConClave.nombre;
  const apellidos =
    datos.apellidos !== undefined ? String(datos.apellidos || '').trim() : anteriorConClave.apellidos;
  const correo =
    datos.correo !== undefined
      ? String(datos.correo).trim().toLowerCase() || generarCorreoInterno(usuario)
      : anteriorConClave.correo && anteriorConClave.correo.endsWith('@local.kiro') && usuario !== anteriorConClave.usuario
        ? generarCorreoInterno(usuario)
        : anteriorConClave.correo;
  const fk_rol =
    datos.fk_rol !== undefined ? parseInt(datos.fk_rol, 10) : anteriorConClave.fk_rol;
  const fk_ubicacion =
    datos.fk_ubicacion !== undefined
      ? datos.fk_ubicacion
        ? String(datos.fk_ubicacion).trim()
        : null
      : anteriorConClave.fk_ubicacion;
  const estado_usu =
    datos.estado_usu !== undefined
      ? String(datos.estado_usu).toUpperCase()
      : anteriorConClave.estado_usu;

  if (!usuario) {
    throw new AppError('El nombre de usuario es obligatorio.', 400);
  }
  if (!Number.isInteger(fk_rol)) {
    throw new AppError('Debe asignar un rol válido.', 400);
  }
  if (!['A', 'I'].includes(estado_usu)) {
    throw new AppError("El estado del usuario debe ser 'A' o 'I'.", 400);
  }

  // No permitir desactivar el propio usuario logueado
  if (Number(idUsuario) === Number(actor.id_usuario) && estado_usu === 'I') {
    throw new AppError('No puede desactivar su propio usuario mientras está conectado.', 409);
  }

  const nuevoRol = await rolRepository.obtenerPorId(fk_rol);
  if (!nuevoRol || nuevoRol.estado_rol !== 'A') {
    throw new AppError('El rol seleccionado no existe o está inactivo.', 400);
  }

  if (fk_ubicacion) {
    const ubicacion = await ubicacionRepository.obtenerPorId(fk_ubicacion);
    if (!ubicacion) {
      throw new AppError('La ubicación seleccionada no existe.', 400);
    }
  }

  // No permitir desactivar o quitar roles.eliminar al último usuario activo con ese permiso
  const teniaRolesEliminar = anteriorConClave.permisos.includes('roles.eliminar');
  const mantieneRolesEliminar =
    estado_usu === 'A' && nuevoRol.permisos_nombres.includes('roles.eliminar');

  if (teniaRolesEliminar && !mantieneRolesEliminar) {
    const otros = await usuarioRepository.contarOtrosUsuariosActivosConPermiso(
      'roles.eliminar',
      idUsuario
    );
    if (otros === 0) {
      throw new AppError(
        'No se puede desactivar ni cambiar de rol al último usuario activo con permiso de administrar roles.',
        409
      );
    }
  }

  let hashFinal = anteriorConClave.contrasena;
  if (datos.contrasena && String(datos.contrasena).trim().length > 0) {
    const nuevaClave = String(datos.contrasena);
    if (nuevaClave.length < 6) {
      throw new AppError('La nueva contraseña debe tener al menos 6 caracteres.', 400);
    }
    hashFinal = await bcrypt.hash(nuevaClave, BCRYPT_ROUNDS);
  }

  return db.withTransaction(async (client) => {
    await usuarioRepository.modificar(
      {
        id_usuario: idUsuario,
        nombre,
        apellidos,
        usuario,
        correo,
        contrasena: hashFinal,
        fk_rol,
        fk_ubicacion,
        estado_usu
      },
      client
    );

    const actualizado = await usuarioRepository.obtenerPorId(idUsuario, false, client);

    await auditoriaHelper.registrar({
      tabla: 'usuarios',
      operacion: 'UPDATE',
      idRegistro: idUsuario,
      datosAnteriores: sanitizarParaAuditoria(anteriorConClave),
      datosNuevos: sanitizarParaAuditoria(actualizado),
      idUsuario: actor.id_usuario,
      ip,
      client
    });

    return actualizado;
  });
}

async function eliminar(idUsuario, actor, ip) {
  return actualizar(idUsuario, { estado_usu: 'I' }, actor, ip);
}

module.exports = {
  listar,
  obtenerPorId,
  crear,
  actualizar,
  eliminar
};
