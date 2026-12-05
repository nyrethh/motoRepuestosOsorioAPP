const express = require('express');
const authController = require('../controller/authController');
const { verificarToken } = require('../middleware/auth');
const { crearRateLimit } = require('../middleware/rateLimit');

const router = express.Router();
const loginLimiter = crearRateLimit({ ventanaMs: 15 * 60 * 1000, maxIntentos: 12 });

router.post('/login', loginLimiter, authController.login);
router.get('/perfil', verificarToken, authController.perfil);
router.post('/logout', verificarToken, authController.logout);
router.post('/cambiar-contrasena', verificarToken, authController.cambiarContrasena);

module.exports = router;
