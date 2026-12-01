# PROMPT MAESTRO — ERP "Moto Repuestos Osorio" PARA EMPRESA DE MOTOS (KARDEX, SERIALES Y SUCURSALES)



---

## 1. ROL Y OBJETIVO

Actúa como un **desarrollador full-stack senior** especializado en sistemas ERP con Node.js. Tu tarea es construir **Moto Repuestos Osorio**, un ERP web profesional y moderno para una empresa de motos que controla entradas, salidas y **traslados entre el Depósito Principal y sus Sucursales**, con **control de unidades por serial**, completo y listo para producción.

El sistema debe cubrir el ciclo completo del negocio: **ventas (POS) con selección de moto por serial, cuentas por cobrar, compras y cuentas por pagar, traslados entre ubicaciones, inventario por ubicación con unidades serializadas, identificación de seriales pendientes, clientes, proveedores, usuarios y roles con permisos granulares, dashboard, reportes y auditoría**, en un entorno **multimoneda (USD / VES / COP / USDT)**.

La base de datos PostgreSQL **ya existe** (script `motos_erp_kardex.sql`: DDL + motor de inventario con funciones y triggers): debes consumirla **tal como está, sin rediseñarla**.

---

## 2. STACK TECNOLÓGICO OBLIGATORIO (NO SUSTITUIR)

| Capa | Tecnología |
|---|---|
| Backend | **Node.js (LTS) + Express** (CommonJS o ESM, consistente) |
| Base de datos | **PostgreSQL**, driver `pg` (Pool) |
| Frontend | **HTML5 + CSS3 + JavaScript vanilla (ES6+) + Flowbite** (CDN) |
| Autenticación | **JWT** (`jsonwebtoken`) + `bcrypt` para contraseñas |
| Estructura | Arquitectura por capas: Controller → Service → Repository |
| Estilo | CSS propio moderno (variables CSS, dark sidebar, acento lima `#d5f34b`) + componentes Flowbite |

Prohibido usar: React, Vue, Angular, TypeScript, ORMs (Sequelize/Prisma), librerías de UI distintas de Flowbite, o build tools (Webpack/Vite). El frontend se sirve como archivos estáticos desde Express.

---

## 3. ESTRUCTURA DEL PROYECTO Y CONVENCIÓN DE NOMBRES

```
erp-kiro-motos/
├── backend/
│   ├── src/
│   │   ├── config/
│   │   │   └── environment.js          # lee .env (PORT, DB_*, JWT_SECRET, JWT_EXPIRES)
│   │   ├── database/
│   │   │   ├── db.js                   # Pool de pg + helper query(text, params)
│   │   │   └── scripts/                # referencias SQL (motos_erp_kardex.sql y CRUD)
│   │   ├── middleware/
│   │   │   ├── auth.js                 # verificarToken: valida JWT y carga usuario+permisos
│   │   │   ├── permisos.js             # requerirPermiso('ventas.crear') → 403 si falla
│   │   │   ├── ubicacion.js            # ubicacionPorDefecto: resuelve la ubicación de operación del usuario
│   │   │   └── errores.js              # manejador central: mapea errores PL/pgSQL (P0001, CHECKs) a HTTP
│   │   ├── controller/                 # clienteController.js, ventaController.js, trasladoController.js, ...
│   │   ├── service/                    # clienteService.js, ventaService.js, trasladoService.js, ...
│   │   ├── repository/                 # clienteRepository.js, ventaRepository.js, trasladoRepository.js, ...
│   │   ├── routes/                     # ClienteRoutes.js, VentaRoutes.js, TrasladoRoutes.js, ...
│   │   ├── utils/                      # helpers (paginación, fechas, auditoría, numeración V-/C-/F-)
│   │   └── server.js                   # Express: middlewares, /api, estáticos, listen
│   ├── .env.example
│   └── package.json
├── frontend/                             # frontend estático servido por Express
│   ├── index.html                      # login + shell (sidebar, header, contenido)
│   ├── css/styles.css
│   └── js/
│       ├── api.js                      # cliente fetch con JWT y manejo de errores
│       ├── app.js                      # arranque, login/logout, router por hash
│       └── vistas/                     # dashboard.js, ventas.js, traslados.js, cxc.js, unidades.js, ...
├── README.md
└── .gitignore
```

**Convención de nombres por entidad (obligatoria, ejemplo con "cliente"):**

```
clienteController.js    → recibe req/res, valida entrada, responde JSON
clienteService.js       → lógica de negocio, transacciones, reglas
clienteRepository.js    → ÚNICO lugar con SQL: llama a las funciones PL/pgSQL
ClienteRoutes.js        → define las rutas y aplica middlewares de permiso
```

Una entidad = esos 4 archivos, siempre. Los archivos de rutas se nombran con la inicial en mayúscula (`ClienteRoutes.js`); controller, service y repository en minúscula (`clienteController.js`). Entidades del sistema: `cliente`, `proveedor`, `categoria`, `producto`, `variante`, `venta`, `compra`, `traslado`, `pagoVenta`, `pagoCompra`, `usuario`, `rol`, `auditoria`, `dashboard`, `reporte`, `ubicacion`, `unidad` (consulta de unidades por serial), `kardex` (consulta de movimientos).

