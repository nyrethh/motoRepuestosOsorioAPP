const express = require('express');
const varianteController = require('../controller/varianteController');
const { verificarToken } = require('../middleware/auth');
const { requerirPermiso, requerirAlgunPermiso } = require('../middleware/permisos');

const router = express.Router();

router.use(verificarToken);

router.get(
  '/',
  requerirAlgunPermiso(['inventario.ver', 'catalogo.ver', 'ventas.crear', 'compras.crear', 'traslados.crear']),
  varianteController.listar
);
router.get(
  '/:id',
  requerirAlgunPermiso(['inventario.ver', 'catalogo.ver', 'ventas.crear', 'compras.crear']),
  varianteController.obtener
);
router.post('/', requerirPermiso('catalogo.crear'), varianteController.crear);
router.put('/:id', requerirPermiso('catalogo.editar'), varianteController.actualizar);
router.delete(
  '/:id',
  requerirAlgunPermiso(['catalogo.eliminar', 'inventario.eliminar']),
  varianteController.eliminar
);

module.exports = router;
