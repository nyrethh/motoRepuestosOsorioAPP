const authService = require('../service/authService');
const { ok } = require('../utils/respuesta');

async function login(req, res, next) {
  try {
    const usuario = req.body.usuario || req.body.email;
    const contrasena = req.body.contrasena || req.body.password;
    const resultado = await authService.login({ usuario, contrasena });
    return ok(res, resultado, 'Inicio de sesión exitoso');
  } catch (err) {
    return next(err);
  }
}

async function perfil(req, res, next) {
  try {
    const resultado = await authService.obtenerPerfil(req.usuario.id_usuario);
    return ok(res, resultado, 'Perfil actualizado');
  } catch (err) {
    return next(err);
  }
}

async function logout(req, res) {
  return ok(res, null, 'Sesión cerrada correctamente');
}

async function cambiarContrasena(req, res, next) {
  try {
    const contrasenaActual = req.body.contrasenaActual || req.body.currentPassword;
    const contrasenaNueva = req.body.contrasenaNueva || req.body.password;
    const resultado = await authService.cambiarContrasena(req.usuario.id_usuario, {
      contrasenaActual,
      contrasenaNueva
    });
    return ok(res, resultado, 'Contraseña actualizada correctamente');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  login,
  perfil,
  logout,
  cambiarContrasena
};
