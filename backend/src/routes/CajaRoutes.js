const express = require('express');
const cajaController = require('../controller/cajaController');
const { verificarToken } = require('../middleware/auth');
const { requerirPermiso, requerirAlgunPermiso } = require('../middleware/permisos');

const router = express.Router();

router.use(verificarToken);

router.get('/saldos', requerirPermiso('caja.ver'), cajaController.saldos);
router.get('/origen', requerirPermiso('caja.ver'), cajaController.origen);
router.get('/movimientos', requerirPermiso('caja.ver'), cajaController.listar);
router.get(
  '/ultima-tasa',
  requerirAlgunPermiso(['caja.ver', 'caja.operar', 'caja.trasladar']),
  cajaController.ultimasTasas
);

router.post(
  '/movimientos',
  (req, res, next) => {
    const tipo = String(req.body?.tipo || '').trim();
    const permiso = tipo === 'traslado_caja' ? 'caja.trasladar' : 'caja.operar';
    return requerirPermiso(permiso)(req, res, next);
  },
  cajaController.crear
);

router.post('/movimientos/:id/anular', requerirPermiso('caja.anular'), cajaController.anular);

router.get('/cierre-dia', requerirPermiso('caja.ver'), cajaController.cierreDia);
router.get('/cierres', requerirPermiso('caja.ver'), cajaController.listarCierres);
router.post('/cierres', requerirPermiso('caja.operar'), cajaController.registrarCierre);

module.exports = router;
