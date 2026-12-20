-- ============================================================================
-- SEED INICIAL — ERP "Moto Repuestos Osorio"
-- ============================================================================
-- Carga idempotente de:
--   1. Catálogo completo de permisos (38 permisos, formato modulo.accion)
--   2. Ubicaciones iniciales (Deposito Principal, Sucursal 1, Sucursal 2)
--   3. Categorías demo (Motos, Accesorios, Repuestos)
--   4. Roles demo (Administrador, Vendedor, Cobrador, Almacenista) y sus permisos
--   5. Usuario inicial: admin / admin123 (hash bcrypt 10 rounds, sin ubicación)
--
-- IMPORTANTE: Cambie la contraseña de "admin" inmediatamente tras el primer ingreso.
-- ============================================================================

SET client_encoding = 'UTF8';

BEGIN;

-- ============================================================================
-- 1. PERMISOS (38 permisos — Sección 6.1)
-- ============================================================================
INSERT INTO permisos (nombre, descripcion) VALUES
    -- Dashboard
    ('dashboard.ver',          'Ver panel principal y métricas generales'),

    -- Usuarios
    ('usuarios.ver',           'Ver listado y detalle de usuarios'),
    ('usuarios.crear',         'Crear nuevos usuarios'),
    ('usuarios.editar',        'Editar usuarios y cambiar estado'),
    ('usuarios.eliminar',      'Inactivar o eliminar usuarios'),

    -- Roles
    ('roles.ver',              'Ver roles y matriz de permisos'),
    ('roles.crear',            'Crear nuevos roles'),
    ('roles.editar',           'Editar roles y sincronizar permisos'),
    ('roles.eliminar',         'Inactivar o eliminar roles'),

    -- Clientes
    ('clientes.ver',           'Ver listado e historial de clientes'),
    ('clientes.crear',         'Registrar nuevos clientes'),
    ('clientes.editar',        'Editar información de clientes'),
    ('clientes.eliminar',      'Inactivar clientes'),

    -- Proveedores
    ('proveedores.ver',        'Ver listado de proveedores'),
    ('proveedores.crear',      'Registrar nuevos proveedores'),
    ('proveedores.editar',     'Editar información de proveedores'),
    ('proveedores.eliminar',   'Inactivar proveedores'),

    -- Catálogo (categorías, productos y variantes)
    ('catalogo.ver',           'Ver categorías, productos y variantes'),
    ('catalogo.crear',         'Crear categorías, productos y variantes'),
    ('catalogo.editar',        'Editar categorías, productos y variantes'),
    ('catalogo.eliminar',      'Inactivar categorías, productos y variantes'),

    -- Inventario (stock por ubicación, unidades, kardex)
    ('inventario.ver',         'Consultar stock por ubicación, unidades y kardex'),
    ('inventario.identificar', 'Asignar seriales a unidades pendientes de identificar'),
    ('inventario.eliminar',    'Inactivar variantes desde inventario'),

    -- Traslados
    ('traslados.ver',          'Consultar historial de traslados entre ubicaciones'),
    ('traslados.crear',        'Registrar traslados entre depósito y sucursales'),

    -- Ventas / POS
    ('ventas.ver',             'Consultar historial y detalle de ventas'),
    ('ventas.crear',           'Registrar ventas y facturación en POS'),
    ('ventas.anular',          'Anular ventas comercialmente'),

    -- Cuentas por Cobrar (CxC)
    ('cxc.ver',                'Consultar facturas pendientes y estados de cuenta'),
    ('cxc.cobrar',             'Registrar cobros y abonos multimoneda de ventas'),

    -- Compras
    ('compras.ver',            'Consultar historial y detalle de compras'),
    ('compras.crear',          'Registrar compras e ingreso de seriales'),
    ('compras.anular',         'Anular compras comercialmente'),

    -- Cuentas por Pagar (CxP)
    ('cxp.ver',                'Consultar compras a crédito pendientes de pago'),
    ('cxp.cobrar',             'Registrar pagos multimoneda a proveedores'),

    -- Reportes, Caja y Auditoría
    ('reportes.ver',           'Consultar reportes gerenciales y trazabilidad'),
    ('reportes.sucursales',    'Consultar reportes de todas las sucursales de forma individual o consolidada'),
    ('caja.ver',               'Consultar saldos de caja por sucursal/moneda e historial de tesorería'),
    ('caja.operar',            'Registrar ingresos de servicios/repuestos, egresos de caja chica y fondos iniciales'),
    ('caja.trasladar',         'Retirar y trasladar dinero entre sucursales y la sede principal'),
    ('caja.anular',            'Anular movimientos de caja registrados (con auditoría)'),
    ('auditoria.ver',          'Consultar registro de auditoría del sistema')
