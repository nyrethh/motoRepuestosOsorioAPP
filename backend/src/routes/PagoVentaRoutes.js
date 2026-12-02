const express = require('express');
const pagoVentaController = require('../controller/pagoVentaController');
const { verificarToken } = require('../middleware/auth');
const { requerirPermiso } = require('../middleware/permisos');

const router = express.Router();

router.use(verificarToken);

router.get('/', requerirPermiso('cxc.ver'), pagoVentaController.listar);
router.get('/ultima-tasa', requerirPermiso('cxc.ver'), pagoVentaController.ultimasTasas);
router.get('/clientes/:idCliente', requerirPermiso('cxc.ver'), pagoVentaController.estadoCuentaCliente);
router.get('/:idFactura', requerirPermiso('cxc.ver'), pagoVentaController.obtener);
router.post('/:idFactura/pagos', requerirPermiso('cxc.cobrar'), pagoVentaController.registrarPago);

module.exports = router;
