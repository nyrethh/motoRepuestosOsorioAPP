# ERP Moto Repuestos Osorio (Kardex, Seriales y Sucursales)

Sistema ERP web completo para la gestión integral de una empresa de motos, repuestos y accesorios con control de **entradas, salidas y traslados entre el Depósito Principal y sus Sucursales**, trazabilidad individual por **serial de moto**, **kardex inmutable**, **multimoneda (USD / VES / COP / USDT)** y **permisos granulares (RBAC)**.

---

## 1. Stack tecnológico

| Capa | Tecnología |
|---|---|
| Backend | Node.js (LTS) + Express (CommonJS) |
| Base de datos | PostgreSQL 13+, driver `pg` (Pool) + funciones/triggers PL/pgSQL |
| Seguridad | JWT (`jsonwebtoken`) + contraseñas con `bcrypt` (10 rounds) |
| Frontend | HTML5 + CSS3 + JavaScript vanilla (ES6+) + Flowbite (CDN) |
| Arquitectura | 4 capas por entidad: `Controller → Service → Repository` + `Routes` |

---

## 2. Requisitos previos

- **Node.js** LTS (v18 o superior)
- **PostgreSQL** 13 o superior (`gen_random_uuid()` nativo)

---

## 3. Instalación y puesta en marcha

### 3.1 Crear la base de datos y cargar scripts SQL

Ejecuta los scripts en este orden exacto dentro de tu base de datos PostgreSQL (por ejemplo `kiro_motos`):

1. `backend/src/database/motos_erp_kardex.sql` — Esquema (tablas, ENUMs, constraints).
2. `backend/src/database/funcionTrigger.sql` — Motor automático de inventario (triggers y funciones de seriales).
3. `backend/src/database/motos_erp_crud_public.sql` — Funciones PL/pgSQL CRUD (`_listado`, `_agregar`, `_modificar`, `_eliminar`).
4. `backend/src/database/seed.sql` — Catálogo de 38 permisos, ubicaciones iniciales, categorías demo, roles demo y usuario administrador inicial.

### 3.2 Configurar variables de entorno

Copia `backend/.env.example` a `backend/.env` y completa tus credenciales:

```env
PORT=3000
DB_HOST=localhost
DB_PORT=5432
DB_NAME=kiro_motos
DB_USER=postgres
DB_PASSWORD=tu_clave_postgres
JWT_SECRET=cambia-esto-por-un-secreto-largo-y-seguro
JWT_EXPIRES=8h
MONEDA_BASE=USD
```

### 3.3 Instalar dependencias y ejecutar

```bash
cd backend
npm install

# Modo desarrollo
npm run dev

# Modo producción
npm start
```

Abre en tu navegador: `http://localhost:3000`

### 3.4 Credenciales iniciales

- **Usuario:** `admin` (o `admin@motorepuestososorio.com`)
- **Contraseña:** `admin123`

> **IMPORTANTE:** Como primer paso después de iniciar sesión, cambia la contraseña del usuario `admin` desde el botón **Clave** en la barra lateral.

---

## 4. Decisiones de diseño y arquitectura (obligatorias)

### 4.1 Kardex inmutable (PostgreSQL es la autoridad del inventario)
- La aplicación **nunca** ejecuta `UPDATE` ni `DELETE` sobre `movimientos`, ni modifica directamente `stock` o `unidades_motos`.
- Al registrar una **compra** (`detalle_compras`), el trigger `trg_detalle_compra_kardex` genera el movimiento de entrada, crea las unidades con su serial en `unidades_motos` y suma el stock en la ubicación destino.
- Al registrar una **venta** (`detalle_ventas`), el trigger `trg_detalle_venta_kardex` genera la salida, descuenta stock y marca la unidad como `vendida = TRUE` (`fk_ubicacion = NULL`). Si una moto no está disponible en la sede de origen o no hay stock suficiente de un accesorio, la BD rechaza la operación y el backend responde **HTTP 409** con rollback total.

