const express = require('express');
const ventaController = require('../controller/ventaController');
const { verificarToken } = require('../middleware/auth');
const { requerirPermiso } = require('../middleware/permisos');
const { ubicacionPorDefecto } = require('../middleware/ubicacion');

const router = express.Router();

router.use(verificarToken);

router.get('/', requerirPermiso('ventas.ver'), ventaController.listar);
router.get('/:id', requerirPermiso('ventas.ver'), ventaController.obtener);
router.post('/', requerirPermiso('ventas.crear'), ubicacionPorDefecto, ventaController.crear);
router.post('/rapida', requerirPermiso('ventas.crear'), ubicacionPorDefecto, ventaController.crearRapida);
router.post('/:id/anular', requerirPermiso('ventas.anular'), ventaController.anular);

module.exports = router;
