const express = require('express');
const unidadController = require('../controller/unidadController');
const { verificarToken } = require('../middleware/auth');
const { requerirPermiso, requerirAlgunPermiso } = require('../middleware/permisos');

const router = express.Router();

router.use(verificarToken);

router.get(
  '/stock',
  requerirAlgunPermiso(['inventario.ver', 'ventas.crear', 'traslados.crear', 'compras.crear']),
  unidadController.listarStock
);
router.get(
  '/unidades',
  requerirAlgunPermiso(['inventario.ver', 'ventas.crear', 'traslados.crear']),
  unidadController.listarUnidades
);
router.get(
  '/unidades/:serial',
  requerirAlgunPermiso(['inventario.ver', 'reportes.ver']),
  unidadController.consultarPorSerial
);
router.get(
  '/pendientes',
  requerirAlgunPermiso(['inventario.ver', 'inventario.identificar']),
  unidadController.listarPendientes
);
router.post(
  '/identificar',
  requerirPermiso('inventario.identificar'),
  unidadController.identificar
);

module.exports = router;