---

## 4. BASE DE DATOS (EXISTENTE)

### 4.1 Modelo disponible (`motos_erp_kardex.sql`)

- **Seguridad:** `roles`, `permisos`, `roles_permisos`, `usuarios` (con `fk_ubicacion` opcional: la sucursal donde trabaja el operador).
- **Ubicaciones:** `ubicaciones` (id TEXT: `Deposito Principal`, `Sucursal 1`, `Sucursal 2`...). Es la referencia de **stock, ventas (origen), compras (destino) y traslados**.
- **Terceros:** `clientes`, `proveedores`.
- **Catálogo/Inventario:** `categoria_productos`, `productos` (PK `codigo` TEXT, campo `requiere_serial` TRUE/FALSE, precios base), `producto_variantes` (**cilindrada / color / anio_modelo**, código de barras, stock_minimo), `stock` (**por variante + ubicación**, CHECK `cantidad >= 0`), `unidades_motos` (una fila por moto física: serial único, ubicación, `vendida`), `historial_precios`.
- **Kardex (inmutable):** `movimientos` (tipo `compra/venta/traslado`, origen, destino, `seriales TEXT[]`, proveedor, nota, actor; PK `id_movimiento` TEXT auto-generada `MV-<uuid>`), `movimiento_unidades` (vínculo movimiento ↔ unidades).
- **Ventas/Cobranzas:** `ventas` (con `fk_ubicacion_origen`), `detalle_ventas` (con `serial` de la moto vendida, FK a `unidades_motos.serial`; para accesorios serial NULL y cantidad libre), `facturas`, `pagos_ventas`.
- **Compras/Pagos:** `compras` (con `fk_ubicacion_destino`), `detalle_compras` (con `seriales TEXT[]` de las unidades recibidas), `pagos_compras`.
- **Auditoría:** `auditoria` (JSONB datos_anteriores/datos_nuevos, respeta el CHECK según INSERT/UPDATE/DELETE).

### 4.2 Motor de inventario (triggers — NO duplicar su lógica)

La BD mantiene consistencia automáticamente. **La aplicación nunca escribe en `stock` ni en `unidades_motos`, y nunca inserta movimientos de compra/venta:**

- Al insertar una fila en `detalle_compras` → el trigger genera el movimiento de **entrada** y crea las unidades con su serial en la ubicación destino.
- Al insertar una fila en `detalle_ventas` → el trigger genera el movimiento de **salida**, marca la unidad como vendida y la saca del inventario disponible.
- Los **traslados** son la única escritura directa de la app en `movimientos` (INSERT con origen, destino y seriales); los triggers mueven stock y unidades.
- El kardex es **inmutable** (trigger que rechaza UPDATE/DELETE). Bloqueos `FOR UPDATE` en orden alfabético de ubicación evitan condiciones de carrera.
- Funciones disponibles: `fn_identificar_unidades_pendientes(fk_variante, ubicacion, seriales[])` (asigna seriales a unidades sin identificar), `fn_generar_unidades_pendientes()` (backfill único de migración — no exponer en la app).

Los **Repository deben invocar las funciones PL/pgSQL** (CRUD `_listado/_agregar/_modificar` siguiendo el patrón del DDL; y las `fn_*` del motor). Ejemplo:

```js
// productoRepository.js
const db = require('../database/db');

async function listar() {
  const { rows } = await db.query('SELECT * FROM productos_listado()');
  return rows;
}
async function crear(p) {
  const { rows } = await db.query(
    'SELECT productos_agregar($1,$2,$3,$4,$5,$6,$7,$8) AS codigo',
    [p.codigo, p.nombre, p.descripcion, p.fk_categoria, p.fk_proveedor,
     p.requiere_serial, p.precio_compra_base, p.precio_venta_base]
  );
  return rows[0].codigo;
}

// trasladoRepository.js — la única escritura directa en movimientos
async function registrar(t, cliente) {
  const { rows } = await cliente.query(
    `INSERT INTO movimientos (tipo, fk_variante, cantidad, origen, destino, seriales, nota, actor)
     VALUES ('traslado', $1, $2, $3, $4, $5, $6, $7) RETURNING id_movimiento, fecha`,
    [t.fk_variante, t.cantidad, t.origen, t.destino, t.seriales, t.nota, t.actor]
  );
  return rows[0];
}
```

Para transacciones complejas (venta + detalles + factura + pago) usa un **cliente dedicado del pool** con `BEGIN / COMMIT / ROLLBACK`, insertando en las tablas cabecera/detalle (el kardex lo generan los triggers) y llamando funciones CRUD donde existan.

### 4.3 Mapeo de errores de la BD a HTTP (obligatorio)

