-- ============================================================================
-- EMPRESA DE MOTOS — ERP / KARDEX
-- ============================================================================
-- Base de datos adaptada al negocio de motos (entradas, salidas, traslados
-- entre Depósito Principal y Sucursales, seriales por unidad) tomando como
-- plantilla de estructura y formato de código el script tiendaRopa.sql.
--
-- Convenciones:
--   * Secciones numeradas, nombres de tablas/columnas y modelo ERP
--     (roles, terceros, ventas/compras, facturas, pagos, auditoría)
--     según tiendaRopa.sql.
--   * Claves TEXT y TIMESTAMPTZ heredadas de los scripts de motos
--     (ubicaciones.id, productos.codigo, movimientos.id_movimiento,
--     unidades_motos con BIGINT IDENTITY).
--   * El kardex es la tabla movimientos (equivalente a events) con los
--     triggers originales de concurrencia e inmutabilidad.
--
-- Requiere: PostgreSQL 13 o superior (gen_random_uuid nativo).
-- ============================================================================

SET client_encoding = 'UTF8';

BEGIN;

-- ============================================================================
-- TIPOS ENUMERADOS
-- ============================================================================
CREATE TYPE tipo_documento_enum        AS ENUM ('DNI','RUC','Cedula','Pasaporte');
CREATE TYPE tipo_movimiento_enum       AS ENUM ('compra','venta','traslado');
CREATE TYPE moneda_base_enum           AS ENUM ('USD','VES','COP');
CREATE TYPE moneda_pago_enum           AS ENUM ('USD','VES','COP','USDT');
CREATE TYPE tipo_pago_enum             AS ENUM ('contado','credito');
CREATE TYPE estado_venta_enum          AS ENUM ('completada','anulada');
CREATE TYPE estado_factura_enum        AS ENUM ('pagada','pendiente','anulada');
CREATE TYPE estado_compra_enum         AS ENUM ('completada','anulada');
CREATE TYPE metodo_pago_enum           AS ENUM (
    'efectivo','zelle','pago_movil','transferencia_ves',
    'bancolombia','nequi','binance_usdt','tarjeta'
);
CREATE TYPE operacion_auditoria_enum   AS ENUM ('INSERT','UPDATE','DELETE');

-- ============================================================================
-- 1. SEGURIDAD Y USUARIOS
-- ============================================================================
CREATE TABLE roles (
    id_rol        SERIAL       PRIMARY KEY,
    nombre        VARCHAR(50)  NOT NULL UNIQUE,
    descripcion   VARCHAR(150) NOT NULL,
    estado_rol    VARCHAR(1)   NOT NULL DEFAULT 'A'
);

CREATE TABLE permisos (
    id_permiso    SERIAL       PRIMARY KEY,
    nombre        VARCHAR(50)  NOT NULL UNIQUE,
    descripcion   VARCHAR(150)
);

CREATE TABLE roles_permisos (
    fk_rol        INT NOT NULL,
    fk_permiso    INT NOT NULL,
    PRIMARY KEY (fk_rol, fk_permiso),
    FOREIGN KEY (fk_rol)     REFERENCES roles(id_rol),
    FOREIGN KEY (fk_permiso) REFERENCES permisos(id_permiso)
);

-- Ubicaciones físicas: Depósito Principal y Sucursales (id TEXT heredado
-- del esquema de motos; es la clave que usan stock, unidades y kardex).
CREATE TABLE ubicaciones (
    id_ubicacion  TEXT         PRIMARY KEY,
    nombre        VARCHAR(100) NOT NULL
);

