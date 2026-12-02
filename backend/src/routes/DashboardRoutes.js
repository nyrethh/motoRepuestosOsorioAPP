const express = require('express');
const dashboardController = require('../controller/dashboardController');
const { verificarToken } = require('../middleware/auth');
const { requerirPermiso } = require('../middleware/permisos');

const router = express.Router();

router.use(verificarToken);

router.get('/resumen', requerirPermiso('dashboard.ver'), dashboardController.resumen);

module.exports = router;