### 4.2 Anulación comercial sin reversión de stock
- Anular una venta (`POST /api/ventas/:id/anular`) marca la venta y su factura como `anulada`.
- Anular una compra (`POST /api/compras/:id/anular`) marca la compra como `anulada`.
- **La anulación no repone ni descuenta inventario** porque el kardex es inmutable por diseño. Si se requiere reingresar una unidad o ajustar inventario, debe gestionarse mediante la operación compensatoria correspondiente (compra o traslado).

### 4.3 Flujo de traslados entre ubicaciones
- Los **traslados** (`POST /api/traslados`) son la **única escritura directa** que realiza la aplicación en `movimientos` (vía `movimientos_agregar('traslado', ...)`).
- Los triggers bloquean las filas de `stock` en orden alfabético (`FOR UPDATE`), validan disponibilidad en origen, actualizan stock en origen/destino y reubican las motos en `unidades_motos`.
- Los usuarios con `fk_ubicacion` asignada solo pueden operar traslados que involucren su sucursal; los administradores (`fk_ubicacion = NULL`) pueden trasladar entre cualquier par de ubicaciones.

### 4.4 Identificación de seriales pendientes
- Las unidades cargadas sin serial (por ejemplo, inventario histórico) quedan con `serial = NULL` y `vendida = FALSE`.
- Desde **Seriales → Unidades pendientes**, usuarios con permiso `inventario.identificar` asignan los seriales definitivos (normalizados a MAYÚSCULAS y sin espacios) invocando `fn_identificar_unidades_pendientes(...)`.

---

## 5. Guía rápida por módulo

- **Dashboard (`dashboard.ver`)**: ventas del día/mes, saldos CxC/CxP, motos disponibles por sede, alertas de stock bajo, pendientes sin serial, últimas 5 ventas y top 5 del mes.
- **Ventas / POS (`ventas.*`)**: venta de motos seleccionando seriales disponibles en la sede de origen (1 unidad por línea) y accesorios por cantidad; contado (factura `pagada`) o crédito (factura `pendiente` en CxC).
- **Cuentas por Cobrar (`cxc.*`) y Cuentas por Pagar (`cxp.*`)**: abonos multimoneda (`USD/VES/COP/USDT`), tasa a 4 decimales autocompletada con la última tasa usada, referencia obligatoria en métodos electrónicos, cambio automático a `pagada` al llegar a saldo 0 y estado de cuenta.
- **Compras (`compras.*`)**: ingreso por ubicación destino con seriales normalizados a mayúsculas y actualización automática de `historial_precios` cuando cambia el costo.
- **Traslados (`traslados.*`)**: movimiento de motos por serial o accesorios entre Depósito Principal y Sucursales con nota obligatoria.
- **Inventario y Seriales (`inventario.*`)**: matriz variante × ubicación, kardex de solo lectura, buscador de trazabilidad por serial e identificación de pendientes.
- **Catálogo y Contactos (`catalogo.*`, `clientes.*`, `proveedores.*`)**: gestión con borrado lógico (`A`/`I`), historial de precios y compras por cliente.
- **Usuarios, Roles y Ubicaciones (`usuarios.*`, `roles.*`)**: matriz de checkboxes por módulo y acción con sincronización transaccional de `roles_permisos` y vista previa de permisos al asignar rol a un usuario.
- **Reportes (`reportes.ver`) y Auditoría (`auditoria.ver`)**: ventas por período/usuario/sede, cobranzas, rentabilidad (venta − costo), valor del inventario y log JSONB de operaciones.

---

## 6. Roles demo precargados en `seed.sql`

- **Administrador**: todos los permisos (38) y acceso a todas las ubicaciones.
- **Vendedor**: `dashboard.ver`, `ventas.ver`, `ventas.crear`, `clientes.ver`, `clientes.crear`, `cxc.ver`.
- **Cobrador** *(test de aceptación)*: únicamente `cxc.ver` y `cxc.cobrar` (solo ve Cuentas por Cobrar; `GET /api/productos` responde `403`).
- **Almacenista** *(test de aceptación)*: `inventario.ver`, `inventario.identificar`, `traslados.ver`, `traslados.crear`, `catalogo.ver` (`POST /api/ventas` responde `403`).