CREATE TABLE usuarios (
    id_usuario    SERIAL       PRIMARY KEY,
    nombre        VARCHAR(80)  NOT NULL,
    apellidos     VARCHAR(80)  NOT NULL,
    usuario       VARCHAR(30)  NOT NULL UNIQUE,
    correo        VARCHAR(100) NOT NULL UNIQUE,
    contrasena    VARCHAR(255) NOT NULL,
    fk_rol        INT          NOT NULL,
    fk_ubicacion  TEXT         NULL,
    estado_usu    VARCHAR(1)   NOT NULL DEFAULT 'A',
    ultimo_acceso TIMESTAMPTZ,
    FOREIGN KEY (fk_rol)       REFERENCES roles(id_rol),
    FOREIGN KEY (fk_ubicacion) REFERENCES ubicaciones(id_ubicacion)
);

-- ============================================================================
-- 2. TERCEROS (CLIENTES Y PROVEEDORES)
-- ============================================================================
CREATE TABLE clientes (
    id_cliente        SERIAL              PRIMARY KEY,
    nombre            VARCHAR(80)         NOT NULL,
    apellidos         VARCHAR(80)         NOT NULL,
    tipo_documento    tipo_documento_enum NOT NULL DEFAULT 'DNI',
    numero_documento  VARCHAR(20)         NOT NULL UNIQUE,
    telefono          VARCHAR(20),
    correo            VARCHAR(100),
    direccion         VARCHAR(150),
    estado_cli        VARCHAR(1)          NOT NULL DEFAULT 'A'
);

CREATE TABLE proveedores (
    id_proveedor      SERIAL              PRIMARY KEY,
    nombre_o_empresa  VARCHAR(100)        NOT NULL,
    contacto          VARCHAR(80),
    tipo_documento    tipo_documento_enum NOT NULL DEFAULT 'RUC',
    numero_documento  VARCHAR(20)         NOT NULL UNIQUE,
    telefono          VARCHAR(20),
    correo            VARCHAR(100),
    direccion         VARCHAR(150),
    estado_prov       VARCHAR(1)          NOT NULL DEFAULT 'A'
);

-- ============================================================================
-- 3. CATÁLOGO E INVENTARIO
-- ============================================================================
CREATE TABLE categoria_productos (
    id_categoria  SERIAL       PRIMARY KEY,
    nombre        VARCHAR(50)  NOT NULL UNIQUE,
    descripcion   VARCHAR(150),
    estado_cat    VARCHAR(1)   NOT NULL DEFAULT 'A'
);

-- El producto es el modelo de moto (o el repuesto/accesorio).
-- codigo TEXT como clave primaria, heredado del esquema de motos.
-- requiere_serial: TRUE para motos (cada unidad física se identifica por
-- serial); FALSE para productos vendidos por cantidad (cascos, aceites...).
CREATE TABLE productos (
    codigo               VARCHAR(20)   PRIMARY KEY,
    nombre               VARCHAR(100)  NOT NULL,
    descripcion          VARCHAR(200),
    fk_categoria         INT           NOT NULL,
    fk_proveedor         INT           NOT NULL,
    requiere_serial      BOOLEAN       NOT NULL DEFAULT TRUE,
    precio_compra_base   NUMERIC(10,2) NOT NULL DEFAULT 0.00,
    precio_venta_base    NUMERIC(10,2) NOT NULL DEFAULT 0.00,
    estado_prod          VARCHAR(1)    NOT NULL DEFAULT 'A',
    FOREIGN KEY (fk_categoria) REFERENCES categoria_productos(id_categoria),
    FOREIGN KEY (fk_proveedor) REFERENCES proveedores(id_proveedor)
);

-- Variante de moto: combinación cilindrada / color / año-modelo
-- (equivalente a talla/color de la tienda de ropa).
CREATE TABLE producto_variantes (
    id_variante     SERIAL      PRIMARY KEY,
    fk_producto     VARCHAR(20) NOT NULL,
    cilindrada      VARCHAR(10),
    color           VARCHAR(30),
    anio_modelo     INT,
    codigo_barras   VARCHAR(50) UNIQUE,
    stock_minimo    INT         NOT NULL DEFAULT 2,
    estado_variante VARCHAR(1)  NOT NULL DEFAULT 'A',
    FOREIGN KEY (fk_producto) REFERENCES productos(codigo)
);

