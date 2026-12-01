const express = require('express');
const compraController = require('../controller/compraController');
const { verificarToken } = require('../middleware/auth');
const { requerirPermiso } = require('../middleware/permisos');

const router = express.Router();

router.use(verificarToken);

router.get('/', requerirPermiso('compras.ver'), compraController.listar);
router.get('/:id', requerirPermiso('compras.ver'), compraController.obtener);
router.post('/', requerirPermiso('compras.crear'), compraController.crear);
router.post('/:id/anular', requerirPermiso('compras.anular'), compraController.anular);

module.exports = router;