| Error PL/pgSQL | HTTP | Condición |
|---|---|---|
| `Alguna moto ya no está disponible en tu ubicación...` | **409** | Venta/traslado de una moto vendida o en otra ubicación |
| `Debes indicar un serial por cada moto.` | **400** | Detalle de compra/venta sin seriales |
| `Los seriales deben ser válidos y distintos.` | **400** | Seriales duplicados o mal formateados |
| CHECK `stock_cantidad_check` | **409** | Stock insuficiente (accesorios) |
| `El historial de inventario (kardex) es inmutable` | **500** | Intento de UPDATE/DELETE en movimientos (no debe ocurrir nunca) |
| `Indica seriales válidos y distintos.` / `La cantidad supera las unidades pendientes...` | **400** | Identificación de pendientes |

Captura el `code`/`message` del error de `pg` en `errores.js`, mapea a la tabla anterior y propaga el mensaje en español.

### 4.4 Borrado lógico

Nunca hagas `DELETE` físico de registros con dependencias (clientes, productos, usuarios, roles, ubicaciones). Usa el cambio de estado (`estado_xxx = 'I'`, activo = `'A'`) mediante la función `_modificar` correspondiente. `DELETE` queda reservado para tablas hijas de la propia operación. **Bajo ninguna circunstancia se hace UPDATE o DELETE sobre `movimientos`** (kardex inmutable) ni UPDATE directo sobre `stock`/`unidades_motos`.

---

## 5. AUTENTICACIÓN (JWT)

1. `POST /api/auth/login` recibe `{ usuario, contrasena }`.
2. El service busca el usuario por nombre de usuario con estado `'A'`, compara con `bcrypt.compare`.
3. Emite un JWT firmado (`JWT_SECRET` desde `.env`) con payload: `{ id_usuario, usuario, nombre, rol, fk_ubicacion, permisos: ['ventas.ver', ...] }` y expiración configurable (`JWT_EXPIRES`, sugerido 8h). **Incluir `fk_ubicacion` en el JWT**: define la ubicación por defecto de sus operaciones.
4. Login exitoso actualiza `ultimo_acceso` del usuario.
5. Middleware `verificarToken`: lee `Authorization: Bearer <token>`, valida, inyecta `req.usuario` (con permisos y ubicación) o responde `401`.
6. Login fallido responde `401` con mensaje genérico ("Credenciales inválidas") — nunca indiques si falló el usuario o la contraseña. Usuario inactivo → `403` con "Cuenta desactivada".
7. `POST /api/auth/logout` (front borra el token) y `GET /api/auth/perfil` para refrescar datos, permisos y ubicación del usuario logueado.
8. Contraseñas: hash `bcrypt` con 10 rounds. Al crear/editar usuario, hashear antes de llamar a `usuarios_agregar/modificar`. Si en un `modificar` la contraseña llega vacía, conservar la actual.

---

## 6. PERMISOS GRANULARES (RBAC con checks) — REQUERIMIENTO CLAVE

### 6.1 Catálogo de permisos: formato `modulo.accion`

Poblar la tabla `permisos` con exactamente estos nombres:

| Módulo | Permisos |
|---|---|
| `dashboard` | `dashboard.ver` |
| `usuarios` | `usuarios.ver`, `usuarios.crear`, `usuarios.editar`, `usuarios.eliminar` |
| `roles` | `roles.ver`, `roles.crear`, `roles.editar`, `roles.eliminar` |
| `clientes` | `clientes.ver`, `clientes.crear`, `clientes.editar`, `clientes.eliminar` |
| `proveedores` | `proveedores.ver`, `proveedores.crear`, `proveedores.editar`, `proveedores.eliminar` |
| `catalogo` | `catalogo.ver`, `catalogo.crear`, `catalogo.editar`, `catalogo.eliminar` (categorías, productos y variantes) |
| `inventario` | `inventario.ver`, `inventario.identificar`, `inventario.eliminar` (stock por ubicación, unidades, kardex, variantes) |
| `traslados` | `traslados.ver`, `traslados.crear` (traslados depósito ↔ sucursales) |
| `ventas` | `ventas.ver`, `ventas.crear`, `ventas.anular` |
| `cxc` | `cxc.ver`, `cxc.cobrar` (cuentas por cobrar y pagos_ventas) |
| `compras` | `compras.ver`, `compras.crear`, `compras.anular` |
| `cxp` | `cxp.ver`, `cxp.cobrar` (cuentas por pagar y pagos_compras) |
| `reportes` | `reportes.ver` |
| `auditoria` | `auditoria.ver` |

### 6.2 Pantalla de Roles con checks (la pieza central)

La pantalla **Roles** tiene:

- Lista de roles con nombre, descripción, cantidad de permisos, usuarios asignados y estado.
- Formulario crear/editar rol: nombre, descripción, estado, y una **matriz de checkboxes por módulo y acción** (un check por permiso: `ventas.ver`, `ventas.crear`, `ventas.anular`, `traslados.crear`, `cxc.cobrar`...). Con "check all" por módulo.
- Al guardar: transacción que sincroniza `roles_permisos` (borra las parejas desmarcadas con `roles_permisos_eliminar`, inserta las nuevas con `roles_permisos_agregar`).