-- Stock por variante y ubicación (Depósito Principal / Sucursales).
CREATE TABLE stock (
    fk_variante   INT  NOT NULL,
    fk_ubicacion  TEXT NOT NULL,
    cantidad      INT  NOT NULL DEFAULT 0 CHECK (cantidad >= 0),
    PRIMARY KEY (fk_variante, fk_ubicacion),
    FOREIGN KEY (fk_variante)  REFERENCES producto_variantes(id_variante),
    FOREIGN KEY (fk_ubicacion) REFERENCES ubicaciones(id_ubicacion)
);



-- Unidad física de moto con serial único (equivale a motorcycle_units).
-- vendida = TRUE y fk_ubicacion NULL cuando sale por una venta.
CREATE TABLE unidades_motos (
    id_unidad     BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    fk_variante   INT     NOT NULL,
    serial        TEXT    UNIQUE
        CHECK (serial IS NULL OR
               (serial = upper(trim(serial)) AND length(serial) BETWEEN 1 AND 80)),
    fk_ubicacion  TEXT    NULL,
    vendida       BOOLEAN NOT NULL DEFAULT false,
    FOREIGN KEY (fk_variante)  REFERENCES producto_variantes(id_variante),
    FOREIGN KEY (fk_ubicacion) REFERENCES ubicaciones(id_ubicacion),
    CHECK ((vendida AND fk_ubicacion IS NULL) OR
           (NOT vendida AND fk_ubicacion IS NOT NULL))
);

CREATE INDEX idx_unidades_motos_inventario
    ON unidades_motos (fk_variante, fk_ubicacion) WHERE NOT vendida;

-- ============================================================================
-- 3.1 KARDEX (equivalente a events del esquema de motos)
-- ============================================================================
-- Historial inmutable de entradas (compra), salidas (venta) y traslados
-- entre depósito y sucursales. id TEXT con generación automática.
CREATE TABLE movimientos (
    id_movimiento  TEXT                 PRIMARY KEY
        DEFAULT ('MV-' || gen_random_uuid()::text),
    fecha          TIMESTAMPTZ          NOT NULL DEFAULT now(),
    tipo           tipo_movimiento_enum NOT NULL,
    fk_variante    INT                  NOT NULL,
    cantidad       INT                  NOT NULL CHECK (cantidad > 0),
    origen         TEXT,
    destino        TEXT,
    seriales       TEXT[],
    proveedor      VARCHAR(100)         NOT NULL DEFAULT '',
    nota           VARCHAR(255)         NOT NULL DEFAULT '',
    actor          VARCHAR(100)         NOT NULL,
    FOREIGN KEY (fk_variante) REFERENCES producto_variantes(id_variante),
    FOREIGN KEY (origen)    REFERENCES ubicaciones(id_ubicacion),
    FOREIGN KEY (destino)   REFERENCES ubicaciones(id_ubicacion),
    CHECK (
        (tipo = 'compra'   AND origen IS NULL AND destino IS NOT NULL)
        OR
        (tipo = 'venta'    AND origen IS NOT NULL AND destino IS NULL)
        OR
        (tipo = 'traslado' AND origen IS NOT NULL AND destino IS NOT NULL
                            AND origen <> destino)
    )
);

CREATE INDEX idx_movimientos_fecha     ON movimientos (fecha DESC);
CREATE INDEX idx_movimientos_origen    ON movimientos (origen);
CREATE INDEX idx_movimientos_destino   ON movimientos (destino);
CREATE INDEX idx_movimientos_variante  ON movimientos (fk_variante);


-- Vincula cada movimiento con las unidades que intervienen
-- (equivale a event_units / link_event_units).
CREATE TABLE movimiento_unidades (
    id_movimiento  TEXT   NOT NULL,
    id_unidad      BIGINT NOT NULL,
    PRIMARY KEY (id_movimiento, id_unidad),
    FOREIGN KEY (id_movimiento) REFERENCES movimientos(id_movimiento),
    FOREIGN KEY (id_unidad)     REFERENCES unidades_motos(id_unidad)
);


