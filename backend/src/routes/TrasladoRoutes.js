const express = require('express');
const trasladoController = require('../controller/trasladoController');
const { verificarToken } = require('../middleware/auth');
const { requerirPermiso } = require('../middleware/permisos');
const { ubicacionPorDefecto } = require('../middleware/ubicacion');

const router = express.Router();

router.use(verificarToken);

router.get('/', requerirPermiso('traslados.ver'), trasladoController.listar);
router.get('/:id', requerirPermiso('traslados.ver'), trasladoController.obtener);
router.post('/', requerirPermiso('traslados.crear'), ubicacionPorDefecto, trasladoController.crear);

module.exports = router;