La pantalla **Usuarios** incluye, además de sus datos, selección de **rol** y de **ubicación** (obligatoria para operadores de sucursal, opcional para administradores), y un **panel de solo lectura con los checks del rol elegido** para que el admin vea exactamente qué podrá hacer el usuario antes de guardar.

### 6.3 Aplicación de permisos en runtime (doble barrera)

1. **Backend:** middleware `requerirPermiso('cxc.cobrar')` en cada ruta sensible. Sin permiso → `403 { ok:false, mensaje:'No tiene permiso para esta acción' }`.
2. **Frontend:** el menú lateral se construye según los permisos del JWT (módulo sin `*.ver` no aparece; botones de acción sin permiso no se renderizan). El front oculta, el backend es la autoridad real.

### 6.4 Escenarios de aceptación obligatorios

> **El cobrador:** la admin quiere que un empleado **solo cobre cuentas por cobrar** y no haga nada más. Crear el rol **"Cobrador"** marcando únicamente `cxc.ver` y `cxc.cobrar`; crear el usuario y asignarle ese rol. Al iniciar sesión: ve solo "Cuentas por cobrar" en el menú, lista facturas pendientes y registra pagos; si intenta cualquier otro endpoint (p. ej. `GET /api/productos`) recibe `403`. **Test de aceptación del proyecto.**

> **El almacenista de sucursal:** rol "Almacenista" con `inventario.ver`, `inventario.identificar`, `traslados.ver`, `traslados.crear`, `catalogo.ver`. Solo ve Inventario, Traslados y Catálogo (consulta); puede recibir motos del depósito (registrar traslados con destino su sucursal) e identificar seriales pendientes; `POST /api/ventas` le responde `403`. **Test de aceptación del proyecto.**

---

## 7. MÓDULOS FUNCIONALES

### 7.1 Dashboard (`dashboard.ver`)
- Métricas: ventas del día/mes (monto base USD), cuentas por cobrar pendientes, cuentas por pagar pendientes, **motos en stock por ubicación**, variantes con stock bajo (total global `stock <= stock_minimo`), **unidades pendientes de identificar** (sin serial).
- Últimas 5 ventas y top 5 motos/productos más vendidos del mes (desde `detalle_ventas` + `ventas`).

### 7.2 Ventas / POS (`ventas.*`)
- Pantalla de venta: **ubicación de origen** (autocompletada con la del usuario logueado; un usuario con `fk_ubicacion` fija no puede vender desde otra; admin puede elegir cualquiera), búsqueda de producto por nombre/código (y código de barras en accesorios).
- **Dos modos de línea según `requiere_serial`:**
  - **Moto:** seleccionar variante (cilindrada/color/año) → la app lista las **unidades disponibles en la ubicación de origen** (`unidades_motos` no vendidas ahí) y se elige por serial; cada línea = 1 unidad (cantidad fija 1).
  - **Accesorio/repuesto:** cantidad editable, validada contra `stock` de esa variante+ubicación.
- Cliente (obligatorio si es crédito, recomendado siempre), tipo de pago **contado o crédito**, moneda, descuento e impuesto. Totales en moneda base (USD).
- Al guardar (transacción con cliente dedicado): genera `numero_venta` secuencial (`V-000001`), inserta `venta` (con `fk_ubicacion_origen`) + `detalle_ventas` (serial por moto), genera `factura` con `numero_factura` (`F-000001`). **El kardex de salida, el descuento de stock y el marcado de unidades vendidas lo hacen los triggers de la BD automáticamente.**
- Si es **contado**: registra el `pagos_ventas` inicial y la factura queda `pagada`. Si es **crédito**: la factura queda `pendiente` y pasa a CxC.
- **Anular venta** (`ventas.anular`): transacción que marca venta y factura `anulada`. **IMPORTANTE — diseño kardex inmutable: la anulación NO revierte stock ni unidades** (los triggers lo impiden); es una anulación comercial/financiera. Documentar en pantalla de confirmación: "La anulación no repone inventario; gestione la reposición mediante compra o ajuste operativo" y en el README. No se puede anular dos veces ni modificar una venta.
- Historial de ventas con filtros (fecha, cliente, ubicación, estado) y vista de detalle con líneas, **seriales de las motos vendidas**, pagos y saldos.

### 7.3 Cuentas por Cobrar (`cxc.*`)
- Lista de facturas `pendientes` con: cliente, fecha, total, abonado (SUM de `pagos_ventas.monto_base`), saldo y antigüedad (días).
- **Registrar pago / cobro** (`cxc.cobrar`): modal con factura, monto recibido, **moneda (USD/VES/COP/USDT)**, método de pago (efectivo, zelle, pago_movil, transferencia_ves, bancolombia, nequi, binance_usdt, tarjeta), **tasa de cambio**, referencia (obligatoria para métodos electrónicos), titular origen y notas.
- Reglas: no aceptar pagos mayores al saldo; al llegar a saldo cero la factura pasa a `pagada`; el pago inserta en `pagos_ventas` con el usuario logueado.
- Estado de cuenta por cliente (todas sus facturas y pagos).