CREATE TABLE historial_precios (
    id_historial            SERIAL        PRIMARY KEY,
    fk_producto             VARCHAR(20)   NOT NULL,
    precio_costo_anterior   NUMERIC(10,2) NOT NULL,
    precio_costo_nuevo      NUMERIC(10,2) NOT NULL,
    precio_venta_anterior   NUMERIC(10,2) NOT NULL,
    precio_venta_nuevo      NUMERIC(10,2) NOT NULL,
    fecha_cambio            TIMESTAMPTZ   NOT NULL DEFAULT now(),
    fk_usuario              INT           NOT NULL,
    FOREIGN KEY (fk_producto) REFERENCES productos(codigo),
    FOREIGN KEY (fk_usuario)  REFERENCES usuarios(id_usuario)
);

-- ============================================================================
-- 4. VENTAS Y COBRANZAS
-- ============================================================================
-- La venta sale siempre de una ubicación (sucursal o depósito).
CREATE TABLE ventas (
    id_venta            SERIAL             PRIMARY KEY,
    numero_venta        VARCHAR(15)        NOT NULL UNIQUE,
    fecha               TIMESTAMPTZ        NOT NULL DEFAULT now(),
    fk_cliente          INT                NULL,
    fk_usuario          INT                NOT NULL,
    fk_ubicacion_origen TEXT               NOT NULL,
    moneda_base         moneda_base_enum   NOT NULL DEFAULT 'USD',
    subtotal            NUMERIC(10,2)      NOT NULL DEFAULT 0.00,
    impuesto            NUMERIC(10,2)      NOT NULL DEFAULT 0.00,
    descuento           NUMERIC(10,2)      NOT NULL DEFAULT 0.00,
    total_base          NUMERIC(10,2)      NOT NULL DEFAULT 0.00,
    tipo_pago           tipo_pago_enum     NOT NULL DEFAULT 'contado',
    estado_venta        estado_venta_enum  NOT NULL DEFAULT 'completada',
    FOREIGN KEY (fk_cliente)          REFERENCES clientes(id_cliente),
    FOREIGN KEY (fk_usuario)          REFERENCES usuarios(id_usuario),
    FOREIGN KEY (fk_ubicacion_origen) REFERENCES ubicaciones(id_ubicacion)
);

-- Detalle de venta. En motos cada línea lleva el serial de la unidad
-- vendida (cantidad = 1 por línea); en productos por cantidad el serial
-- queda NULL y la cantidad puede ser mayor.
CREATE TABLE detalle_ventas (
    id_detalle            SERIAL        PRIMARY KEY,
    fk_venta              INT           NOT NULL,
    fk_variante           INT           NOT NULL,
    cantidad              INT           NOT NULL CHECK (cantidad > 0),
    precio_unitario_base  NUMERIC(10,2) NOT NULL,
    subtotal_base         NUMERIC(10,2) NOT NULL,
    serial                VARCHAR(80),
    FOREIGN KEY (fk_venta)    REFERENCES ventas(id_venta),
    FOREIGN KEY (fk_variante) REFERENCES producto_variantes(id_variante),
    FOREIGN KEY (serial)     REFERENCES unidades_motos(serial),
    CONSTRAINT chk_detalle_venta_serial CHECK (
        (serial IS NULL AND cantidad >= 1)
        OR (serial IS NOT NULL AND cantidad = 1)
    )
);


CREATE INDEX idx_detalle_ventas_venta   ON detalle_ventas (fk_venta);
CREATE INDEX idx_detalle_ventas_serial  ON detalle_ventas (serial);

