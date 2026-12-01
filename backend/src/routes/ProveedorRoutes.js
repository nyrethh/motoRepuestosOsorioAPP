const express = require('express');
const proveedorController = require('../controller/proveedorController');
const { verificarToken } = require('../middleware/auth');
const { requerirPermiso, requerirAlgunPermiso } = require('../middleware/permisos');

const router = express.Router();

router.use(verificarToken);

router.get(
  '/',
  requerirAlgunPermiso(['proveedores.ver', 'catalogo.crear', 'compras.crear', 'cxp.ver']),
  proveedorController.listar
);
router.get(
  '/:id',
  requerirAlgunPermiso(['proveedores.ver', 'compras.ver', 'cxp.ver']),
  proveedorController.obtener
);
router.post('/', requerirPermiso('proveedores.crear'), proveedorController.crear);
router.put('/:id', requerirPermiso('proveedores.editar'), proveedorController.actualizar);
router.delete('/:id', requerirPermiso('proveedores.eliminar'), proveedorController.eliminar);

module.exports = router;