### 7.4 Compras y Cuentas por Pagar (`compras.*`, `cxp.*`)
- Registro de compra a proveedor: **ubicación destino** (a qué depósito/sucursal llegan las motos), líneas por variante con costo unitario; para motos se **ingresan los seriales recibidos** (uno por unidad, textarea/lista; el front los normaliza a MAYÚSCULAS y sin espacios). Al guardar (transacción): genera `numero_compra` (`C-000001`), inserta `compras` + `detalle_compras` (con `seriales`). **Las unidades quedan registradas y el stock sumado automáticamente por los triggers.**
- Actualizar precio de compra del producto registrando `historial_precios` si el costo cambió.
- Tipo de pago `contado` (paga inmediato con `pagos_compras`) o `credito` (genera CxP).
- **Anular compra** (`compras.anular`): marca la compra `anulada` (anulación comercial; **no descuenta stock**, kardex inmutable — misma política que ventas, documentarla).
- **CxP** (`cxp.ver`, `cxp.cobrar`): espejo de CxC sobre `pagos_compras`: pendientes, saldo, registrar pago con la misma lógica multimoneda.

### 7.5 Traslados entre ubicaciones (`traslados.*`) — MÓDULO NUEVO, CLAVE DEL NEGOCIO
- **Registrar traslado** (`traslados.crear`): formulario con **origen** y **destino** (distintos; el depósito y las sucursales), producto/variante:
  - **Moto:** selector múltiple de **seriales disponibles en el origen** (unidades no vendidas en esa ubicación); cantidad = número de seriales.
  - **Accesorio:** cantidad validada contra `stock` de variante+origen.
  - Nota obligatoria (motivo del traslado) y actor = usuario logueado.
- Al guardar: único INSERT directo de la app en `movimientos` (tipo `'traslado'`); **la BD mueve el stock y reubica las unidades sola**. Restricción por defecto: un usuario con `fk_ubicacion` solo puede trasladar **desde** su ubicación (origen fijo); el admin puede elegir cualquier par.
- **Consulta de traslados** (`traslados.ver`): historial de traslados con origen, destino, seriales, nota, actor y fecha. El kardex completo (compras/ventas/traslados) es de solo lectura.

### 7.6 Catálogo, Inventario y Unidades
- **Categorías, productos y variantes** (`catalogo.*`): CRUD con sus funciones PL/pgSQL; producto requiere categoría, proveedor, código único y el flag **`requiere_serial`** (motos TRUE / accesorios FALSE) que condiciona todo el POS; precios base de compra/venta. Variante: **cilindrada, color, año-modelo**, código de barras único y stock mínimo. Al crear una variante la BD abre sus filas de stock en todas las ubicaciones (trigger) — documentar que el stock inicial se carga por **compra o importación**, no editando `stock`.
- **Stock por ubicación** (`inventario.ver`): matriz variante × ubicación con totales; filtro por ubicación; resaltado de stock bajo (total `<= stock_minimo`).
- **Unidades / seriales** (`inventario.ver`): buscador de motos por serial con su ubicación actual, estado (disponible/vendida) e historial (todos sus `movimiento_unidades`); listado de unidades disponibles por ubicación.
- **Identificación de seriales pendientes** (`inventario.identificar`): pantalla para unidades sin serial (compradas/importadas sin identificar): elegir variante + ubicación, ingresar seriales y llamar a `fn_identificar_unidades_pendientes`; mostrar el conteo de pendientes y validar seriales únicos y en mayúsculas en el front.
- **Kardex** (`inventario.ver`): consulta de `movimientos` con filtros por tipo (compra/venta/traslado), variante, ubicación (origen/destino) y rango de fecha; **siempre de solo lectura**; vista de detalle con las unidades vinculadas.
- **Cambios de precio:** si cambia precio de compra o venta de un producto, insertar fila en `historial_precios` con valores anterior/nuevo y usuario.
- Movimientos de inventario con filtros por variante, tipo y fecha.

### 7.7 Clientes y Proveedores
CRUD completo con validaciones: documento único, tipos `DNI/RUC/Cedula/Pasaporte`, estados A/I. Cliente usado en ventas solo si está activo. Historial de compras por cliente (con seriales de las motos que adquirió).

### 7.8 Usuarios, Roles y Ubicaciones
- CRUD de usuarios (rol obligatorio, **ubicación opcional (admin) u obligatoria para operadores de sucursal**, contraseñas hasheadas, estado A/I, `ultimo_acceso` visible).
- CRUD de roles **con la matriz de checks** descrita en 6.2.
- **Ubicaciones:** pantalla de administración (solo roles con `usuarios.*` o permiso dedicado del admin): crear/editar ubicaciones; al crear una, la BD abre sus filas de stock automáticamente (trigger). No se permite inactivar una ubicación con stock > 0.
- No permitir desactivar/eliminar el propio usuario logueado ni el último usuario con `roles.eliminar`.

