const express = require('express');
const clienteController = require('../controller/clienteController');
const { verificarToken } = require('../middleware/auth');
const { requerirPermiso, requerirAlgunPermiso } = require('../middleware/permisos');

const router = express.Router();

router.use(verificarToken);

router.get('/', requerirAlgunPermiso(['clientes.ver', 'ventas.crear', 'cxc.ver']), clienteController.listar);
router.get('/:id', requerirAlgunPermiso(['clientes.ver', 'ventas.ver', 'cxc.ver']), clienteController.obtener);
router.get('/:id/historial', requerirAlgunPermiso(['clientes.ver', 'cxc.ver']), clienteController.historial);
router.post('/', requerirPermiso('clientes.crear'), clienteController.crear);
router.put('/:id', requerirPermiso('clientes.editar'), clienteController.actualizar);
router.delete('/:id', requerirPermiso('clientes.eliminar'), clienteController.eliminar);

module.exports = router;
