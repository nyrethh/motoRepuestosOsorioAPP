const express = require('express');
const authController = require('../controller/authController');
const { verificarToken } = require('../middleware/auth');

const router = express.Router();

router.post('/login', authController.login);
router.get('/perfil', verificarToken, authController.perfil);
router.post('/logout', verificarToken, authController.logout);
router.post('/cambiar-contrasena', verificarToken, authController.cambiarContrasena);

module.exports = router;
