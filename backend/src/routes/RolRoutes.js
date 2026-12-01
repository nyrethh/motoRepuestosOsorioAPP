const express = require('express');
const rolController = require('../controller/rolController');
const { verificarToken } = require('../middleware/auth');
const { requerirPermiso, requerirAlgunPermiso } = require('../middleware/permisos');

const router = express.Router();

router.use(verificarToken);

router.get('/', requerirAlgunPermiso(['roles.ver', 'usuarios.ver']), rolController.listar);
router.get('/:id', requerirAlgunPermiso(['roles.ver', 'usuarios.ver']), rolController.obtener);
router.post('/', requerirPermiso('roles.crear'), rolController.crear);
router.put('/:id', requerirPermiso('roles.editar'), rolController.actualizar);
router.delete('/:id', requerirPermiso('roles.eliminar'), rolController.eliminar);

module.exports = router;