CREATE TABLE facturas (
    id_factura      SERIAL                PRIMARY KEY,
    numero_factura  VARCHAR(20)           NOT NULL UNIQUE,
    fk_venta        INT                   NOT NULL UNIQUE,
    fecha_emision   TIMESTAMPTZ           NOT NULL DEFAULT now(),
    total_base      NUMERIC(10,2)         NOT NULL DEFAULT 0.00,
    estado_fact     estado_factura_enum   NOT NULL DEFAULT 'pagada',
    FOREIGN KEY (fk_venta) REFERENCES ventas(id_venta)
);

CREATE TABLE pagos_ventas (
    id_pago_venta   SERIAL              PRIMARY KEY,
    fk_venta        INT                 NOT NULL,
    fecha_pago      TIMESTAMPTZ         NOT NULL DEFAULT now(),
    moneda          moneda_pago_enum    NOT NULL,
    metodo_pago     metodo_pago_enum    NOT NULL,
    monto_recibido  NUMERIC(12,2)       NOT NULL,
    tasa_cambio     NUMERIC(12,4)       NOT NULL,
    monto_base      NUMERIC(10,2)       NOT NULL,
    fk_usuario      INT                 NOT NULL,
    referencia      VARCHAR(100),
    titular_origen  VARCHAR(100),
    comprobante_url VARCHAR(255),
    notas           VARCHAR(255),
    FOREIGN KEY (fk_venta)   REFERENCES ventas(id_venta),
    FOREIGN KEY (fk_usuario) REFERENCES usuarios(id_usuario),
    CONSTRAINT uq_pago_venta_ref UNIQUE (metodo_pago, referencia),
    CONSTRAINT chk_pago_venta_ref CHECK (referencia IS NULL OR LENGTH(TRIM(referencia)) > 0)
);

CREATE INDEX idx_pagos_ventas_referencia ON pagos_ventas (referencia);

-- ============================================================================
-- 5. COMPRAS Y CUENTAS POR PAGAR
-- ============================================================================
-- La compra entra siempre a una ubicación (depósito o sucursal).
CREATE TABLE compras (
    id_compra             SERIAL              PRIMARY KEY,
    numero_compra         VARCHAR(20)         NOT NULL UNIQUE,
    fecha                 TIMESTAMPTZ         NOT NULL DEFAULT now(),
    fk_proveedor          INT                 NOT NULL,
    fk_usuario            INT                 NOT NULL,
    fk_ubicacion_destino  TEXT                NOT NULL,
    total_base            NUMERIC(10,2)       NOT NULL DEFAULT 0.00,
    tipo_pago             tipo_pago_enum      NOT NULL DEFAULT 'credito',
    estado_compra         estado_compra_enum  NOT NULL DEFAULT 'completada',
    FOREIGN KEY (fk_proveedor)         REFERENCES proveedores(id_proveedor),
    FOREIGN KEY (fk_usuario)           REFERENCES usuarios(id_usuario),
    FOREIGN KEY (fk_ubicacion_destino) REFERENCES ubicaciones(id_ubicacion)
);

-- Detalle de compra. Para motos se indican los seriales de las unidades
-- recibidas (una por unidad); para productos por cantidad queda NULL.
CREATE TABLE detalle_compras (
    id_detalle_compra    SERIAL        PRIMARY KEY,
    fk_compra            INT           NOT NULL,
    fk_variante          INT           NOT NULL,
    cantidad             INT           NOT NULL CHECK (cantidad > 0),
    costo_unitario_base  NUMERIC(10,2) NOT NULL,
    subtotal_base        NUMERIC(10,2) NOT NULL,
    seriales             TEXT[],
    FOREIGN KEY (fk_compra)   REFERENCES compras(id_compra),
    FOREIGN KEY (fk_variante) REFERENCES producto_variantes(id_variante)
);


CREATE INDEX idx_detalle_compras_compra  ON detalle_compras (fk_compra);