### 7.9 Auditoría (`auditoria.ver`)
- Pantalla de consulta con filtros por tabla, operación, usuario y rango de fecha.
- Escritura: un helper `auditoriaHelper.registrar(tabla, operacion, idRegistro, datosAnteriores, datosNuevos, idUsuario, ip)` invocado desde los Service en cada INSERT/UPDATE/DELETE relevante (respeta el CHECK de la tabla: INSERT→solo nuevos, DELETE→solo anteriores, UPDATE→ambos). Los datos van como JSONB. Incluir en la auditoría los eventos de negocio (ventas, compras, traslados, pagos, anulaciones).

### 7.10 Reportes (`reportes.ver`)
- Ventas por período (día/mes), por usuario y **por ubicación**.
- Cobranzas por método de pago y moneda.
- Motos más vendidas (por unidades y monto) y rentabilidad (venta − costo).
- Valor del inventario (stock × precio de compra) **por ubicación y total**.
- Historial de una moto: todos sus movimientos por serial (compra, traslados, venta).

---

## 8. REGLAS DE NEGOCIO Y VALIDACIONES (resumen obligatorio)

1. Stock o unidad no disponible → error `409` (moto vendida o en otra ubicación) / `409` (stock insuficiente en accesorios), sin crear la venta (rollback total). La BD es la autoridad final: si un trigger rechaza, la transacción se revierte completa.
2. **Motos: una línea de detalle por unidad, cantidad = 1, serial obligatorio y único globalmente.** Accesorios: serial NULL, cantidad ≥ 1.
3. **Seriales siempre en MAYÚSCULAS y sin espacios** (normalizar en el front antes de enviar).
4. Pago mayor al saldo → `400`.
5. Referencia de pago obligatoria para métodos electrónicos, opcional para efectivo; única por método (`uq_pago_venta_ref`).
6. Montos en 2 decimales; tasa de cambio en 4 decimales.
7. Entidades activas (`estado = 'A'`) para operar; inactivas solo en consultas históricas.
8. **La app nunca UPDATE/DELETE `movimientos`, nunca UPDATE directo de `stock` ni de `unidades_motos`.** La única escritura en `movimientos` es el INSERT de traslados; compras y ventas escriben sus cabeceras/detalles y el kardex lo generan los triggers.
9. Toda operación financiera registra el usuario logueado (`fk_usuario` del JWT, nunca del body). El actor de los traslados es el login del usuario del JWT.
10. Nunca se modifica una venta/compra; solo se anula (anulación comercial; no revierte kardex).
11. La ubicación de operación sale del usuario: ventas → origen = su `fk_ubicacion`; traslados → origen = su `fk_ubicacion` (salvo admin).

---

## 9. LÓGICA MULTIMONEDA (USD / VES / COP / USDT)

- La **moneda base de todo el sistema es debe ser configurable desde el modulo de configuracion**: `ventas.total_base`, `facturas.total_base`, `pagos.monto_base` están en USD.
- En cada pago, el usuario elige moneda, método y **tasa de cambio** (unidades de la moneda elegida por 1 USD; para USD la tasa es 1).
- Conversión: `monto_base = ROUND(monto_recibido / tasa_cambio, 2)`. Ejemplo: el cliente paga 3.600 VES con tasa 36,0000 → `monto_base = 100,00 USD`. Para pagos en USD la tasa es siempre 1.
- El formulario de pago autocompleta la tasa con la **última tasa usada** para esa moneda (consulta el último `pagos_ventas`/`pagos_compras` de esa moneda) y el usuario puede editarla.
- Saldos, reportes y métricas siempre en USD (base); los listados de pagos muestran moneda original + monto recibido + tasa + equivalente base.

---

## 10. API REST (formato y rutas principales)

Prefijo `/api`. Todas las rutas (salvo `/auth/login`) requieren JWT y el permiso indicado.

```
POST   /api/auth/login                     (público)
GET    /api/auth/perfil
GET    /api/dashboard/resumen              dashboard.ver

GET/POST        /api/usuarios              usuarios.ver / usuarios.crear
GET/PUT/DELETE  /api/usuarios/:id          usuarios.ver / editar / eliminar

GET/POST        /api/roles                 roles.ver / crear
GET/PUT/DELETE  /api/roles/:id             roles.ver / editar / eliminar
GET             /api/permisos              roles.ver (para pintar la matriz de checks)

GET/POST        /api/ubicaciones           usuarios.ver (admin) / crear
GET/PUT         /api/ubicaciones/:id       usuarios.ver / editar

CRUD análogo para: /api/clientes, /api/proveedores, /api/categorias, /api/productos

GET/POST        /api/variantes             inventario.ver / catalogo.crear
GET             /api/inventario/stock      inventario.ver (matriz variante × ubicación)
GET             /api/inventario/unidades   inventario.ver (disponibles por serial/ubicación)
GET             /api/inventario/unidades/:serial  inventario.ver (historial de la moto)
POST            /api/inventario/identificar inventario.identificar (fn_identificar_unidades_pendientes)
GET             /api/inventario/movimientos inventario.ver (kardex, solo lectura)

GET/POST        /api/traslados             traslados.ver / traslados.crear

GET/POST        /api/ventas                ventas.ver / crear
GET             /api/ventas/:id            ventas.ver
POST            /api/ventas/:id/anular     ventas.anular

GET             /api/cxc                   cxc.ver        (facturas pendientes + saldos)
POST            /api/cxc/:idFactura/pagos  cxc.cobrar

GET/POST        /api/compras               compras.ver / crear
POST            /api/compras/:id/anular    compras.anular
GET             /api/cxp                   cxp.ver
POST            /api/cxp/:idCompra/pagos   cxp.cobrar

GET             /api/reportes/...          reportes.ver
GET             /api/auditoria             auditoria.ver
```

