const express = require('express');
const usuarioController = require('../controller/usuarioController');
const { verificarToken } = require('../middleware/auth');
const { requerirPermiso } = require('../middleware/permisos');

const router = express.Router();

router.use(verificarToken);

router.get('/', requerirPermiso('usuarios.ver'), usuarioController.listar);
router.get('/:id', requerirPermiso('usuarios.ver'), usuarioController.obtener);
router.post('/', requerirPermiso('usuarios.crear'), usuarioController.crear);
router.put('/:id', requerirPermiso('usuarios.editar'), usuarioController.actualizar);
router.delete('/:id', requerirPermiso('usuarios.eliminar'), usuarioController.eliminar);

module.exports = router;