CREATE TABLE pagos_compras (
    id_pago_compra  SERIAL              PRIMARY KEY,
    fk_compra       INT                 NOT NULL,
    fecha_pago      TIMESTAMPTZ         NOT NULL DEFAULT now(),
    moneda          moneda_pago_enum    NOT NULL,
    metodo_pago     metodo_pago_enum    NOT NULL,
    monto_recibido  NUMERIC(12,2)       NOT NULL,
    tasa_cambio     NUMERIC(12,4)       NOT NULL,
    monto_base      NUMERIC(10,2)       NOT NULL,
    referencia      VARCHAR(100),
    titular_origen  VARCHAR(100),
    comprobante_url VARCHAR(255),
    notas           VARCHAR(255),
    FOREIGN KEY (fk_compra) REFERENCES compras(id_compra),
    CONSTRAINT uq_pago_compra_ref UNIQUE (metodo_pago, referencia),
    CONSTRAINT chk_pago_compra_ref CHECK (referencia IS NULL OR LENGTH(TRIM(referencia)) > 0)
);

CREATE INDEX idx_pagos_compras_referencia ON pagos_compras (referencia);

-- ============================================================================
-- 6. AUDITORÍA
-- ============================================================================
CREATE TABLE auditoria (
    id_auditoria          BIGSERIAL                 PRIMARY KEY,
    tabla_afectada        VARCHAR(50)               NOT NULL,
    operacion             operacion_auditoria_enum  NOT NULL,
    id_registro_afectado  BIGINT                    NOT NULL,
    datos_anteriores      JSONB,
    datos_nuevos          JSONB,
    fecha_hora            TIMESTAMPTZ               NOT NULL DEFAULT now(),
    fk_usuario            INT                       NULL,
    ip_origen             VARCHAR(45),
    CONSTRAINT fk_auditoria_usuario
        FOREIGN KEY (fk_usuario)
        REFERENCES usuarios(id_usuario)
        ON UPDATE CASCADE
        ON DELETE SET NULL,
    CONSTRAINT chk_auditoria_datos
        CHECK (
            (operacion = 'INSERT' AND datos_anteriores IS NULL     AND datos_nuevos IS NOT NULL)
            OR
            (operacion = 'DELETE' AND datos_anteriores IS NOT NULL AND datos_nuevos IS NULL)
            OR
            (operacion = 'UPDATE' AND datos_anteriores IS NOT NULL AND datos_nuevos IS NOT NULL)
        )
);

CREATE INDEX idx_auditoria_usuario ON auditoria (fk_usuario);
CREATE INDEX idx_auditoria_tabla   ON auditoria (tabla_afectada, id_registro_afectado);
CREATE INDEX idx_auditoria_fecha   ON auditoria (fecha_hora DESC);

COMMIT;

-- ============================================================================
-- NOTAS DE OPERACIÓN
-- ============================================================================
-- 1. Sin datos semilla: antes de operar, registre ubicaciones (Depósito
--    Principal, Sucursal 1, Sucursal 2...), roles, permisos, un usuario
--    administrador, categorías, proveedores y productos.
-- 2. Flujo de compra:  INSERT en compras + detalle_compras (con seriales
--    si el producto los exige) -> el kardex se genera solo y las unidades
--    quedan registradas en la ubicación destino.
-- 3. Flujo de venta:   INSERT en ventas + detalle_ventas (serial por moto,
--    cantidad 1 por línea) -> el kardex se genera solo y la unidad queda
--    marcada como vendida (sale del inventario disponible).
-- 4. Traslados: se registran directamente en movimientos (tipo 'traslado')
--    indicando origen, destino y seriales; el stock y las unidades se
--    actualizan automáticamente.
-- 5. El kardex es inmutable: anular una venta o compra NO revierte el
--    inventario; debe registrarse la operación compensatoria que aplique.
-- 6. El actor 'Importación Excel' conserva el comportamiento de carga
--    histórica sin seriales; use fn_generar_unidades_pendientes() para
--    crear unidades sin identificar a partir del stock y luego
--    fn_identificar_unidades_pendientes() para asignarles serial.
-- ============================================================================
