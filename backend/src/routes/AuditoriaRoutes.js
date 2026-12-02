const express = require('express');
const auditoriaController = require('../controller/auditoriaController');
const { verificarToken } = require('../middleware/auth');
const { requerirPermiso } = require('../middleware/permisos');

const router = express.Router();

router.use(verificarToken);
router.use(requerirPermiso('auditoria.ver'));

router.get('/', auditoriaController.listar);
router.get('/:id', auditoriaController.obtener);

module.exports = router;
