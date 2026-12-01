const express = require('express');
const categoriaController = require('../controller/categoriaController');
const { verificarToken } = require('../middleware/auth');
const { requerirPermiso, requerirAlgunPermiso } = require('../middleware/permisos');

const router = express.Router();

router.use(verificarToken);

router.get(
  '/',
  requerirAlgunPermiso(['catalogo.ver', 'inventario.ver', 'ventas.crear', 'compras.crear']),
  categoriaController.listar
);
router.get('/:id', requerirAlgunPermiso(['catalogo.ver', 'inventario.ver']), categoriaController.obtener);
router.post('/', requerirPermiso('catalogo.crear'), categoriaController.crear);
router.put('/:id', requerirPermiso('catalogo.editar'), categoriaController.actualizar);
router.delete('/:id', requerirPermiso('catalogo.eliminar'), categoriaController.eliminar);

module.exports = router;
