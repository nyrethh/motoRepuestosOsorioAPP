const express = require('express');
const productoController = require('../controller/productoController');
const { verificarToken } = require('../middleware/auth');
const { requerirPermiso, requerirAlgunPermiso } = require('../middleware/permisos');

const router = express.Router();

router.use(verificarToken);

router.get(
  '/',
  requerirAlgunPermiso(['catalogo.ver', 'inventario.ver', 'ventas.crear', 'compras.crear', 'traslados.crear']),
  productoController.listar
);
router.get(
  '/:codigo',
  requerirAlgunPermiso(['catalogo.ver', 'inventario.ver', 'ventas.crear', 'compras.crear']),
  productoController.obtener
);
router.get(
  '/:codigo/historial-precios',
  requerirAlgunPermiso(['catalogo.ver', 'reportes.ver']),
  productoController.historialPrecios
);
router.post('/', requerirPermiso('catalogo.crear'), productoController.crear);
router.put('/:codigo', requerirPermiso('catalogo.editar'), productoController.actualizar);
router.delete('/:codigo', requerirPermiso('catalogo.eliminar'), productoController.eliminar);

module.exports = router;
