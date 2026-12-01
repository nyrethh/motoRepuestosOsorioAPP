const express = require('express');
const ubicacionController = require('../controller/ubicacionController');
const { verificarToken } = require('../middleware/auth');
const { requerirPermiso } = require('../middleware/permisos');

const router = express.Router();

router.use(verificarToken);

router.get('/', ubicacionController.listar);
router.get('/:id', ubicacionController.obtener);
router.post('/', requerirPermiso('usuarios.crear'), ubicacionController.crear);
router.put('/:id', requerirPermiso('usuarios.editar'), ubicacionController.actualizar);

module.exports = router;
