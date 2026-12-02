const express = require('express');
const kardexController = require('../controller/kardexController');
const { verificarToken } = require('../middleware/auth');
const { requerirPermiso } = require('../middleware/permisos');

const router = express.Router();

// Kardex es estrictamente de solo lectura
router.use(verificarToken);

router.get('/movimientos', requerirPermiso('inventario.ver'), kardexController.listar);
router.get('/movimientos/:id', requerirPermiso('inventario.ver'), kardexController.obtener);

module.exports = router;
