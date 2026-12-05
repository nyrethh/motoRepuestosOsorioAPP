const express = require('express');
const pagoCompraController = require('../controller/pagoCompraController');
const { verificarToken } = require('../middleware/auth');
const { requerirPermiso, requerirAlgunPermiso } = require('../middleware/permisos');

const router = express.Router();

router.use(verificarToken);

router.get('/', requerirPermiso('cxp.ver'), pagoCompraController.listar);
router.get('/ultima-tasa', requerirAlgunPermiso(['cxp.ver', 'compras.crear']), pagoCompraController.ultimasTasas);
router.get('/proveedores/:idProveedor', requerirPermiso('cxp.ver'), pagoCompraController.estadoCuentaProveedor);
router.get('/:idCompra', requerirPermiso('cxp.ver'), pagoCompraController.obtener);
router.post('/:idCompra/pagos', requerirPermiso('cxp.cobrar'), pagoCompraController.registrarPago);

module.exports = router;
