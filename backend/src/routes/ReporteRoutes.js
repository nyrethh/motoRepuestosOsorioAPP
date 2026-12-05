const express = require('express');
const reporteController = require('../controller/reporteController');
const { verificarToken } = require('../middleware/auth');
const { requerirPermiso } = require('../middleware/permisos');

const router = express.Router();

router.use(verificarToken);
router.use(requerirPermiso('reportes.ver'));

router.get('/ventas', reporteController.ventas);
router.get('/cobranzas', reporteController.cobranzas);
router.get('/rentabilidad', reporteController.rentabilidad);
router.get('/valor-inventario', reporteController.valorInventario);
router.get('/sucursales', reporteController.resumenSucursales);
router.get('/moto/:serial', reporteController.historialMoto);

module.exports = router;
