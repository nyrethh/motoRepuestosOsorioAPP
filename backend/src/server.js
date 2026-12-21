const path = require('path');
const express = require('express');
const config = require('./config/environment');
const db = require('./database/db');
const { asegurarPermisosSistema } = require('./database/permisosBootstrap');
const { asegurarTablaCierres } = require('./database/cierresBootstrap');
const { manejadorErrores, rutaNoEncontrada } = require('./middleware/errores');
const { verificarToken } = require('./middleware/auth');
const { requerirPermiso, requerirAlgunPermiso } = require('./middleware/permisos');
const authRoutes = require('./routes/AuthRoutes');
const usuarioRoutes = require('./routes/UsuarioRoutes');
const rolRoutes = require('./routes/RolRoutes');
const ubicacionRoutes = require('./routes/UbicacionRoutes');
const clienteRoutes = require('./routes/ClienteRoutes');
const proveedorRoutes = require('./routes/ProveedorRoutes');
const categoriaRoutes = require('./routes/CategoriaRoutes');
const productoRoutes = require('./routes/ProductoRoutes');
const varianteRoutes = require('./routes/VarianteRoutes');
const compraRoutes = require('./routes/CompraRoutes');
const trasladoRoutes = require('./routes/TrasladoRoutes');
const ventaRoutes = require('./routes/VentaRoutes');
const pagoVentaRoutes = require('./routes/PagoVentaRoutes');
const pagoCompraRoutes = require('./routes/PagoCompraRoutes');
const unidadRoutes = require('./routes/UnidadRoutes');
const kardexRoutes = require('./routes/KardexRoutes');
const dashboardRoutes = require('./routes/DashboardRoutes');
const reporteRoutes = require('./routes/ReporteRoutes');
const cajaRoutes = require('./routes/CajaRoutes');
const auditoriaRoutes = require('./routes/AuditoriaRoutes');
const rolController = require('./controller/rolController');
const dashboardController = require('./controller/dashboardController');

const app = express();

// Middlewares globales y cabeceras básicas de seguridad
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

// Sincronizacipin  de permisos adicionales (una vez por cold start en local o Vercel)
let permisosBootstrapPromise = null;
function ejecutarBootstrapEsquema() {
  return Promise.all([asegurarPermisosSistema(), asegurarTablaCierres()]);
}
app.use('/api', async (req, res, next) => {
  if (!permisosBootstrapPromise) {
    permisosBootstrapPromise = ejecutarBootstrapEsquema().catch((err) => {
      console.error('[ERP] No se pudieron sincronizar permisos/esquema adicionales:', err.message);
      permisosBootstrapPromise = null;
    });
  }
  try {
    if (permisosBootstrapPromise) await permisosBootstrapPromise;
  } catch (_) {
    
  }
  next();
});

// Endpoint de salud para verificar servidor y conexión a PostgreSQL
app.get('/api/health', async (req, res, next) => {
  try {
    const infoDb = await db.verificarConexion();
    return res.json({
      ok: true,
      data: {
        servicio: 'ERP Moto Repuestos Osorio',
        entorno: config.nodeEnv,
        hora_servidor: infoDb.hora_servidor
      },
      mensaje: 'Servidor operativo'
    });
  } catch (err) {
    return next(err);
  }
});

// Rutas API por módulo
app.use('/api/auth', authRoutes);
app.use('/api/usuarios', usuarioRoutes);
app.use('/api/roles', rolRoutes);
app.get('/api/permisos', verificarToken, requerirAlgunPermiso(['roles.ver', 'usuarios.ver']), rolController.listarPermisos);
app.use('/api/ubicaciones', ubicacionRoutes);
app.use('/api/clientes', clienteRoutes);
app.use('/api/proveedores', proveedorRoutes);
app.use('/api/categorias', categoriaRoutes);
app.use('/api/productos', productoRoutes);
app.use('/api/variantes', varianteRoutes);
app.use('/api/compras', compraRoutes);
app.use('/api/traslados', trasladoRoutes);
app.use('/api/ventas', ventaRoutes);
app.use('/api/cxc', pagoVentaRoutes);
app.use('/api/cxp', pagoCompraRoutes);
app.use('/api/inventario', unidadRoutes);
app.use('/api/inventario', kardexRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/reportes', reporteRoutes);
app.use('/api/caja', cajaRoutes);
app.use('/api/auditoria', auditoriaRoutes);
app.get('/api/configuracion', verificarToken, dashboardController.obtenerConfiguracion);
app.put('/api/configuracion', verificarToken, requerirPermiso('roles.editar'), dashboardController.actualizarConfiguracion);

// Cualquier ruta /api/* no registrada responde 404 JSON
app.use('/api', rutaNoEncontrada);

// Frontend estático (SPA vanilla HTML/CSS/JS + Flowbite)
const frontendDir = path.resolve(__dirname, '../../frontend');
app.use(express.static(frontendDir));

app.get('*', (req, res) => {
  res.sendFile(path.join(frontendDir, 'index.html'));
});

// Manejador central de errores (incluye mapeo PL/pgSQL -> HTTP)
app.use(manejadorErrores);

function iniciar() {
  ejecutarBootstrapEsquema().catch((err) => {
    console.error('[ERP] No se pudieron sincronizar permisos/esquema adicionales:', err.message);
  });
  return app.listen(config.port, () => {
    console.log(`[ERP] Moto Repuestos Osorio escuchando en http://localhost:${config.port}`);
  });
}

if (require.main === module) {
  iniciar();
}

module.exports = { app, iniciar };