ON CONFLICT (nombre) DO NOTHING;

-- ============================================================================
-- 2. UBICACIONES INICIALES
-- ============================================================================
INSERT INTO ubicaciones (id_ubicacion, nombre) VALUES
    ('Deposito Principal', 'Depósito Principal'),
    ('Sucursal 1',         'Sucursal 1'),
    ('Sucursal 2',         'Sucursal 2')
ON CONFLICT (id_ubicacion) DO NOTHING;

-- ============================================================================
-- 3. CATEGORÍAS DEMO
-- ============================================================================
INSERT INTO categoria_productos (nombre, descripcion, estado_cat) VALUES
    ('Motos',      'Motocicletas con control individual por serial', 'A'),
    ('Accesorios', 'Cascos, guantes, maleteros y accesorios',        'A'),
    ('Repuestos',  'Piezas, lubricantes y consumibles',              'A')
ON CONFLICT (nombre) DO NOTHING;

-- ============================================================================
-- 4. ROLES DEMO
-- ============================================================================
INSERT INTO roles (nombre, descripcion, estado_rol) VALUES
    ('Administrador', 'Acceso total a todos los módulos y ubicaciones',                               'A'),
    ('Vendedor',      'Gestión de ventas en sucursal, clientes y consulta de CxC',                    'A'),
    ('Cobrador',      'Exclusivo para consulta y cobro de Cuentas por Cobrar',                        'A'),
    ('Almacenista',   'Control de inventario, identificación de seriales y traslados entre sedes',    'A')
ON CONFLICT (nombre) DO NOTHING;

-- 4.1 Permisos del rol Administrador (todos)
INSERT INTO roles_permisos (fk_rol, fk_permiso)
SELECT r.id_rol, p.id_permiso
FROM roles r
CROSS JOIN permisos p
WHERE r.nombre = 'Administrador'
ON CONFLICT DO NOTHING;

-- 4.2 Permisos del rol Vendedor
INSERT INTO roles_permisos (fk_rol, fk_permiso)
SELECT r.id_rol, p.id_permiso
FROM roles r
JOIN permisos p ON p.nombre IN (
    'dashboard.ver',
    'ventas.ver',
    'ventas.crear',
    'clientes.ver',
    'clientes.crear',
    'cxc.ver'
)
WHERE r.nombre = 'Vendedor'
ON CONFLICT DO NOTHING;

-- 4.3 Permisos del rol Cobrador (escenario de aceptación)
INSERT INTO roles_permisos (fk_rol, fk_permiso)
SELECT r.id_rol, p.id_permiso
FROM roles r
JOIN permisos p ON p.nombre IN (
    'cxc.ver',
    'cxc.cobrar'
)
WHERE r.nombre = 'Cobrador'
ON CONFLICT DO NOTHING;

-- 4.4 Permisos del rol Almacenista (escenario de aceptación)
INSERT INTO roles_permisos (fk_rol, fk_permiso)
SELECT r.id_rol, p.id_permiso
FROM roles r
JOIN permisos p ON p.nombre IN (
    'inventario.ver',
    'inventario.identificar',
    'traslados.ver',
    'traslados.crear',
    'catalogo.ver'
)
WHERE r.nombre = 'Almacenista'
ON CONFLICT DO NOTHING;

-- ============================================================================
-- 5. USUARIO ADMINISTRADOR INICIAL (admin / admin123)
-- ============================================================================
INSERT INTO usuarios (nombre, apellidos, usuario, correo, contrasena, fk_rol, fk_ubicacion, estado_usu)
SELECT
    'Administrador',
    'Sistema',
    'admin',
    'admin@motorepuestososorio.com',
    '$2b$10$tKJxlPTpXqdJqFA0umji5.RaaGujuAgjXKrktX6F2NXHq3xKxSqFq',
    r.id_rol,
    NULL,
    'A'
FROM roles r
WHERE r.nombre = 'Administrador'
ON CONFLICT (usuario) DO NOTHING;

COMMIT;