**Formato de respuesta uniforme:**

```json
{ "ok": true,  "data": [...], "mensaje": "..." }
{ "ok": false, "mensaje": "descripción del error", "detalles": { } }
```

Códigos: 200 OK, 201 creado, 400 validación, 401 no autenticado, 403 sin permiso/usuario inactivo, 404 no existe, 409 conflicto de negocio (stock, moto no disponible, duplicados), 500 error interno (mensaje genérico, detalle solo en consola/log).

---

## 11. FRONTEND (HTML5 + FLOWBITE + CSS3)

- **SPA ligera sin frameworks:** un `index.html` con login y shell (sidebar + header + `<main>`), enrutado por hash (`#/ventas`, `#/traslados`, `#/cxc`, ...). Las vistas renderizan en `<main>` desde `js/vistas/*.js`.
- **Flowbite vía CDN** (CSS + JS) para modales, tabs, dropdowns, toasts, tablas con búsqueda/paginación; `api.js` centraliza `fetch` añadiendo el JWT y gestionando 401 (redirigir a login) y 403 (toast "Sin permiso").
- **Diseño existente (OBLIGATORIO, no rediseñar):** el sistema ya está construido con los archivos app.js, index.html, serial-picker.js y styles.css que se entregan como referencia. Debe mantenerse exactamente ese diseño, esa estructura de código y esas clases/IDs, sin cambiar la paleta, la tipografía, los componentes ni el flujo de render (SPA vanilla JS, sin frameworks). Solo se permite añadir funcionalidad nueva reutilizando los patrones existentes (render(), content(), updateRows(), openForm(), toolbar(), eventTable(), helpers esc/L/P/money/num/date).

    Identidad visual real: sidebar oscura verde #153b32 (texto #d5e1da, ancho 238px) con logo "n" en cuadrado lima #d9edb3 + "nexo" y subtítulo "INVENTARIO CONECTADO". Área de trabajo clara con fondo #f5f6f2, tarjetas blancas .panel / .stat (métricas en grid .stats, la primera destacada en verde --green: #205c46), tipografía del sistema (system-ui, -apple-system, Segoe UI, sans-serif — no Inter), variables CSS de :root (--ink, --muted, --green, --lime, --line, --bg).
    Estados hover/focus existentes (nav hover #214c3f, activo con fondo lima #d9edb3; input:focus borde #60926e; outline-offset: 4px) y prefers-reduced-motion: reduce respetado (sin transiciones en el aside). Todo el texto de la UI en español.

    Menú lateral generado dinámicamente según los permisos del usuario (canView() + JWT de sesión), con grupos colapsables (.nav-group, chevron ▾): Ventas y cobros (Ventas, Cuentas por cobrar), Compras y pagos (Compras, Cuentas por pagar), Inventario (Inventario, Traslados, Productos, Seriales), Contactos (Clientes, Proveedores), Administración (Reportes, Usuarios).
    La caja de usuario del sidebar (.userbox, con avatar de inicial) muestra el nombre y debajo su ubicación (o "Administrador" si es admin); el header tiene breadcrumb "Mi negocio / {sección}" con botón "↻ Actualizar".
    UX específica de seriales (NexoSerialPicker): buscador combobox accesible (role="combobox", navegación con flechas, aria-expanded/aria-activedescendant, Enter selecciona, Escape cierra) con normalización de búsqueda (sin acentos, trim); las motos/productos elegidos aparecen como chips seleccionados (.serial-selected) con botón "Quitar" y feedback aria-live; en compras, los campos de serial se generan dinámicamente (updateSerialFields()) con clase .codigo en text-transform: uppercase; en ventas y traslados solo se ofrecen las motos disponibles en el origen elegido, y la cantidad se calcula automáticamente de la selección.
    Feedback: toast único fijo (#toast, 4 segundos) para éxito/error en toda operación, confirm() antes de anular cuentas pendientes, botones deshabilitados (cursor: wait) durante el envío y clase .refreshing para estados de carga; tablas con fila vacía informativa (.empty) y exportación a CSV (exportCSV()).
    Responsive completo con los breakpoints existentes: ≤1150px sidebar de 210px y grids reducidos; ≤900px menú lateral tipo drawer (translateX + overlay .mobile-shade, atributo inert, Escape para cerrar, header sticky); ≤600px tablas convertidas en tarjetas (table[data-mobile-ready] con td[data-label]::before) y formularios a una columna.

---

## 12. README E INSTALACIÓN (entregable obligatorio)

`README.md` en español con: descripción de KIRO Motos, stack, requisitos (Node LTS, PostgreSQL 13+), pasos: crear BD, ejecutar `motos_erp_kardex.sql` y el script de funciones CRUD, configurar `.env` (ejemplo incluido), `npm install`, `npm run dev` / `npm start`, usuario admin inicial (ver abajo) y guía rápida de uso por módulo. **Incluir la explicación de las decisiones documentadas: kardex inmutable, anulación sin reversión de stock, flujo de traslados e identificación de seriales pendientes.**

`.env.example`:

```
PORT=3000
DB_HOST=localhost
DB_PORT=5432
DB_NAME=kiro_motos
DB_USER=postgres
DB_PASSWORD=
JWT_SECRET=cambia-esto-por-un-secreto-largo
JWT_EXPIRES=8h
```

**Bootstrap mínimo (`seed.sql`):** carga del catálogo de permisos (sección 6.1), las ubicaciones (`Deposito Principal`, `Sucursal 1`, `Sucursal 2`), las categorías demo (`Motos`, `Accesorios`, `Repuestos`), los roles demo **Administrador** (todos los permisos), **Vendedor** (dashboard.ver, ventas.ver/crear, clientes.ver/crear, cxc.ver), **Cobrador** (cxc.ver, cxc.cobrar) y **Almacenista** (inventario.ver, inventario.identificar, traslados.ver/crear, catalogo.ver), y un usuario `admin / admin123` (hash bcrypt generado, sin ubicación). Cambiar esa contraseña es el primer paso del manual.

---

## 13. CRITERIOS DE ACEPTACIÓN

- [ ] Login JWT funciona; usuario inactivo no entra; contraseñas con bcrypt.
- [ ] Con rol Cobrador (`cxc.ver` + `cxc.cobrar`) el menú muestra solo Cuentas por Cobrar y `GET /api/productos` responde 403.
- [ ] Con rol Almacenista solo se ven Inventario/Traslados/Catálogo; `POST /api/ventas` responde 403; puede registrar un traslado y la moto cambia de ubicación.
- [ ] Venta de moto no disponible (vendida o en otra ubicación) rechazada con 409 y rollback total; venta de accesorio con stock insuficiente rechazada con 409.
- [ ] Venta al crédito genera factura pendiente; abonos multimoneda reducen saldo; saldo cero → factura pagada.
- [ ] Compra de motos con seriales registra las unidades y suma stock automáticamente; compra de moto sin seriales es rechazada.
- [ ] Traslado depósito → sucursal mueve stock y la unidad cambia de ubicación; traslado a la misma ubicación es rechazado.
- [ ] El kardex (`movimientos`) queda poblado por compras, ventas y traslados sin que la app lo escriba (salvo traslados) y no permite UPDATE/DELETE.
- [ ] Anulación de venta/compra cambia estados comerciales sin romper el kardex (política documentada).
- [ ] Identificación de seriales pendientes funciona vía `fn_identificar_unidades_pendientes`.
- [ ] Cambio de precio de compra/venta deja registro en `historial_precios`.
- [ ] Matriz de checks de permisos guarda y sincroniza `roles_permisos` correctamente.
- [ ] Todas las entidades usan los 4 archivos de la convención (controller/service/repository/routes).
- [ ] Los Repository son el único punto de acceso a la BD (funciones PL/pgSQL + SQL puntual solo donde no exista función).
- [ ] Auditoría registra operaciones con datos anteriores/nuevos y usuario.
- [ ] UI responsive en español con Flowbite, sin texto en inglés.

---

## 14. ORDEN DE IMPLEMENTACIÓN SUGERIDO

1. Esqueleto Express + Pool + .env + manejo de errores (incluido el mapeo de errores PL/pgSQL de 4.3).
2. Auth (login JWT) + middleware de permisos + middleware de ubicación + seed de permisos/roles/ubicaciones/admin.
3. Usuarios y roles (con matriz de checks) — valida el escenario del cobrador.
4. Catálogo: categorías, proveedores, productos (con `requiere_serial`), variantes (cilindrada/color/año).
5. Compras (con ingreso de seriales) — valida que las unidades queden registradas por los triggers.
6. Traslados — valida el movimiento de unidades y stock entre ubicaciones.
7. Ventas/POS (selección de moto por serial) con transacción completa y facturación.
8. CxC y pagos multimoneda; CxP espejo.
9. Inventario: stock por ubicación, unidades/seriales, identificación de pendientes, kardex de solo lectura.
10. Dashboard, reportes y auditoría.
11. README, pulido de UI y pruebas del checklist.

---

**Entrega el proyecto completo, funcional y con todos los archivos creados. Ante cualquier decisión no cubierta por este documento, elige la opción más simple y estándar, y documéntala en el README. Recuerda: la base de datos es la autoridad del inventario — nunca dupliques en Node.js la lógica de stock, seriales ni kardex que ya viven en los triggers.**
