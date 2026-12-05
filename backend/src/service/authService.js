const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../config/environment');
const authRepository = require('../repository/authRepository');
const { AppError } = require('../middleware/errores');

const BCRYPT_ROUNDS = 10;

function construirPayloadJwt(user, permisos) {
  return {
    id_usuario: user.id_usuario,
    usuario: user.usuario,
    nombre: user.nombre,
    apellidos: user.apellidos,
    rol: user.rol_nombre,
    fk_rol: user.fk_rol,
    fk_ubicacion: user.fk_ubicacion || null,
    permisos
  };
}

function construirUsuarioPublico(user, permisos) {
  return {
    id_usuario: user.id_usuario,
    nombre: user.nombre,
    apellidos: user.apellidos,
    usuario: user.usuario,
    correo: user.correo,
    fk_rol: user.fk_rol,
    rol: user.rol_nombre,
    fk_ubicacion: user.fk_ubicacion || null,
    ubicacion_nombre: user.ubicacion_nombre || null,
    estado_usu: user.estado_usu,
    ultimo_acceso: user.ultimo_acceso,
    permisos
  };
}

function firmarToken(payload) {
  return jwt.sign(payload, config.jwt.secret, {
    expiresIn: config.jwt.expiresIn
  });
}

async function login({ usuario, contrasena }) {
  const identificador = String(usuario || '').trim();
  const clave = String(contrasena || '');

  if (!identificador || !clave) {
    throw new AppError('Debe ingresar usuario y contraseña.', 400);
  }

  const user = await authRepository.buscarPorUsuario(identificador);
  if (!user) {
    throw new AppError('Credenciales inválidas', 401);
  }

  const coincide = await bcrypt.compare(clave, user.contrasena);
  if (!coincide) {
    throw new AppError('Credenciales inválidas', 401);
  }

  if (user.estado_usu !== 'A' || user.estado_rol !== 'A') {
    throw new AppError('Cuenta desactivada', 403);
  }

  const permisos = await authRepository.obtenerPermisosPorRol(user.fk_rol);
  await authRepository.actualizarUltimoAcceso(user.id_usuario);

  const payload = construirPayloadJwt(user, permisos);
  const token = firmarToken(payload);

  return {
    token,
    usuario: construirUsuarioPublico(
      { ...user, ultimo_acceso: new Date().toISOString() },
      permisos
    )
  };
}

async function obtenerPerfil(idUsuario) {
  const user = await authRepository.buscarPorId(idUsuario);
  if (!user) {
    throw new AppError('Usuario no encontrado.', 404);
  }

  if (user.estado_usu !== 'A' || user.estado_rol !== 'A') {
    throw new AppError('Cuenta desactivada', 403);
  }

  const permisos = await authRepository.obtenerPermisosPorRol(user.fk_rol);
  const token = firmarToken(construirPayloadJwt(user, permisos));

  return {
    token,
    usuario: construirUsuarioPublico(user, permisos)
  };
}

async function cambiarContrasena(idUsuario, { contrasenaActual, contrasenaNueva }) {
  const actual = String(contrasenaActual || '');
  const nueva = String(contrasenaNueva || '');

  if (!actual || !nueva) {
    throw new AppError('Debe indicar la contraseña actual y la nueva contraseña.', 400);
  }
  if (nueva.length < 6) {
    throw new AppError('La nueva contraseña debe tener al menos 6 caracteres.', 400);
  }

  const user = await authRepository.buscarPorId(idUsuario);
  if (!user) {
    throw new AppError('Usuario no encontrado.', 404);
  }

  const coincide = await bcrypt.compare(actual, user.contrasena);
  if (!coincide) {
    throw new AppError('La contraseña actual es incorrecta.', 400);
  }

  const nuevoHash = await bcrypt.hash(nueva, BCRYPT_ROUNDS);
  await authRepository.actualizarContrasena(user, nuevoHash);
  return { actualizado: true };
}

module.exports = {
  login,
  obtenerPerfil,
  cambiarContrasena
};
