-- ============================================================================
-- SCRIPT CONSOLIDADO PARA NEON (PostgreSQL 13+)
-- ERP "Moto Repuestos Osorio"
-- ============================================================================
-- Incluye en orden:
--   1. Esquema (motos_erp_kardex.sql)
--   2. Triggers y funciones de inventario/kardex (funcionTrigger.sql)
--   3. Funciones CRUD sin "OWNER TO postgres" ni bloque de pruebas
--   4. Seed inicial (permisos, ubicaciones, roles y usuario admin / admin123)
-- ============================================================================

-- ==================== 1. ESQUEMA ====================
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

-- ==================== 2. TRIGGERS Y MOTOR KARDEX ====================
-- Al crear una variante se abren sus filas de stock en todas las ubicaciones.
CREATE FUNCTION fn_inicializar_stock() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO stock(fk_variante, fk_ubicacion)
    SELECT NEW.id_variante, id_ubicacion FROM ubicaciones;
    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_nueva_variante
AFTER INSERT ON producto_variantes
FOR EACH ROW EXECUTE FUNCTION fn_inicializar_stock();

-- Al crear una ubicación nueva se abren sus filas de stock para todas
-- las variantes ya registradas.
CREATE FUNCTION fn_inicializar_stock_ubicacion() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO stock(fk_variante, fk_ubicacion)
    SELECT id_variante, NEW.id_ubicacion FROM producto_variantes;
    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_nueva_ubicacion
AFTER INSERT ON ubicaciones
FOR EACH ROW EXECUTE FUNCTION fn_inicializar_stock_ubicacion();

-- Aplica cada movimiento al stock: descuenta en el origen y suma en el
-- destino. Se bloquean ambas ubicaciones en orden alfabético para evitar
-- pérdidas por concurrencia (mismo mecanismo del esquema de motos).
CREATE FUNCTION fn_aplicar_movimiento() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    PERFORM 1 FROM stock
    WHERE fk_variante = NEW.fk_variante
      AND fk_ubicacion IN (NEW.origen, NEW.destino)
    ORDER BY fk_ubicacion FOR UPDATE;

    UPDATE stock SET cantidad = cantidad - NEW.cantidad
    WHERE fk_variante = NEW.fk_variante AND fk_ubicacion = NEW.origen;

    UPDATE stock SET cantidad = cantidad + NEW.cantidad
    WHERE fk_variante = NEW.fk_variante AND fk_ubicacion = NEW.destino;

    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_aplicar_movimiento
AFTER INSERT ON movimientos
FOR EACH ROW EXECUTE FUNCTION fn_aplicar_movimiento();

-- El kardex es inmutable: no se permite modificar ni eliminar movimientos.
CREATE FUNCTION fn_movimientos_inmutables() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'El historial de inventario (kardex) es inmutable';
END;
$$;
CREATE TRIGGER trg_proteger_movimientos
BEFORE UPDATE OR DELETE ON movimientos
FOR EACH ROW EXECUTE FUNCTION fn_movimientos_inmutables();

-- Valida y procesa los seriales de cada movimiento (equivale a
-- process_serialized_event). Para productos con requiere_serial = TRUE
-- se exige un serial por unidad; para productos por cantidad el arreglo
-- puede quedar NULL. El actor 'Importación Excel' conserva el historial
-- importado sin inventar seriales.
CREATE FUNCTION fn_procesar_seriales() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    ids_seleccionados  BIGINT[];
    valor_serial       TEXT;
    requiere           BOOLEAN;
BEGIN
    SELECT p.requiere_serial INTO requiere
    FROM productos p
    JOIN producto_variantes v ON v.fk_producto = p.codigo
    WHERE v.id_variante = NEW.fk_variante;

    IF NEW.seriales IS NULL AND (NOT requiere OR NEW.actor = 'Importación Excel') THEN
        RETURN NEW;
    END IF;

    IF NEW.seriales IS NULL OR cardinality(NEW.seriales) <> NEW.cantidad
       OR (requiere AND NEW.cantidad > 100) THEN
        RAISE EXCEPTION 'Debes indicar un serial por cada moto.'
            USING ERRCODE = 'P0001';
    END IF;

    IF EXISTS (SELECT 1 FROM unnest(NEW.seriales) valor
               WHERE valor IS NULL OR valor <> upper(trim(valor))
                     OR length(valor) NOT BETWEEN 1 AND 80)
       OR (SELECT count(DISTINCT valor) FROM unnest(NEW.seriales) valor)
              <> NEW.cantidad THEN
        RAISE EXCEPTION 'Los seriales deben ser válidos y distintos.'
            USING ERRCODE = 'P0001';
    END IF;

    -- Mismo orden de bloqueo que la actualización del stock.
    PERFORM 1 FROM stock
    WHERE fk_variante = NEW.fk_variante
      AND fk_ubicacion IN (NEW.origen, NEW.destino)
    ORDER BY fk_ubicacion FOR UPDATE;

    IF NEW.tipo = 'compra' THEN
        FOREACH valor_serial IN ARRAY NEW.seriales LOOP
            INSERT INTO unidades_motos(fk_variante, serial, fk_ubicacion)
            VALUES (NEW.fk_variante, valor_serial, NEW.destino);
        END LOOP;
    ELSE
        SELECT array_agg(id_unidad ORDER BY id_unidad) INTO ids_seleccionados
        FROM (
            SELECT id_unidad FROM unidades_motos
            WHERE fk_variante = NEW.fk_variante
              AND serial = ANY (NEW.seriales)
              AND fk_ubicacion = NEW.origen
              AND NOT vendida
            ORDER BY id_unidad FOR UPDATE
        ) seleccion;

        IF COALESCE(cardinality(ids_seleccionados), 0) <> NEW.cantidad THEN
            RAISE EXCEPTION
                'Alguna moto ya no está disponible en tu ubicación. Actualiza el inventario.'
                USING ERRCODE = 'P0001';
        END IF;

        UPDATE unidades_motos
        SET fk_ubicacion = NEW.destino,
            vendida = (NEW.tipo = 'venta')
        WHERE id_unidad = ANY (ids_seleccionados);
    END IF;

    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_validar_seriales
BEFORE INSERT ON movimientos
FOR EACH ROW EXECUTE FUNCTION fn_procesar_seriales();

CREATE FUNCTION fn_vincular_unidades() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO movimiento_unidades(id_movimiento, id_unidad)
    SELECT NEW.id_movimiento, id_unidad
    FROM unidades_motos
    WHERE serial = ANY (NEW.seriales);
    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_vincular_unidades
AFTER INSERT ON movimientos
FOR EACH ROW EXECUTE FUNCTION fn_vincular_unidades();

-- Genera unidades pendientes de identificar (sin serial) a partir del
-- stock actual (equivale a initialize_pending_units: usar una sola vez
-- al migrar datos históricos o cargar inventario inicial por cantidades).
CREATE FUNCTION fn_generar_unidades_pendientes() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO unidades_motos(fk_variante, fk_ubicacion)
    SELECT s.fk_variante, s.fk_ubicacion
    FROM stock s
    JOIN producto_variantes v ON v.id_variante = s.fk_variante
    JOIN productos p ON p.codigo = v.fk_producto
    CROSS JOIN LATERAL generate_series(1,
        s.cantidad - (SELECT count(*)::integer FROM unidades_motos u
                      WHERE u.fk_variante = s.fk_variante
                        AND u.fk_ubicacion = s.fk_ubicacion
                        AND NOT u.vendida)) n
    WHERE p.requiere_serial;
END;
$$;

-- Identifica (asigna serial) unidades pendientes compradas sin serial
-- (equivale a identify_pending_units). Devuelve las unidades afectadas.
CREATE FUNCTION fn_identificar_unidades_pendientes(
    p_fk_variante  INT,
    p_fk_ubicacion TEXT,
    p_seriales     TEXT[]
) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE
    ids_seleccionados  BIGINT[];
    afectadas          INTEGER;
BEGIN
    IF p_seriales IS NULL OR cardinality(p_seriales) NOT BETWEEN 1 AND 100
       OR EXISTS (SELECT 1 FROM unnest(p_seriales) valor
                  WHERE valor IS NULL OR valor <> upper(trim(valor))
                        OR length(valor) NOT BETWEEN 1 AND 80)
       OR (SELECT count(DISTINCT valor) FROM unnest(p_seriales) valor)
              <> cardinality(p_seriales) THEN
        RAISE EXCEPTION 'Indica seriales válidos y distintos.'
            USING ERRCODE = 'P0001';
    END IF;

    PERFORM 1 FROM stock
    WHERE fk_variante = p_fk_variante AND fk_ubicacion = p_fk_ubicacion
    FOR UPDATE;

    SELECT array_agg(id_unidad ORDER BY id_unidad) INTO ids_seleccionados
    FROM (
        SELECT id_unidad FROM unidades_motos
        WHERE fk_variante = p_fk_variante
          AND fk_ubicacion = p_fk_ubicacion
          AND serial IS NULL AND NOT vendida
        ORDER BY id_unidad LIMIT cardinality(p_seriales) FOR UPDATE
    ) pendientes;

    IF COALESCE(cardinality(ids_seleccionados), 0) <> cardinality(p_seriales) THEN
        RAISE EXCEPTION 'La cantidad supera las unidades pendientes de identificar.'
            USING ERRCODE = 'P0001';
    END IF;

    UPDATE unidades_motos
    SET serial = p_seriales[array_position(ids_seleccionados, id_unidad)]
    WHERE id_unidad = ANY (ids_seleccionados);

    GET DIAGNOSTICS afectadas = ROW_COUNT;
    RETURN afectadas;
END;
$$;

-- Genera automáticamente el movimiento de kardex (salida) por cada línea
-- de venta; valida que la moto esté disponible en la ubicación de origen.
CREATE FUNCTION fn_generar_movimiento_venta() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    v_origen      TEXT;
    v_actor       VARCHAR(100);
    v_numero      VARCHAR(15);
    v_requiere    BOOLEAN;
    v_seriales    TEXT[];
BEGIN
    SELECT ve.fk_ubicacion_origen, ve.numero_venta, us.usuario
    INTO v_origen, v_numero, v_actor
    FROM ventas ve
    JOIN usuarios us ON us.id_usuario = ve.fk_usuario
    WHERE ve.id_venta = NEW.fk_venta;

    SELECT p.requiere_serial INTO v_requiere
    FROM productos p
    JOIN producto_variantes v ON v.fk_producto = p.codigo
    WHERE v.id_variante = NEW.fk_variante;

    IF v_requiere THEN
        IF NEW.serial IS NULL THEN
            RAISE EXCEPTION 'Indica el serial de la moto vendida.'
                USING ERRCODE = 'P0001';
        END IF;
        v_seriales := ARRAY[NEW.serial];
    END IF;

    INSERT INTO movimientos(tipo, fk_variante, cantidad, origen, destino,
                            seriales, nota, actor)
    VALUES ('venta', NEW.fk_variante, NEW.cantidad, v_origen, NULL,
            v_seriales, 'Venta ' || v_numero, v_actor);

    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_detalle_venta_kardex
AFTER INSERT ON detalle_ventas
FOR EACH ROW EXECUTE FUNCTION fn_generar_movimiento_venta();

-- Genera automáticamente el movimiento de kardex (entrada) por cada línea
-- de compra; registra las unidades con su serial en la ubicación destino.
CREATE FUNCTION fn_generar_movimiento_compra() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    v_destino     TEXT;
    v_actor       VARCHAR(100);
    v_numero      VARCHAR(20);
    v_proveedor   VARCHAR(100);
    v_requiere    BOOLEAN;
BEGIN
    SELECT c.fk_ubicacion_destino, c.numero_compra, us.usuario, pr.nombre_o_empresa
    INTO v_destino, v_numero, v_actor, v_proveedor
    FROM compras c
    JOIN usuarios us   ON us.id_usuario = c.fk_usuario
    JOIN proveedores pr ON pr.id_proveedor = c.fk_proveedor
    WHERE c.id_compra = NEW.fk_compra;

    SELECT p.requiere_serial INTO v_requiere
    FROM productos p
    JOIN producto_variantes v ON v.fk_producto = p.codigo
    WHERE v.id_variante = NEW.fk_variante;

    IF v_requiere AND (NEW.seriales IS NULL OR
                       cardinality(NEW.seriales) <> NEW.cantidad) THEN
        RAISE EXCEPTION 'Debes indicar un serial por cada moto comprada.'
            USING ERRCODE = 'P0001';
    END IF;

    INSERT INTO movimientos(tipo, fk_variante, cantidad, origen, destino,
                            seriales, proveedor, nota, actor)
    VALUES ('compra', NEW.fk_variante, NEW.cantidad, NULL, v_destino,
            NEW.seriales, v_proveedor, 'Compra ' || v_numero, v_actor);

    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_detalle_compra_kardex
AFTER INSERT ON detalle_compras
FOR EACH ROW EXECUTE FUNCTION fn_generar_movimiento_compra();

-- ==================== 3. FUNCIONES CRUD (NEON) ====================
-- ============================================================================
-- SCRIPT CRUD GENERADO: EMPRESA DE MOTOS (ERP / KARDEX)
-- Base de datos: motos_erp_kardex.sql  |  Schema: public
--
-- Contiene las funciones AGREGAR / MODIFICAR / LISTADO / ELIMINAR para cada
-- tabla, en orden PADRE PRIMERO, HIJO DESPUES:
--   roles, permisos, roles_permisos, ubicaciones, usuarios, clientes,
--   proveedores, categoria_productos, productos, producto_variantes,
--   historial_precios, stock, unidades_motos, movimientos,
--   movimiento_unidades, ventas, detalle_ventas, facturas, pagos_ventas,
--   compras, detalle_compras, pagos_compras, auditoria
--
-- CONVENCIONES (identicas al script CRUD de tienda de ropa):
--   * AGREGAR no recibe el codigo cuando la tabla tiene SERIAL/IDENTITY:
--     la secuencia lo genera y la funcion lo retorna.
--   * MODIFICAR y ELIMINAR reciben el codigo del registro seleccionado
--     en el front y validan que exista (RAISE EXCEPTION si no).
--   * Las columnas con DEFAULT now()/CURRENT_TIMESTAMP (fecha, fecha_pago,
--     fecha_emision, fecha_cambio, fecha_hora, ultimo_acceso) NO se envian
--     desde el front: se toma el valor por defecto.
--   * La tabla roles_permisos tiene PK compuesta y sin SERIAL, por lo que
--     sus funciones trabajan con la pareja (fk_rol, fk_permiso).
--
-- CORRECCION APLICADA A LAS FUNCIONES LISTADO:
--   * Se elimina el bucle FOR ... LOOP ... RETURN NEXT y se trabaja
--     directamente con RETURN QUERY SELECT * FROM <tabla> (mas simple
--     y mas eficiente: una sola ejecucion, sin cursor implicito).
--
-- ADAPTACIONES PROPIAS DE ESTA BASE DE DATOS:
--   * productos y ubicaciones tienen PK de tipo TEXT/VARCHAR (herencia del
--     esquema de motos): sus funciones AGREGAR SI reciben el codigo desde
--     el front y lo retornan al finalizar.
--   * TABLAS DEL MOTOR DE INVENTARIO (stock, unidades_motos,
--     movimiento_unidades): solo se entrega LISTADO. El motor de kardex
--     (triggers de la BD) las mantiene solo; escribirlas directamente
--     romperia la consistencia inventario/kardex.
--   * movimientos (kardex): se entrega LISTADO y AGREGAR restringido a
--     traslados (compras y ventas generan su kardex automaticamente via
--     triggers al insertar sus detalles). NO existen funciones MODIFICAR
--     ni ELIMINAR porque el kardex es INMUTABLE (trigger de la BD).
--   * detalle_ventas y detalle_compras incluyen las columnas de seriales:
--     al insertar un detalle, la BD genera el movimiento de kardex y
--     actualiza stock/unidades automaticamente.
-- ============================================================================


-- ============================================================
-- FUNCION AGREGAR ROL
-- SE UTILIZA LA FUNCION PARA AGREGAR UN REGISTRO A LA TABLA ROLES
-- NOTA: NO se envia el codigo desde el front. La secuencia SERIAL
--       genera el codigo y la funcion lo retorna.
-- ============================================================
-- DROP FUNCTION public.roles_agregar(character varying, character varying, character varying);

CREATE OR REPLACE FUNCTION public.roles_agregar(
    p1_nombre character varying,
    p2_descripcion character varying,
    p3_estado_rol character varying)
    RETURNS integer  -- retorna el codigo generado por la secuencia
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN
    INSERT INTO public.roles(
        nombre,
        descripcion,
        estado_rol)
    VALUES(
        p1_nombre,
        p2_descripcion,
        p3_estado_rol)
    RETURNING id_rol INTO valor;  -- captura el codigo autogenerado

    -- Se retorna el codigo recien creado (util para el front)
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION AGREGAR ROL ----



-- ============================================================
-- FUNCION MODIFICAR ROL
-- SE UTILIZA LA FUNCION PARA MODIFICAR UN REGISTRO EN LA TABLA ROLES
-- NOTA: aqui SI se envia p1_id_rol desde el front, con el
--       codigo del registro seleccionado en la lista.
-- ============================================================
-- DROP FUNCTION public.roles_modificar(integer, character varying, character varying, character varying);

CREATE OR REPLACE FUNCTION public.roles_modificar(
    p1_id_rol integer,
    p2_nombre character varying,
    p3_descripcion character varying,
    p4_estado_rol character varying)
    RETURNS integer
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN
    -- Se actualiza la tabla roles con los nuevos valores
    UPDATE public.roles SET
        nombre = p2_nombre,
        descripcion = p3_descripcion,
        estado_rol = p4_estado_rol
    WHERE id_rol = p1_id_rol  -- WHERE especifica el registro a modificar
    RETURNING id_rol INTO valor;

    -- Validacion: si el codigo no existe, se informa el error
    IF valor IS NULL THEN
        RAISE EXCEPTION 'No existe el registro con codigo %', p1_id_rol;
    END IF;

    -- Se retorna el codigo del registro modificado
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION MODIFICAR ROL ----



-- ============================================================
-- FUNCION LISTADO ROL
-- SE UTILIZA LA FUNCION PARA LISTAR LOS REGISTROS DE LA TABLA ROLES
-- NOTA: version corregida, sin bucle FOR: se retorna directamente
--       el SELECT de la tabla.
-- ============================================================
-- DROP FUNCTION public.roles_listado();

CREATE OR REPLACE FUNCTION public.roles_listado()
    RETURNS SETOF public.roles  -- TIPO DE RETORNO DE LA FUNCION
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
BEGIN  -- Se inicia el bloque de la funcion
    -- Se retornan directamente todos los registros de la tabla
    RETURN QUERY
    SELECT * FROM public.roles
    ORDER BY id_rol;  -- se lista ordenado por codigo
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION
-- FIN FUNCION LISTADO ROL ----



-- ============================================================
-- FUNCION ELIMINAR ROL
-- SE UTILIZA LA FUNCION PARA ELIMINAR UN REGISTRO EN LA TABLA ROLES
-- NOTA: aqui SI se envia p1_id_rol desde el front, con el
--       codigo del registro seleccionado en la lista.
-- ============================================================
-- DROP FUNCTION public.roles_eliminar(integer);

CREATE OR REPLACE FUNCTION public.roles_eliminar(
    p1_id_rol integer)
    RETURNS integer
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN  -- Se inicia el bloque de la funcion
    DELETE FROM public.roles
    WHERE id_rol = p1_id_rol  -- WHERE especifica el registro a eliminar
    RETURNING id_rol INTO valor;

    -- Validacion: si el codigo no existe, se informa el error
    IF valor IS NULL THEN
        RAISE EXCEPTION 'No existe el registro con codigo %', p1_id_rol;
    END IF;

    -- Se retorna el codigo del registro eliminado
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION ELIMINAR ROL ----



-- ============================================================
-- FUNCION AGREGAR PERMISO
-- SE UTILIZA LA FUNCION PARA AGREGAR UN REGISTRO A LA TABLA PERMISOS
-- NOTA: NO se envia el codigo desde el front. La secuencia SERIAL
--       genera el codigo y la funcion lo retorna.
-- ============================================================
-- DROP FUNCTION public.permisos_agregar(character varying, character varying);

CREATE OR REPLACE FUNCTION public.permisos_agregar(
    p1_nombre character varying,
    p2_descripcion character varying)
    RETURNS integer  -- retorna el codigo generado por la secuencia
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN
    INSERT INTO public.permisos(
        nombre,
        descripcion)
    VALUES(
        p1_nombre,
        p2_descripcion)
    RETURNING id_permiso INTO valor;  -- captura el codigo autogenerado

    -- Se retorna el codigo recien creado (util para el front)
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION AGREGAR PERMISO ----



-- ============================================================
-- FUNCION MODIFICAR PERMISO
-- SE UTILIZA LA FUNCION PARA MODIFICAR UN REGISTRO EN LA TABLA PERMISOS
-- NOTA: aqui SI se envia p1_id_permiso desde el front, con el
--       codigo del registro seleccionado en la lista.
-- ============================================================
-- DROP FUNCTION public.permisos_modificar(integer, character varying, character varying);

CREATE OR REPLACE FUNCTION public.permisos_modificar(
    p1_id_permiso integer,
    p2_nombre character varying,
    p3_descripcion character varying)
    RETURNS integer
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN
    -- Se actualiza la tabla permisos con los nuevos valores
    UPDATE public.permisos SET
        nombre = p2_nombre,
        descripcion = p3_descripcion
    WHERE id_permiso = p1_id_permiso  -- WHERE especifica el registro a modificar
    RETURNING id_permiso INTO valor;

    -- Validacion: si el codigo no existe, se informa el error
    IF valor IS NULL THEN
        RAISE EXCEPTION 'No existe el registro con codigo %', p1_id_permiso;
    END IF;

    -- Se retorna el codigo del registro modificado
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION MODIFICAR PERMISO ----



-- ============================================================
-- FUNCION LISTADO PERMISO
-- SE UTILIZA LA FUNCION PARA LISTAR LOS REGISTROS DE LA TABLA PERMISOS
-- NOTA: version corregida, sin bucle FOR: se retorna directamente
--       el SELECT de la tabla.
-- ============================================================
-- DROP FUNCTION public.permisos_listado();

CREATE OR REPLACE FUNCTION public.permisos_listado()
    RETURNS SETOF public.permisos  -- TIPO DE RETORNO DE LA FUNCION
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
BEGIN  -- Se inicia el bloque de la funcion
    -- Se retornan directamente todos los registros de la tabla
    RETURN QUERY
    SELECT * FROM public.permisos
    ORDER BY id_permiso;  -- se lista ordenado por codigo
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION
-- FIN FUNCION LISTADO PERMISO ----



-- ============================================================
-- FUNCION ELIMINAR PERMISO
-- SE UTILIZA LA FUNCION PARA ELIMINAR UN REGISTRO EN LA TABLA PERMISOS
-- NOTA: aqui SI se envia p1_id_permiso desde el front, con el
--       codigo del registro seleccionado en la lista.
-- ============================================================
-- DROP FUNCTION public.permisos_eliminar(integer);

CREATE OR REPLACE FUNCTION public.permisos_eliminar(
    p1_id_permiso integer)
    RETURNS integer
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN  -- Se inicia el bloque de la funcion
    DELETE FROM public.permisos
    WHERE id_permiso = p1_id_permiso  -- WHERE especifica el registro a eliminar
    RETURNING id_permiso INTO valor;

    -- Validacion: si el codigo no existe, se informa el error
    IF valor IS NULL THEN
        RAISE EXCEPTION 'No existe el registro con codigo %', p1_id_permiso;
    END IF;

    -- Se retorna el codigo del registro eliminado
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION ELIMINAR PERMISO ----



-- ============================================================
-- FUNCION AGREGAR ROL_PERMISO
-- SE UTILIZA LA FUNCION PARA AGREGAR UN REGISTRO A LA TABLA ROLES_PERMISOS
-- NOTA: esta tabla tiene PK compuesta (fk_rol, fk_permiso) y NO tiene
--       SERIAL, por lo que se envia la pareja completa desde el front.
-- ============================================================
-- DROP FUNCTION public.roles_permisos_agregar(integer, integer);

CREATE OR REPLACE FUNCTION public.roles_permisos_agregar(
    p1_fk_rol integer,
    p2_fk_permiso integer)
    RETURNS integer
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN
    INSERT INTO public.roles_permisos(
        fk_rol,
        fk_permiso)
    VALUES(
        p1_fk_rol,
        p2_fk_permiso)
    RETURNING fk_permiso INTO valor;  -- captura el permiso asignado

    -- Se retorna el permiso asignado al rol (util para el front)
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION AGREGAR ROL_PERMISO ----



-- ============================================================
-- FUNCION MODIFICAR ROL_PERMISO
-- SE UTILIZA LA FUNCION PARA MODIFICAR UN REGISTRO EN LA TABLA ROLES_PERMISOS
-- NOTA: se envia la pareja (fk_rol, permiso actual) y el permiso nuevo
--       al que se quiere cambiar.
-- ============================================================
-- DROP FUNCTION public.roles_permisos_modificar(integer, integer, integer);

CREATE OR REPLACE FUNCTION public.roles_permisos_modificar(
    p1_fk_rol integer,
    p2_fk_permiso_actual integer,
    p3_fk_permiso_nuevo integer)
    RETURNS integer
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN
    -- Se actualiza la tabla roles_permisos con el nuevo permiso
    UPDATE public.roles_permisos SET
        fk_permiso = p3_fk_permiso_nuevo
    WHERE fk_rol = p1_fk_rol
      AND fk_permiso = p2_fk_permiso_actual  -- WHERE especifica el registro a modificar
    RETURNING fk_permiso INTO valor;

    -- Validacion: si la pareja no existe, se informa el error
    IF valor IS NULL THEN
        RAISE EXCEPTION 'No existe el registro con rol % y permiso %', p1_fk_rol, p2_fk_permiso_actual;
    END IF;

    -- Se retorna el permiso nuevo del registro modificado
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION MODIFICAR ROL_PERMISO ----



-- ============================================================
-- FUNCION LISTADO ROL_PERMISO
-- SE UTILIZA LA FUNCION PARA LISTAR LOS REGISTROS DE LA TABLA ROLES_PERMISOS
-- NOTA: version corregida, sin bucle FOR: se retorna directamente
--       el SELECT de la tabla.
-- ============================================================
-- DROP FUNCTION public.roles_permisos_listado();

CREATE OR REPLACE FUNCTION public.roles_permisos_listado()
    RETURNS SETOF public.roles_permisos  -- TIPO DE RETORNO DE LA FUNCION
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
BEGIN  -- Se inicia el bloque de la funcion
    -- Se retornan directamente todos los registros de la tabla
    RETURN QUERY
    SELECT * FROM public.roles_permisos
    ORDER BY fk_rol, fk_permiso;  -- se lista ordenado por la PK compuesta
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION
-- FIN FUNCION LISTADO ROL_PERMISO ----



-- ============================================================
-- FUNCION ELIMINAR ROL_PERMISO
-- SE UTILIZA LA FUNCION PARA ELIMINAR UN REGISTRO EN LA TABLA ROLES_PERMISOS
-- NOTA: se envia la pareja (fk_rol, fk_permiso) del registro seleccionado.
-- ============================================================
-- DROP FUNCTION public.roles_permisos_eliminar(integer, integer);

CREATE OR REPLACE FUNCTION public.roles_permisos_eliminar(
    p1_fk_rol integer,
    p2_fk_permiso integer)
    RETURNS integer
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN  -- Se inicia el bloque de la funcion
    DELETE FROM public.roles_permisos
    WHERE fk_rol = p1_fk_rol
      AND fk_permiso = p2_fk_permiso  -- WHERE especifica el registro a eliminar
    RETURNING fk_permiso INTO valor;

    -- Validacion: si la pareja no existe, se informa el error
    IF valor IS NULL THEN
        RAISE EXCEPTION 'No existe el registro con rol % y permiso %', p1_fk_rol, p2_fk_permiso;
    END IF;

    -- Se retorna el permiso del registro eliminado
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION ELIMINAR ROL_PERMISO ----



-- ============================================================
-- FUNCION AGREGAR UBICACION
-- SE UTILIZA LA FUNCION PARA AGREGAR UN REGISTRO A LA TABLA UBICACIONES
-- NOTA: esta tabla tiene PK TEXT (sin SERIAL), por lo que SI se envia
--       el codigo (id_ubicacion) desde el front y la funcion lo retorna.
-- NOTA: al crear la ubicacion, el trigger de la BD abre automaticamente
--       las filas de stock de esa ubicacion para todas las variantes.
-- ============================================================
-- DROP FUNCTION public.ubicaciones_agregar(character varying, character varying);

CREATE OR REPLACE FUNCTION public.ubicaciones_agregar(
    p1_id_ubicacion character varying,
    p2_nombre character varying)
    RETURNS character varying  -- retorna el codigo enviado (PK TEXT)
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor character varying;
BEGIN
    INSERT INTO public.ubicaciones(
        id_ubicacion,
        nombre)
    VALUES(
        p1_id_ubicacion,
        p2_nombre)
    RETURNING id_ubicacion INTO valor;  -- captura el codigo insertado

    -- Se retorna el codigo recien creado (util para el front)
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION AGREGAR UBICACION ----



-- ============================================================
-- FUNCION MODIFICAR UBICACION
-- SE UTILIZA LA FUNCION PARA MODIFICAR UN REGISTRO EN LA TABLA UBICACIONES
-- NOTA: aqui SI se envia p1_id_ubicacion desde el front, con el
--       codigo del registro seleccionado en la lista.
-- ============================================================
-- DROP FUNCTION public.ubicaciones_modificar(character varying, character varying);

CREATE OR REPLACE FUNCTION public.ubicaciones_modificar(
    p1_id_ubicacion character varying,
    p2_nombre character varying)
    RETURNS character varying
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor character varying;
BEGIN
    -- Se actualiza la tabla ubicaciones con los nuevos valores
    UPDATE public.ubicaciones SET
        nombre = p2_nombre
    WHERE id_ubicacion = p1_id_ubicacion  -- WHERE especifica el registro a modificar
    RETURNING id_ubicacion INTO valor;

    -- Validacion: si el codigo no existe, se informa el error
    IF valor IS NULL THEN
        RAISE EXCEPTION 'No existe el registro con codigo %', p1_id_ubicacion;
    END IF;

    -- Se retorna el codigo del registro modificado
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION MODIFICAR UBICACION ----



-- ============================================================
-- FUNCION LISTADO UBICACION
-- SE UTILIZA LA FUNCION PARA LISTAR LOS REGISTROS DE LA TABLA UBICACIONES
-- NOTA: version corregida, sin bucle FOR: se retorna directamente
--       el SELECT de la tabla.
-- ============================================================
-- DROP FUNCTION public.ubicaciones_listado();

CREATE OR REPLACE FUNCTION public.ubicaciones_listado()
    RETURNS SETOF public.ubicaciones  -- TIPO DE RETORNO DE LA FUNCION
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
BEGIN  -- Se inicia el bloque de la funcion
    -- Se retornan directamente todos los registros de la tabla
    RETURN QUERY
    SELECT * FROM public.ubicaciones
    ORDER BY id_ubicacion;  -- se lista ordenado por codigo
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION
-- FIN FUNCION LISTADO UBICACION ----



-- ============================================================
-- FUNCION ELIMINAR UBICACION
-- SE UTILIZA LA FUNCION PARA ELIMINAR UN REGISTRO EN LA TABLA UBICACIONES
-- NOTA: aqui SI se envia p1_id_ubicacion desde el front, con el
--       codigo del registro seleccionado en la lista.
-- NOTA: la BD no permitira eliminar la ubicacion si tiene stock,
--       unidades o movimientos asociados (claves foraneas).
-- ============================================================
-- DROP FUNCTION public.ubicaciones_eliminar(character varying);

CREATE OR REPLACE FUNCTION public.ubicaciones_eliminar(
    p1_id_ubicacion character varying)
    RETURNS character varying
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor character varying;
BEGIN  -- Se inicia el bloque de la funcion
    DELETE FROM public.ubicaciones
    WHERE id_ubicacion = p1_id_ubicacion  -- WHERE especifica el registro a eliminar
    RETURNING id_ubicacion INTO valor;

    -- Validacion: si el codigo no existe, se informa el error
    IF valor IS NULL THEN
        RAISE EXCEPTION 'No existe el registro con codigo %', p1_id_ubicacion;
    END IF;

    -- Se retorna el codigo del registro eliminado
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION ELIMINAR UBICACION ----



-- ============================================================
-- FUNCION AGREGAR USUARIO
-- SE UTILIZA LA FUNCION PARA AGREGAR UN REGISTRO A LA TABLA USUARIOS
-- NOTA: NO se envia el codigo desde el front. La secuencia SERIAL
--       genera el codigo y la funcion lo retorna.
-- NOTA: la columna ultimo_acceso NO se envia desde el front
--       (queda NULL hasta el primer login).
-- NOTA: fk_ubicacion es la sucursal donde trabaja el operador
--       (NULL para administradores).
-- ============================================================
-- DROP FUNCTION public.usuarios_agregar(character varying, character varying, character varying, character varying, character varying, integer, character varying, character varying);

CREATE OR REPLACE FUNCTION public.usuarios_agregar(
    p1_nombre character varying,
    p2_apellidos character varying,
    p3_usuario character varying,
    p4_correo character varying,
    p5_contrasena character varying,
    p6_fk_rol integer,
    p7_fk_ubicacion character varying,
    p8_estado_usu character varying)
    RETURNS integer  -- retorna el codigo generado por la secuencia
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN
    INSERT INTO public.usuarios(
        nombre,
        apellidos,
        usuario,
        correo,
        contrasena,
        fk_rol,
        fk_ubicacion,
        estado_usu)
    VALUES(
        p1_nombre,
        p2_apellidos,
        p3_usuario,
        p4_correo,
        p5_contrasena,
        p6_fk_rol,
        p7_fk_ubicacion,
        p8_estado_usu)
    RETURNING id_usuario INTO valor;  -- captura el codigo autogenerado

    -- Se retorna el codigo recien creado (util para el front)
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION AGREGAR USUARIO ----



-- ============================================================
-- FUNCION MODIFICAR USUARIO
-- SE UTILIZA LA FUNCION PARA MODIFICAR UN REGISTRO EN LA TABLA USUARIOS
-- NOTA: aqui SI se envia p1_id_usuario desde el front, con el
--       codigo del registro seleccionado en la lista.
-- ============================================================
-- DROP FUNCTION public.usuarios_modificar(integer, character varying, character varying, character varying, character varying, character varying, integer, character varying, character varying);

CREATE OR REPLACE FUNCTION public.usuarios_modificar(
    p1_id_usuario integer,
    p2_nombre character varying,
    p3_apellidos character varying,
    p4_usuario character varying,
    p5_correo character varying,
    p6_contrasena character varying,
    p7_fk_rol integer,
    p8_fk_ubicacion character varying,
    p9_estado_usu character varying)
    RETURNS integer
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN
    -- Se actualiza la tabla usuarios con los nuevos valores
    UPDATE public.usuarios SET
        nombre = p2_nombre,
        apellidos = p3_apellidos,
        usuario = p4_usuario,
        correo = p5_correo,
        contrasena = p6_contrasena,
        fk_rol = p7_fk_rol,
        fk_ubicacion = p8_fk_ubicacion,
        estado_usu = p9_estado_usu
    WHERE id_usuario = p1_id_usuario  -- WHERE especifica el registro a modificar
    RETURNING id_usuario INTO valor;

    -- Validacion: si el codigo no existe, se informa el error
    IF valor IS NULL THEN
        RAISE EXCEPTION 'No existe el registro con codigo %', p1_id_usuario;
    END IF;

    -- Se retorna el codigo del registro modificado
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION MODIFICAR USUARIO ----



-- ============================================================
-- FUNCION LISTADO USUARIO
-- SE UTILIZA LA FUNCION PARA LISTAR LOS REGISTROS DE LA TABLA USUARIOS
-- NOTA: version corregida, sin bucle FOR: se retorna directamente
--       el SELECT de la tabla.
-- ============================================================
-- DROP FUNCTION public.usuarios_listado();

CREATE OR REPLACE FUNCTION public.usuarios_listado()
    RETURNS SETOF public.usuarios  -- TIPO DE RETORNO DE LA FUNCION
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
BEGIN  -- Se inicia el bloque de la funcion
    -- Se retornan directamente todos los registros de la tabla
    RETURN QUERY
    SELECT * FROM public.usuarios
    ORDER BY id_usuario;  -- se lista ordenado por codigo
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION
-- FIN FUNCION LISTADO USUARIO ----



-- ============================================================
-- FUNCION ELIMINAR USUARIO
-- SE UTILIZA LA FUNCION PARA ELIMINAR UN REGISTRO EN LA TABLA USUARIOS
-- NOTA: aqui SI se envia p1_id_usuario desde el front, con el
--       codigo del registro seleccionado en la lista.
-- ============================================================
-- DROP FUNCTION public.usuarios_eliminar(integer);

CREATE OR REPLACE FUNCTION public.usuarios_eliminar(
    p1_id_usuario integer)
    RETURNS integer
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN  -- Se inicia el bloque de la funcion
    DELETE FROM public.usuarios
    WHERE id_usuario = p1_id_usuario  -- WHERE especifica el registro a eliminar
    RETURNING id_usuario INTO valor;

    -- Validacion: si el codigo no existe, se informa el error
    IF valor IS NULL THEN
        RAISE EXCEPTION 'No existe el registro con codigo %', p1_id_usuario;
    END IF;

    -- Se retorna el codigo del registro eliminado
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION ELIMINAR USUARIO ----


-- ============================================================
-- FUNCION AGREGAR CLIENTE
-- SE UTILIZA LA FUNCION PARA AGREGAR UN REGISTRO A LA TABLA CLIENTES
-- NOTA: NO se envia el codigo desde el front. La secuencia SERIAL
--       genera el codigo y la funcion lo retorna.
-- ============================================================
-- DROP FUNCTION public.clientes_agregar(character varying, character varying, tipo_documento_enum, character varying, character varying, character varying, character varying, character varying);

CREATE OR REPLACE FUNCTION public.clientes_agregar(
    p1_nombre character varying,
    p2_apellidos character varying,
    p3_tipo_documento tipo_documento_enum,
    p4_numero_documento character varying,
    p5_telefono character varying,
    p6_correo character varying,
    p7_direccion character varying,
    p8_estado_cli character varying)
    RETURNS integer  -- retorna el codigo generado por la secuencia
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN
    INSERT INTO public.clientes(
        nombre,
        apellidos,
        tipo_documento,
        numero_documento,
        telefono,
        correo,
        direccion,
        estado_cli)
    VALUES(
        p1_nombre,
        p2_apellidos,
        p3_tipo_documento,
        p4_numero_documento,
        p5_telefono,
        p6_correo,
        p7_direccion,
        p8_estado_cli)
    RETURNING id_cliente INTO valor;  -- captura el codigo autogenerado

    -- Se retorna el codigo recien creado (util para el front)
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION AGREGAR CLIENTE ----



-- ============================================================
-- FUNCION MODIFICAR CLIENTE
-- SE UTILIZA LA FUNCION PARA MODIFICAR UN REGISTRO EN LA TABLA CLIENTES
-- NOTA: aqui SI se envia p1_id_cliente desde el front, con el
--       codigo del registro seleccionado en la lista.
-- ============================================================
-- DROP FUNCTION public.clientes_modificar(integer, character varying, character varying, tipo_documento_enum, character varying, character varying, character varying, character varying, character varying);

CREATE OR REPLACE FUNCTION public.clientes_modificar(
    p1_id_cliente integer,
    p2_nombre character varying,
    p3_apellidos character varying,
    p4_tipo_documento tipo_documento_enum,
    p5_numero_documento character varying,
    p6_telefono character varying,
    p7_correo character varying,
    p8_direccion character varying,
    p9_estado_cli character varying)
    RETURNS integer
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN
    -- Se actualiza la tabla clientes con los nuevos valores
    UPDATE public.clientes SET
        nombre = p2_nombre,
        apellidos = p3_apellidos,
        tipo_documento = p4_tipo_documento,
        numero_documento = p5_numero_documento,
        telefono = p6_telefono,
        correo = p7_correo,
        direccion = p8_direccion,
        estado_cli = p9_estado_cli
    WHERE id_cliente = p1_id_cliente  -- WHERE especifica el registro a modificar
    RETURNING id_cliente INTO valor;

    -- Validacion: si el codigo no existe, se informa el error
    IF valor IS NULL THEN
        RAISE EXCEPTION 'No existe el registro con codigo %', p1_id_cliente;
    END IF;

    -- Se retorna el codigo del registro modificado
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION MODIFICAR CLIENTE ----



-- ============================================================
-- FUNCION LISTADO CLIENTE
-- SE UTILIZA LA FUNCION PARA LISTAR LOS REGISTROS DE LA TABLA CLIENTES
-- NOTA: version corregida, sin bucle FOR: se retorna directamente
--       el SELECT de la tabla.
-- ============================================================
-- DROP FUNCTION public.clientes_listado();

CREATE OR REPLACE FUNCTION public.clientes_listado()
    RETURNS SETOF public.clientes  -- TIPO DE RETORNO DE LA FUNCION
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
BEGIN  -- Se inicia el bloque de la funcion
    -- Se retornan directamente todos los registros de la tabla
    RETURN QUERY
    SELECT * FROM public.clientes
    ORDER BY id_cliente;  -- se lista ordenado por codigo
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION
-- FIN FUNCION LISTADO CLIENTE ----



-- ============================================================
-- FUNCION ELIMINAR CLIENTE
-- SE UTILIZA LA FUNCION PARA ELIMINAR UN REGISTRO EN LA TABLA CLIENTES
-- NOTA: aqui SI se envia p1_id_cliente desde el front, con el
--       codigo del registro seleccionado en la lista.
-- ============================================================
-- DROP FUNCTION public.clientes_eliminar(integer);

CREATE OR REPLACE FUNCTION public.clientes_eliminar(
    p1_id_cliente integer)
    RETURNS integer
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN  -- Se inicia el bloque de la funcion
    DELETE FROM public.clientes
    WHERE id_cliente = p1_id_cliente  -- WHERE especifica el registro a eliminar
    RETURNING id_cliente INTO valor;

    -- Validacion: si el codigo no existe, se informa el error
    IF valor IS NULL THEN
        RAISE EXCEPTION 'No existe el registro con codigo %', p1_id_cliente;
    END IF;

    -- Se retorna el codigo del registro eliminado
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION ELIMINAR CLIENTE ----



-- ============================================================
-- FUNCION AGREGAR PROVEEDOR
-- SE UTILIZA LA FUNCION PARA AGREGAR UN REGISTRO A LA TABLA PROVEEDORES
-- NOTA: NO se envia el codigo desde el front. La secuencia SERIAL
--       genera el codigo y la funcion lo retorna.
-- ============================================================
-- DROP FUNCTION public.proveedores_agregar(character varying, character varying, tipo_documento_enum, character varying, character varying, character varying, character varying, character varying);

CREATE OR REPLACE FUNCTION public.proveedores_agregar(
    p1_nombre_o_empresa character varying,
    p2_contacto character varying,
    p3_tipo_documento tipo_documento_enum,
    p4_numero_documento character varying,
    p5_telefono character varying,
    p6_correo character varying,
    p7_direccion character varying,
    p8_estado_prov character varying)
    RETURNS integer  -- retorna el codigo generado por la secuencia
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN
    INSERT INTO public.proveedores(
        nombre_o_empresa,
        contacto,
        tipo_documento,
        numero_documento,
        telefono,
        correo,
        direccion,
        estado_prov)
    VALUES(
        p1_nombre_o_empresa,
        p2_contacto,
        p3_tipo_documento,
        p4_numero_documento,
        p5_telefono,
        p6_correo,
        p7_direccion,
        p8_estado_prov)
    RETURNING id_proveedor INTO valor;  -- captura el codigo autogenerado

    -- Se retorna el codigo recien creado (util para el front)
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION AGREGAR PROVEEDOR ----



-- ============================================================
-- FUNCION MODIFICAR PROVEEDOR
-- SE UTILIZA LA FUNCION PARA MODIFICAR UN REGISTRO EN LA TABLA PROVEEDORES
-- NOTA: aqui SI se envia p1_id_proveedor desde el front, con el
--       codigo del registro seleccionado en la lista.
-- ============================================================
-- DROP FUNCTION public.proveedores_modificar(integer, character varying, character varying, tipo_documento_enum, character varying, character varying, character varying, character varying, character varying);

CREATE OR REPLACE FUNCTION public.proveedores_modificar(
    p1_id_proveedor integer,
    p2_nombre_o_empresa character varying,
    p3_contacto character varying,
    p4_tipo_documento tipo_documento_enum,
    p5_numero_documento character varying,
    p6_telefono character varying,
    p7_correo character varying,
    p8_direccion character varying,
    p9_estado_prov character varying)
    RETURNS integer
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN
    -- Se actualiza la tabla proveedores con los nuevos valores
    UPDATE public.proveedores SET
        nombre_o_empresa = p2_nombre_o_empresa,
        contacto = p3_contacto,
        tipo_documento = p4_tipo_documento,
        numero_documento = p5_numero_documento,
        telefono = p6_telefono,
        correo = p7_correo,
        direccion = p8_direccion,
        estado_prov = p9_estado_prov
    WHERE id_proveedor = p1_id_proveedor  -- WHERE especifica el registro a modificar
    RETURNING id_proveedor INTO valor;

    -- Validacion: si el codigo no existe, se informa el error
    IF valor IS NULL THEN
        RAISE EXCEPTION 'No existe el registro con codigo %', p1_id_proveedor;
    END IF;

    -- Se retorna el codigo del registro modificado
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION MODIFICAR PROVEEDOR ----



-- ============================================================
-- FUNCION LISTADO PROVEEDOR
-- SE UTILIZA LA FUNCION PARA LISTAR LOS REGISTROS DE LA TABLA PROVEEDORES
-- NOTA: version corregida, sin bucle FOR: se retorna directamente
--       el SELECT de la tabla.
-- ============================================================
-- DROP FUNCTION public.proveedores_listado();

CREATE OR REPLACE FUNCTION public.proveedores_listado()
    RETURNS SETOF public.proveedores  -- TIPO DE RETORNO DE LA FUNCION
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
BEGIN  -- Se inicia el bloque de la funcion
    -- Se retornan directamente todos los registros de la tabla
    RETURN QUERY
    SELECT * FROM public.proveedores
    ORDER BY id_proveedor;  -- se lista ordenado por codigo
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION
-- FIN FUNCION LISTADO PROVEEDOR ----



-- ============================================================
-- FUNCION ELIMINAR PROVEEDOR
-- SE UTILIZA LA FUNCION PARA ELIMINAR UN REGISTRO EN LA TABLA PROVEEDORES
-- NOTA: aqui SI se envia p1_id_proveedor desde el front, con el
--       codigo del registro seleccionado en la lista.
-- ============================================================
-- DROP FUNCTION public.proveedores_eliminar(integer);

CREATE OR REPLACE FUNCTION public.proveedores_eliminar(
    p1_id_proveedor integer)
    RETURNS integer
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN  -- Se inicia el bloque de la funcion
    DELETE FROM public.proveedores
    WHERE id_proveedor = p1_id_proveedor  -- WHERE especifica el registro a eliminar
    RETURNING id_proveedor INTO valor;

    -- Validacion: si el codigo no existe, se informa el error
    IF valor IS NULL THEN
        RAISE EXCEPTION 'No existe el registro con codigo %', p1_id_proveedor;
    END IF;

    -- Se retorna el codigo del registro eliminado
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION ELIMINAR PROVEEDOR ----



-- ============================================================
-- FUNCION AGREGAR CATEGORIA_PRODUCTO
-- SE UTILIZA LA FUNCION PARA AGREGAR UN REGISTRO A LA TABLA CATEGORIA_PRODUCTOS
-- NOTA: NO se envia el codigo desde el front. La secuencia SERIAL
--       genera el codigo y la funcion lo retorna.
-- ============================================================
-- DROP FUNCTION public.categoria_productos_agregar(character varying, character varying, character varying);

CREATE OR REPLACE FUNCTION public.categoria_productos_agregar(
    p1_nombre character varying,
    p2_descripcion character varying,
    p3_estado_cat character varying)
    RETURNS integer  -- retorna el codigo generado por la secuencia
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN
    INSERT INTO public.categoria_productos(
        nombre,
        descripcion,
        estado_cat)
    VALUES(
        p1_nombre,
        p2_descripcion,
        p3_estado_cat)
    RETURNING id_categoria INTO valor;  -- captura el codigo autogenerado

    -- Se retorna el codigo recien creado (util para el front)
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION AGREGAR CATEGORIA_PRODUCTO ----



-- ============================================================
-- FUNCION MODIFICAR CATEGORIA_PRODUCTO
-- SE UTILIZA LA FUNCION PARA MODIFICAR UN REGISTRO EN LA TABLA CATEGORIA_PRODUCTOS
-- NOTA: aqui SI se envia p1_id_categoria desde el front, con el
--       codigo del registro seleccionado en la lista.
-- ============================================================
-- DROP FUNCTION public.categoria_productos_modificar(integer, character varying, character varying, character varying);

CREATE OR REPLACE FUNCTION public.categoria_productos_modificar(
    p1_id_categoria integer,
    p2_nombre character varying,
    p3_descripcion character varying,
    p4_estado_cat character varying)
    RETURNS integer
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN
    -- Se actualiza la tabla categoria_productos con los nuevos valores
    UPDATE public.categoria_productos SET
        nombre = p2_nombre,
        descripcion = p3_descripcion,
        estado_cat = p4_estado_cat
    WHERE id_categoria = p1_id_categoria  -- WHERE especifica el registro a modificar
    RETURNING id_categoria INTO valor;

    -- Validacion: si el codigo no existe, se informa el error
    IF valor IS NULL THEN
        RAISE EXCEPTION 'No existe el registro con codigo %', p1_id_categoria;
    END IF;

    -- Se retorna el codigo del registro modificado
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION MODIFICAR CATEGORIA_PRODUCTO ----



-- ============================================================
-- FUNCION LISTADO CATEGORIA_PRODUCTO
-- SE UTILIZA LA FUNCION PARA LISTAR LOS REGISTROS DE LA TABLA CATEGORIA_PRODUCTOS
-- NOTA: version corregida, sin bucle FOR: se retorna directamente
--       el SELECT de la tabla.
-- ============================================================
-- DROP FUNCTION public.categoria_productos_listado();

CREATE OR REPLACE FUNCTION public.categoria_productos_listado()
    RETURNS SETOF public.categoria_productos  -- TIPO DE RETORNO DE LA FUNCION
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
BEGIN  -- Se inicia el bloque de la funcion
    -- Se retornan directamente todos los registros de la tabla
    RETURN QUERY
    SELECT * FROM public.categoria_productos
    ORDER BY id_categoria;  -- se lista ordenado por codigo
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION
-- FIN FUNCION LISTADO CATEGORIA_PRODUCTO ----



-- ============================================================
-- FUNCION ELIMINAR CATEGORIA_PRODUCTO
-- SE UTILIZA LA FUNCION PARA ELIMINAR UN REGISTRO EN LA TABLA CATEGORIA_PRODUCTOS
-- NOTA: aqui SI se envia p1_id_categoria desde el front, con el
--       codigo del registro seleccionado en la lista.
-- ============================================================
-- DROP FUNCTION public.categoria_productos_eliminar(integer);

CREATE OR REPLACE FUNCTION public.categoria_productos_eliminar(
    p1_id_categoria integer)
    RETURNS integer
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN  -- Se inicia el bloque de la funcion
    DELETE FROM public.categoria_productos
    WHERE id_categoria = p1_id_categoria  -- WHERE especifica el registro a eliminar
    RETURNING id_categoria INTO valor;

    -- Validacion: si el codigo no existe, se informa el error
    IF valor IS NULL THEN
        RAISE EXCEPTION 'No existe el registro con codigo %', p1_id_categoria;
    END IF;

    -- Se retorna el codigo del registro eliminado
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION ELIMINAR CATEGORIA_PRODUCTO ----



-- ============================================================
-- FUNCION AGREGAR PRODUCTO
-- SE UTILIZA LA FUNCION PARA AGREGAR UN REGISTRO A LA TABLA PRODUCTOS
-- NOTA: esta tabla tiene PK TEXT (codigo VARCHAR, sin SERIAL), por lo
--       que SI se envia el codigo desde el front y la funcion lo retorna.
-- NOTA: p6_requiere_serial = TRUE para motos (control por serial),
--       FALSE para accesorios/repuestos (control por cantidad).
-- ============================================================
-- DROP FUNCTION public.productos_agregar(character varying, character varying, character varying, integer, integer, boolean, numeric, numeric, character varying);

CREATE OR REPLACE FUNCTION public.productos_agregar(
    p1_codigo character varying,
    p2_nombre character varying,
    p3_descripcion character varying,
    p4_fk_categoria integer,
    p5_fk_proveedor integer,
    p6_requiere_serial boolean,
    p7_precio_compra_base numeric,
    p8_precio_venta_base numeric,
    p9_estado_prod character varying)
    RETURNS character varying  -- retorna el codigo enviado (PK TEXT)
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor character varying;
BEGIN
    INSERT INTO public.productos(
        codigo,
        nombre,
        descripcion,
        fk_categoria,
        fk_proveedor,
        requiere_serial,
        precio_compra_base,
        precio_venta_base,
        estado_prod)
    VALUES(
        p1_codigo,
        p2_nombre,
        p3_descripcion,
        p4_fk_categoria,
        p5_fk_proveedor,
        p6_requiere_serial,
        p7_precio_compra_base,
        p8_precio_venta_base,
        p9_estado_prod)
    RETURNING codigo INTO valor;  -- captura el codigo insertado

    -- Se retorna el codigo recien creado (util para el front)
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION AGREGAR PRODUCTO ----



-- ============================================================
-- FUNCION MODIFICAR PRODUCTO
-- SE UTILIZA LA FUNCION PARA MODIFICAR UN REGISTRO EN LA TABLA PRODUCTOS
-- NOTA: aqui SI se envia p1_codigo desde el front, con el
--       codigo del registro seleccionado en la lista.
-- ============================================================
-- DROP FUNCTION public.productos_modificar(character varying, character varying, character varying, character varying, integer, integer, boolean, numeric, numeric, character varying);

CREATE OR REPLACE FUNCTION public.productos_modificar(
    p1_codigo character varying,
    p2_nombre character varying,
    p3_descripcion character varying,
    p4_fk_categoria integer,
    p5_fk_proveedor integer,
    p6_requiere_serial boolean,
    p7_precio_compra_base numeric,
    p8_precio_venta_base numeric,
    p9_estado_prod character varying)
    RETURNS character varying
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor character varying;
BEGIN
    -- Se actualiza la tabla productos con los nuevos valores
    UPDATE public.productos SET
        nombre = p2_nombre,
        descripcion = p3_descripcion,
        fk_categoria = p4_fk_categoria,
        fk_proveedor = p5_fk_proveedor,
        requiere_serial = p6_requiere_serial,
        precio_compra_base = p7_precio_compra_base,
        precio_venta_base = p8_precio_venta_base,
        estado_prod = p9_estado_prod
    WHERE codigo = p1_codigo  -- WHERE especifica el registro a modificar
    RETURNING codigo INTO valor;

    -- Validacion: si el codigo no existe, se informa el error
    IF valor IS NULL THEN
        RAISE EXCEPTION 'No existe el registro con codigo %', p1_codigo;
    END IF;

    -- Se retorna el codigo del registro modificado
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION MODIFICAR PRODUCTO ----



-- ============================================================
-- FUNCION LISTADO PRODUCTO
-- SE UTILIZA LA FUNCION PARA LISTAR LOS REGISTROS DE LA TABLA PRODUCTOS
-- NOTA: version corregida, sin bucle FOR: se retorna directamente
--       el SELECT de la tabla.
-- ============================================================
-- DROP FUNCTION public.productos_listado();

CREATE OR REPLACE FUNCTION public.productos_listado()
    RETURNS SETOF public.productos  -- TIPO DE RETORNO DE LA FUNCION
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
BEGIN  -- Se inicia el bloque de la funcion
    -- Se retornan directamente todos los registros de la tabla
    RETURN QUERY
    SELECT * FROM public.productos
    ORDER BY codigo;  -- se lista ordenado por codigo
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION
-- FIN FUNCION LISTADO PRODUCTO ----



-- ============================================================
-- FUNCION ELIMINAR PRODUCTO
-- SE UTILIZA LA FUNCION PARA ELIMINAR UN REGISTRO EN LA TABLA PRODUCTOS
-- NOTA: aqui SI se envia p1_codigo desde el front, con el
--       codigo del registro seleccionado en la lista.
-- ============================================================
-- DROP FUNCTION public.productos_eliminar(character varying);

CREATE OR REPLACE FUNCTION public.productos_eliminar(
    p1_codigo character varying)
    RETURNS character varying
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor character varying;
BEGIN  -- Se inicia el bloque de la funcion
    DELETE FROM public.productos
    WHERE codigo = p1_codigo  -- WHERE especifica el registro a eliminar
    RETURNING codigo INTO valor;

    -- Validacion: si el codigo no existe, se informa el error
    IF valor IS NULL THEN
        RAISE EXCEPTION 'No existe el registro con codigo %', p1_codigo;
    END IF;

    -- Se retorna el codigo del registro eliminado
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION ELIMINAR PRODUCTO ----



-- ============================================================
-- FUNCION AGREGAR PRODUCTO_VARIANTE
-- SE UTILIZA LA FUNCION PARA AGREGAR UN REGISTRO A LA TABLA PRODUCTO_VARIANTES
-- NOTA: NO se envia el codigo desde el front. La secuencia SERIAL
--       genera el codigo y la funcion lo retorna.
-- NOTA: al crear la variante, el trigger de la BD abre automaticamente
--       sus filas de stock en todas las ubicaciones (en cero).
-- NOTA: las variantes de moto usan cilindrada / color / anio_modelo
--       (equivalente a talla/color de la tienda de ropa).
-- ============================================================
-- DROP FUNCTION public.producto_variantes_agregar(character varying, character varying, character varying, integer, character varying, integer, character varying);

CREATE OR REPLACE FUNCTION public.producto_variantes_agregar(
    p1_fk_producto character varying,
    p2_cilindrada character varying,
    p3_color character varying,
    p4_anio_modelo integer,
    p5_codigo_barras character varying,
    p6_stock_minimo integer,
    p7_estado_variante character varying)
    RETURNS integer  -- retorna el codigo generado por la secuencia
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN
    INSERT INTO public.producto_variantes(
        fk_producto,
        cilindrada,
        color,
        anio_modelo,
        codigo_barras,
        stock_minimo,
        estado_variante)
    VALUES(
        p1_fk_producto,
        p2_cilindrada,
        p3_color,
        p4_anio_modelo,
        p5_codigo_barras,
        p6_stock_minimo,
        p7_estado_variante)
    RETURNING id_variante INTO valor;  -- captura el codigo autogenerado

    -- Se retorna el codigo recien creado (util para el front)
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION AGREGAR PRODUCTO_VARIANTE ----



-- ============================================================
-- FUNCION MODIFICAR PRODUCTO_VARIANTE
-- SE UTILIZA LA FUNCION PARA MODIFICAR UN REGISTRO EN LA TABLA PRODUCTO_VARIANTES
-- NOTA: aqui SI se envia p1_id_variante desde el front, con el
--       codigo del registro seleccionado en la lista.
-- ============================================================
-- DROP FUNCTION public.producto_variantes_modificar(integer, character varying, character varying, character varying, integer, character varying, integer, character varying);

CREATE OR REPLACE FUNCTION public.producto_variantes_modificar(
    p1_id_variante integer,
    p2_fk_producto character varying,
    p3_cilindrada character varying,
    p4_color character varying,
    p5_anio_modelo integer,
    p6_codigo_barras character varying,
    p7_stock_minimo integer,
    p8_estado_variante character varying)
    RETURNS integer
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN
    -- Se actualiza la tabla producto_variantes con los nuevos valores
    UPDATE public.producto_variantes SET
        fk_producto = p2_fk_producto,
        cilindrada = p3_cilindrada,
        color = p4_color,
        anio_modelo = p5_anio_modelo,
        codigo_barras = p6_codigo_barras,
        stock_minimo = p7_stock_minimo,
        estado_variante = p8_estado_variante
    WHERE id_variante = p1_id_variante  -- WHERE especifica el registro a modificar
    RETURNING id_variante INTO valor;

    -- Validacion: si el codigo no existe, se informa el error
    IF valor IS NULL THEN
        RAISE EXCEPTION 'No existe el registro con codigo %', p1_id_variante;
    END IF;

    -- Se retorna el codigo del registro modificado
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION MODIFICAR PRODUCTO_VARIANTE ----



-- ============================================================
-- FUNCION LISTADO PRODUCTO_VARIANTE
-- SE UTILIZA LA FUNCION PARA LISTAR LOS REGISTROS DE LA TABLA PRODUCTO_VARIANTES
-- NOTA: version corregida, sin bucle FOR: se retorna directamente
--       el SELECT de la tabla.
-- ============================================================
-- DROP FUNCTION public.producto_variantes_listado();

CREATE OR REPLACE FUNCTION public.producto_variantes_listado()
    RETURNS SETOF public.producto_variantes  -- TIPO DE RETORNO DE LA FUNCION
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
BEGIN  -- Se inicia el bloque de la funcion
    -- Se retornan directamente todos los registros de la tabla
    RETURN QUERY
    SELECT * FROM public.producto_variantes
    ORDER BY id_variante;  -- se lista ordenado por codigo
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION
-- FIN FUNCION LISTADO PRODUCTO_VARIANTE ----



-- ============================================================
-- FUNCION ELIMINAR PRODUCTO_VARIANTE
-- SE UTILIZA LA FUNCION PARA ELIMINAR UN REGISTRO EN LA TABLA PRODUCTO_VARIANTES
-- NOTA: aqui SI se envia p1_id_variante desde el front, con el
--       codigo del registro seleccionado en la lista.
-- NOTA: la BD no permitira eliminar la variante si tiene stock,
--       unidades o movimientos asociados (claves foraneas).
-- ============================================================
-- DROP FUNCTION public.producto_variantes_eliminar(integer);

CREATE OR REPLACE FUNCTION public.producto_variantes_eliminar(
    p1_id_variante integer)
    RETURNS integer
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN  -- Se inicia el bloque de la funcion
    DELETE FROM public.producto_variantes
    WHERE id_variante = p1_id_variante  -- WHERE especifica el registro a eliminar
    RETURNING id_variante INTO valor;

    -- Validacion: si el codigo no existe, se informa el error
    IF valor IS NULL THEN
        RAISE EXCEPTION 'No existe el registro con codigo %', p1_id_variante;
    END IF;

    -- Se retorna el codigo del registro eliminado
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION ELIMINAR PRODUCTO_VARIANTE ----


-- ============================================================
-- FUNCION AGREGAR HISTORIAL_PRECIO
-- SE UTILIZA LA FUNCION PARA AGREGAR UN REGISTRO A LA TABLA HISTORIAL_PRECIOS
-- NOTA: NO se envia el codigo desde el front. La secuencia SERIAL
--       genera el codigo y la funcion lo retorna.
-- NOTA: la columna fecha_cambio usa DEFAULT now(), no se envia desde el front.
-- NOTA: fk_producto es el codigo TEXT del producto (no un SERIAL).
-- ============================================================
-- DROP FUNCTION public.historial_precios_agregar(character varying, numeric, numeric, numeric, numeric, integer);

CREATE OR REPLACE FUNCTION public.historial_precios_agregar(
    p1_fk_producto character varying,
    p2_precio_costo_anterior numeric,
    p3_precio_costo_nuevo numeric,
    p4_precio_venta_anterior numeric,
    p5_precio_venta_nuevo numeric,
    p6_fk_usuario integer)
    RETURNS integer  -- retorna el codigo generado por la secuencia
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN
    INSERT INTO public.historial_precios(
        fk_producto,
        precio_costo_anterior,
        precio_costo_nuevo,
        precio_venta_anterior,
        precio_venta_nuevo,
        fk_usuario)
    VALUES(
        p1_fk_producto,
        p2_precio_costo_anterior,
        p3_precio_costo_nuevo,
        p4_precio_venta_anterior,
        p5_precio_venta_nuevo,
        p6_fk_usuario)
    RETURNING id_historial INTO valor;  -- captura el codigo autogenerado

    -- Se retorna el codigo recien creado (util para el front)
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION AGREGAR HISTORIAL_PRECIO ----



-- ============================================================
-- FUNCION MODIFICAR HISTORIAL_PRECIO
-- SE UTILIZA LA FUNCION PARA MODIFICAR UN REGISTRO EN LA TABLA HISTORIAL_PRECIOS
-- NOTA: aqui SI se envia p1_id_historial desde el front, con el
--       codigo del registro seleccionado en la lista.
-- ============================================================
-- DROP FUNCTION public.historial_precios_modificar(integer, character varying, numeric, numeric, numeric, numeric, integer);

CREATE OR REPLACE FUNCTION public.historial_precios_modificar(
    p1_id_historial integer,
    p2_fk_producto character varying,
    p3_precio_costo_anterior numeric,
    p4_precio_costo_nuevo numeric,
    p5_precio_venta_anterior numeric,
    p6_precio_venta_nuevo numeric,
    p7_fk_usuario integer)
    RETURNS integer
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN
    -- Se actualiza la tabla historial_precios con los nuevos valores
    UPDATE public.historial_precios SET
        fk_producto = p2_fk_producto,
        precio_costo_anterior = p3_precio_costo_anterior,
        precio_costo_nuevo = p4_precio_costo_nuevo,
        precio_venta_anterior = p5_precio_venta_anterior,
        precio_venta_nuevo = p6_precio_venta_nuevo,
        fk_usuario = p7_fk_usuario
    WHERE id_historial = p1_id_historial  -- WHERE especifica el registro a modificar
    RETURNING id_historial INTO valor;

    -- Validacion: si el codigo no existe, se informa el error
    IF valor IS NULL THEN
        RAISE EXCEPTION 'No existe el registro con codigo %', p1_id_historial;
    END IF;

    -- Se retorna el codigo del registro modificado
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION MODIFICAR HISTORIAL_PRECIO ----



-- ============================================================
-- FUNCION LISTADO HISTORIAL_PRECIO
-- SE UTILIZA LA FUNCION PARA LISTAR LOS REGISTROS DE LA TABLA HISTORIAL_PRECIOS
-- NOTA: version corregida, sin bucle FOR: se retorna directamente
--       el SELECT de la tabla.
-- ============================================================
-- DROP FUNCTION public.historial_precios_listado();

CREATE OR REPLACE FUNCTION public.historial_precios_listado()
    RETURNS SETOF public.historial_precios  -- TIPO DE RETORNO DE LA FUNCION
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
BEGIN  -- Se inicia el bloque de la funcion
    -- Se retornan directamente todos los registros de la tabla
    RETURN QUERY
    SELECT * FROM public.historial_precios
    ORDER BY id_historial;  -- se lista ordenado por codigo
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION
-- FIN FUNCION LISTADO HISTORIAL_PRECIO ----



-- ============================================================
-- FUNCION ELIMINAR HISTORIAL_PRECIO
-- SE UTILIZA LA FUNCION PARA ELIMINAR UN REGISTRO EN LA TABLA HISTORIAL_PRECIOS
-- NOTA: aqui SI se envia p1_id_historial desde el front, con el
--       codigo del registro seleccionado en la lista.
-- ============================================================
-- DROP FUNCTION public.historial_precios_eliminar(integer);

CREATE OR REPLACE FUNCTION public.historial_precios_eliminar(
    p1_id_historial integer)
    RETURNS integer
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN  -- Se inicia el bloque de la funcion
    DELETE FROM public.historial_precios
    WHERE id_historial = p1_id_historial  -- WHERE especifica el registro a eliminar
    RETURNING id_historial INTO valor;

    -- Validacion: si el codigo no existe, se informa el error
    IF valor IS NULL THEN
        RAISE EXCEPTION 'No existe el registro con codigo %', p1_id_historial;
    END IF;

    -- Se retorna el codigo del registro eliminado
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION ELIMINAR HISTORIAL_PRECIO ----



-- ============================================================
-- FUNCION LISTADO STOCK  (SOLO LECTURA)
-- SE UTILIZA LA FUNCION PARA LISTAR LOS REGISTROS DE LA TABLA STOCK
-- (stock por variante y ubicacion)
--
-- IMPORTANTE: esta tabla la mantiene el motor de kardex (triggers).
-- NO se entregan funciones AGREGAR / MODIFICAR / ELIMINAR a proposito:
-- escribir el stock directamente romperia la consistencia con el
-- kardex y las unidades. Para mover stock use movimientos_agregar
-- (traslados) o las compras/ventas.
-- NOTA: version corregida, sin bucle FOR: se retorna directamente
--       el SELECT de la tabla.
-- ============================================================
-- DROP FUNCTION public.stock_listado();

CREATE OR REPLACE FUNCTION public.stock_listado()
    RETURNS SETOF public.stock  -- TIPO DE RETORNO DE LA FUNCION
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
BEGIN  -- Se inicia el bloque de la funcion
    -- Se retornan directamente todos los registros de la tabla
    RETURN QUERY
    SELECT * FROM public.stock
    ORDER BY fk_variante, fk_ubicacion;  -- se lista ordenado por la PK compuesta
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION
-- FIN FUNCION LISTADO STOCK ----



-- ============================================================
-- FUNCION LISTADO UNIDADES_MOTOS  (SOLO LECTURA)
-- SE UTILIZA LA FUNCION PARA LISTAR LOS REGISTROS DE LA TABLA UNIDADES_MOTOS
-- (una fila por moto fisica: serial, ubicacion, vendida)
--
-- IMPORTANTE: esta tabla la mantiene el motor de kardex (triggers de
-- compras/ventas/traslados) y la funcion fn_identificar_unidades_pendientes.
-- NO se entregan funciones AGREGAR / MODIFICAR / ELIMINAR a proposito.
-- NOTA: version corregida, sin bucle FOR: se retorna directamente
--       el SELECT de la tabla.
-- ============================================================
-- DROP FUNCTION public.unidades_motos_listado();

CREATE OR REPLACE FUNCTION public.unidades_motos_listado()
    RETURNS SETOF public.unidades_motos  -- TIPO DE RETORNO DE LA FUNCION
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
BEGIN  -- Se inicia el bloque de la funcion
    -- Se retornan directamente todos los registros de la tabla
    RETURN QUERY
    SELECT * FROM public.unidades_motos
    ORDER BY id_unidad;  -- se lista ordenado por codigo
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION
-- FIN FUNCION LISTADO UNIDADES_MOTOS ----



-- ============================================================
-- FUNCION AGREGAR MOVIMIENTO (SOLO TRASLADOS)
-- SE UTILIZA LA FUNCION PARA REGISTRAR UN TRASLADO DE MOTOS O
-- ACCESORIOS ENTRE EL DEPOSITO PRINCIPAL Y LAS SUCURSALES.
--
-- IMPORTANTE: las compras y las ventas NO se registran aqui:
-- su kardex se genera automaticamente al insertar los detalles en
-- detalle_compras / detalle_ventas (triggers de la BD). Esta funcion
-- valida que el tipo recibido sea unicamente 'traslado'.
--
-- NOTA: NO se envia id_movimiento desde el front: la BD lo genera
--       automaticamente (MV-<uuid>) y la funcion lo retorna.
-- NOTA: la columna fecha usa DEFAULT now(), no se envia desde el front.
-- NOTA: la columna proveedor no aplica a traslados (queda '').
-- NOTA: para motos se envia un serial por unidad en p6_seriales;
--       para accesorios (sin serial) se envia NULL.
-- ============================================================
-- DROP FUNCTION public.movimientos_agregar(tipo_movimiento_enum, integer, integer, character varying, character varying, text[], character varying, character varying);

CREATE OR REPLACE FUNCTION public.movimientos_agregar(
    p1_tipo tipo_movimiento_enum,
    p2_fk_variante integer,
    p3_cantidad integer,
    p4_origen character varying,
    p5_destino character varying,
    p6_seriales text[],
    p7_nota character varying,
    p8_actor character varying)
    RETURNS character varying  -- retorna el id generado por la BD (MV-<uuid>)
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor character varying;
BEGIN
    -- Validacion: el kardex de compras y ventas lo generan los triggers
    -- de detalle_compras / detalle_ventas. Aqui solo se admiten traslados.
    IF p1_tipo IS DISTINCT FROM 'traslado' THEN
        RAISE EXCEPTION 'movimientos_agregar solo admite traslados: el kardex de compras y ventas lo genera la BD automaticamente';
    END IF;

    INSERT INTO public.movimientos(
        tipo,
        fk_variante,
        cantidad,
        origen,
        destino,
        seriales,
        nota,
        actor)
    VALUES(
        p1_tipo,
        p2_fk_variante,
        p3_cantidad,
        p4_origen,
        p5_destino,
        p6_seriales,
        p7_nota,
        p8_actor)
    RETURNING id_movimiento INTO valor;  -- captura el id autogenerado

    -- El trigger de la BD ya movio el stock y reubico las unidades

    -- Se retorna el id recien creado (util para el front)
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION AGREGAR MOVIMIENTO ----



-- ============================================================
-- FUNCION LISTADO MOVIMIENTO  (SOLO LECTURA)
-- SE UTILIZA LA FUNCION PARA LISTAR LOS REGISTROS DE LA TABLA
-- MOVIMIENTOS (kardex: compras, ventas y traslados).
--
-- IMPORTANTE: NO existen funciones movimientos_modificar ni
-- movimientos_eliminar porque el kardex es INMUTABLE (trigger de la
-- BD que rechaza cualquier UPDATE o DELETE).
-- NOTA: version corregida, sin bucle FOR: se retorna directamente
--       el SELECT de la tabla.
-- ============================================================
-- DROP FUNCTION public.movimientos_listado();

CREATE OR REPLACE FUNCTION public.movimientos_listado()
    RETURNS SETOF public.movimientos  -- TIPO DE RETORNO DE LA FUNCION
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
BEGIN  -- Se inicia el bloque de la funcion
    -- Se retornan directamente todos los registros de la tabla
    RETURN QUERY
    SELECT * FROM public.movimientos
    ORDER BY fecha DESC, id_movimiento;  -- se lista ordenado por fecha
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION
-- FIN FUNCION LISTADO MOVIMIENTO ----



-- ============================================================
-- FUNCION LISTADO MOVIMIENTO_UNIDADES  (SOLO LECTURA)
-- SE UTILIZA LA FUNCION PARA LISTAR LOS REGISTROS DE LA TABLA
-- MOVIMIENTO_UNIDADES (vinculo entre cada movimiento del kardex y
-- las motos especificas que intervinieron).
--
-- IMPORTANTE: esta tabla la mantiene el motor de kardex (trigger
-- trg_vincular_unidades). NO se entregan funciones AGREGAR /
-- MODIFICAR / ELIMINAR a proposito.
-- NOTA: version corregida, sin bucle FOR: se retorna directamente
--       el SELECT de la tabla.
-- ============================================================
-- DROP FUNCTION public.movimiento_unidades_listado();

CREATE OR REPLACE FUNCTION public.movimiento_unidades_listado()
    RETURNS SETOF public.movimiento_unidades  -- TIPO DE RETORNO DE LA FUNCION
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
BEGIN  -- Se inicia el bloque de la funcion
    -- Se retornan directamente todos los registros de la tabla
    RETURN QUERY
    SELECT * FROM public.movimiento_unidades
    ORDER BY id_movimiento, id_unidad;  -- se lista ordenado por la PK compuesta
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION
-- FIN FUNCION LISTADO MOVIMIENTO_UNIDADES ----


-- ============================================================
-- FUNCION AGREGAR VENTA
-- SE UTILIZA LA FUNCION PARA AGREGAR UN REGISTRO A LA TABLA VENTAS
-- NOTA: NO se envia el codigo desde el front. La secuencia SERIAL
--       genera el codigo y la funcion lo retorna.
-- NOTA: la columna fecha usa DEFAULT now(), no se envia desde el front.
-- NOTA: p4_fk_ubicacion_origen es la sucursal o deposito desde donde
--       se realiza la venta (normalmente la ubicacion del usuario).
-- ============================================================
-- DROP FUNCTION public.ventas_agregar(character varying, integer, integer, character varying, moneda_base_enum, numeric, numeric, numeric, numeric, tipo_pago_enum, estado_venta_enum);

CREATE OR REPLACE FUNCTION public.ventas_agregar(
    p1_numero_venta character varying,
    p2_fk_cliente integer,
    p3_fk_usuario integer,
    p4_fk_ubicacion_origen character varying,
    p5_moneda_base moneda_base_enum,
    p6_subtotal numeric,
    p7_impuesto numeric,
    p8_descuento numeric,
    p9_total_base numeric,
    p10_tipo_pago tipo_pago_enum,
    p11_estado_venta estado_venta_enum)
    RETURNS integer  -- retorna el codigo generado por la secuencia
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN
    INSERT INTO public.ventas(
        numero_venta,
        fk_cliente,
        fk_usuario,
        fk_ubicacion_origen,
        moneda_base,
        subtotal,
        impuesto,
        descuento,
        total_base,
        tipo_pago,
        estado_venta)
    VALUES(
        p1_numero_venta,
        p2_fk_cliente,
        p3_fk_usuario,
        p4_fk_ubicacion_origen,
        p5_moneda_base,
        p6_subtotal,
        p7_impuesto,
        p8_descuento,
        p9_total_base,
        p10_tipo_pago,
        p11_estado_venta)
    RETURNING id_venta INTO valor;  -- captura el codigo autogenerado

    -- Se retorna el codigo recien creado (util para el front)
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION AGREGAR VENTA ----



-- ============================================================
-- FUNCION MODIFICAR VENTA
-- SE UTILIZA LA FUNCION PARA MODIFICAR UN REGISTRO EN LA TABLA VENTAS
-- NOTA: aqui SI se envia p1_id_venta desde el front, con el
--       codigo del registro seleccionado en la lista.
-- NOTA: la columna fecha usa DEFAULT now(), no se envia desde el front.
-- NOTA: no usar para revertir una venta: el kardex generado por sus
--       detalles es inmutable; la anulación es solo comercial.
-- ============================================================
-- DROP FUNCTION public.ventas_modificar(integer, character varying, integer, integer, character varying, moneda_base_enum, numeric, numeric, numeric, numeric, tipo_pago_enum, estado_venta_enum);

CREATE OR REPLACE FUNCTION public.ventas_modificar(
    p1_id_venta integer,
    p2_numero_venta character varying,
    p3_fk_cliente integer,
    p4_fk_usuario integer,
    p5_fk_ubicacion_origen character varying,
    p6_moneda_base moneda_base_enum,
    p7_subtotal numeric,
    p8_impuesto numeric,
    p9_descuento numeric,
    p10_total_base numeric,
    p11_tipo_pago tipo_pago_enum,
    p12_estado_venta estado_venta_enum)
    RETURNS integer
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN
    -- Se actualiza la tabla ventas con los nuevos valores
    UPDATE public.ventas SET
        numero_venta = p2_numero_venta,
        fk_cliente = p3_fk_cliente,
        fk_usuario = p4_fk_usuario,
        fk_ubicacion_origen = p5_fk_ubicacion_origen,
        moneda_base = p6_moneda_base,
        subtotal = p7_subtotal,
        impuesto = p8_impuesto,
        descuento = p9_descuento,
        total_base = p10_total_base,
        tipo_pago = p11_tipo_pago,
        estado_venta = p12_estado_venta
    WHERE id_venta = p1_id_venta  -- WHERE especifica el registro a modificar
    RETURNING id_venta INTO valor;

    -- Validacion: si el codigo no existe, se informa el error
    IF valor IS NULL THEN
        RAISE EXCEPTION 'No existe el registro con codigo %', p1_id_venta;
    END IF;

    -- Se retorna el codigo del registro modificado
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION MODIFICAR VENTA ----



-- ============================================================
-- FUNCION LISTADO VENTA
-- SE UTILIZA LA FUNCION PARA LISTAR LOS REGISTROS DE LA TABLA VENTAS
-- NOTA: version corregida, sin bucle FOR: se retorna directamente
--       el SELECT de la tabla.
-- ============================================================
-- DROP FUNCTION public.ventas_listado();

CREATE OR REPLACE FUNCTION public.ventas_listado()
    RETURNS SETOF public.ventas  -- TIPO DE RETORNO DE LA FUNCION
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
BEGIN  -- Se inicia el bloque de la funcion
    -- Se retornan directamente todos los registros de la tabla
    RETURN QUERY
    SELECT * FROM public.ventas
    ORDER BY id_venta;  -- se lista ordenado por codigo
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION
-- FIN FUNCION LISTADO VENTA ----



-- ============================================================
-- FUNCION ELIMINAR VENTA
-- SE UTILIZA LA FUNCION PARA ELIMINAR UN REGISTRO EN LA TABLA VENTAS
-- NOTA: aqui SI se envia p1_id_venta desde el front, con el
--       codigo del registro seleccionado en la lista.
-- NOTA: eliminar la venta NO elimina el kardex generado por sus
--       detalles (el kardex es inmutable). Preferir la anulación
--       comercial (estado_venta = 'anulada').
-- ============================================================
-- DROP FUNCTION public.ventas_eliminar(integer);

CREATE OR REPLACE FUNCTION public.ventas_eliminar(
    p1_id_venta integer)
    RETURNS integer
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN  -- Se inicia el bloque de la funcion
    DELETE FROM public.ventas
    WHERE id_venta = p1_id_venta  -- WHERE especifica el registro a eliminar
    RETURNING id_venta INTO valor;

    -- Validacion: si el codigo no existe, se informa el error
    IF valor IS NULL THEN
        RAISE EXCEPTION 'No existe el registro con codigo %', p1_id_venta;
    END IF;

    -- Se retorna el codigo del registro eliminado
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION ELIMINAR VENTA ----



-- ============================================================
-- FUNCION AGREGAR DETALLE_VENTA
-- SE UTILIZA LA FUNCION PARA AGREGAR UN REGISTRO A LA TABLA DETALLE_VENTAS
-- NOTA: NO se envia el codigo desde el front. La secuencia SERIAL
--       genera el codigo y la funcion lo retorna.
-- NOTA: al insertar el detalle, la BD genera AUTOMATICAMENTE el
--       movimiento de kardex (salida), descuenta el stock y marca
--       la moto como vendida. No hay que hacer nada mas.
-- NOTA: para motos (productos con requiere_serial) el p7_serial es
--       OBLIGATORIO y la cantidad debe ser 1 por linea; para
--       accesorios el serial se envia NULL.
-- ============================================================
-- DROP FUNCTION public.detalle_ventas_agregar(integer, integer, integer, numeric, numeric, character varying);

CREATE OR REPLACE FUNCTION public.detalle_ventas_agregar(
    p1_fk_venta integer,
    p2_fk_variante integer,
    p3_cantidad integer,
    p4_precio_unitario_base numeric,
    p5_subtotal_base numeric,
    p6_serial character varying)
    RETURNS integer  -- retorna el codigo generado por la secuencia
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN
    INSERT INTO public.detalle_ventas(
        fk_venta,
        fk_variante,
        cantidad,
        precio_unitario_base,
        subtotal_base,
        serial)
    VALUES(
        p1_fk_venta,
        p2_fk_variante,
        p3_cantidad,
        p4_precio_unitario_base,
        p5_subtotal_base,
        p6_serial)
    RETURNING id_detalle INTO valor;  -- captura el codigo autogenerado

    -- Se retorna el codigo recien creado (util para el front)
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION AGREGAR DETALLE_VENTA ----



-- ============================================================
-- FUNCION MODIFICAR DETALLE_VENTA
-- SE UTILIZA LA FUNCION PARA MODIFICAR UN REGISTRO EN LA TABLA DETALLE_VENTAS
-- NOTA: aqui SI se envia p1_id_detalle desde el front, con el
--       codigo del registro seleccionado en la lista.
-- NOTA: modificar o eliminar un detalle NO revierte el kardex ya
--       generado (es inmutable). Usar solo para correcciones
--       administrativas y documentarlas en auditoria.
-- ============================================================
-- DROP FUNCTION public.detalle_ventas_modificar(integer, integer, integer, integer, numeric, numeric, character varying);

CREATE OR REPLACE FUNCTION public.detalle_ventas_modificar(
    p1_id_detalle integer,
    p2_fk_venta integer,
    p3_fk_variante integer,
    p4_cantidad integer,
    p5_precio_unitario_base numeric,
    p6_subtotal_base numeric,
    p7_serial character varying)
    RETURNS integer
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN
    -- Se actualiza la tabla detalle_ventas con los nuevos valores
    UPDATE public.detalle_ventas SET
        fk_venta = p2_fk_venta,
        fk_variante = p3_fk_variante,
        cantidad = p4_cantidad,
        precio_unitario_base = p5_precio_unitario_base,
        subtotal_base = p6_subtotal_base,
        serial = p7_serial
    WHERE id_detalle = p1_id_detalle  -- WHERE especifica el registro a modificar
    RETURNING id_detalle INTO valor;

    -- Validacion: si el codigo no existe, se informa el error
    IF valor IS NULL THEN
        RAISE EXCEPTION 'No existe el registro con codigo %', p1_id_detalle;
    END IF;

    -- Se retorna el codigo del registro modificado
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION MODIFICAR DETALLE_VENTA ----



-- ============================================================
-- FUNCION LISTADO DETALLE_VENTA
-- SE UTILIZA LA FUNCION PARA LISTAR LOS REGISTROS DE LA TABLA DETALLE_VENTAS
-- NOTA: version corregida, sin bucle FOR: se retorna directamente
--       el SELECT de la tabla.
-- ============================================================
-- DROP FUNCTION public.detalle_ventas_listado();

CREATE OR REPLACE FUNCTION public.detalle_ventas_listado()
    RETURNS SETOF public.detalle_ventas  -- TIPO DE RETORNO DE LA FUNCION
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
BEGIN  -- Se inicia el bloque de la funcion
    -- Se retornan directamente todos los registros de la tabla
    RETURN QUERY
    SELECT * FROM public.detalle_ventas
    ORDER BY id_detalle;  -- se lista ordenado por codigo
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION
-- FIN FUNCION LISTADO DETALLE_VENTA ----



-- ============================================================
-- FUNCION ELIMINAR DETALLE_VENTA
-- SE UTILIZA LA FUNCION PARA ELIMINAR UN REGISTRO EN LA TABLA DETALLE_VENTAS
-- NOTA: aqui SI se envia p1_id_detalle desde el front, con el
--       codigo del registro seleccionado en la lista.
-- NOTA: eliminar el detalle NO revierte el kardex generado (el
--       kardex es inmutable).
-- ============================================================
-- DROP FUNCTION public.detalle_ventas_eliminar(integer);

CREATE OR REPLACE FUNCTION public.detalle_ventas_eliminar(
    p1_id_detalle integer)
    RETURNS integer
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN  -- Se inicia el bloque de la funcion
    DELETE FROM public.detalle_ventas
    WHERE id_detalle = p1_id_detalle  -- WHERE especifica el registro a eliminar
    RETURNING id_detalle INTO valor;

    -- Validacion: si el codigo no existe, se informa el error
    IF valor IS NULL THEN
        RAISE EXCEPTION 'No existe el registro con codigo %', p1_id_detalle;
    END IF;

    -- Se retorna el codigo del registro eliminado
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION ELIMINAR DETALLE_VENTA ----



-- ============================================================
-- FUNCION AGREGAR FACTURA
-- SE UTILIZA LA FUNCION PARA AGREGAR UN REGISTRO A LA TABLA FACTURAS
-- NOTA: NO se envia el codigo desde el front. La secuencia SERIAL
--       genera el codigo y la funcion lo retorna.
-- NOTA: la columna fecha_emision usa DEFAULT now(), no se envia desde el front.
-- ============================================================
-- DROP FUNCTION public.facturas_agregar(character varying, integer, numeric, estado_factura_enum);

CREATE OR REPLACE FUNCTION public.facturas_agregar(
    p1_numero_factura character varying,
    p2_fk_venta integer,
    p3_total_base numeric,
    p4_estado_fact estado_factura_enum)
    RETURNS integer  -- retorna el codigo generado por la secuencia
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN
    INSERT INTO public.facturas(
        numero_factura,
        fk_venta,
        total_base,
        estado_fact)
    VALUES(
        p1_numero_factura,
        p2_fk_venta,
        p3_total_base,
        p4_estado_fact)
    RETURNING id_factura INTO valor;  -- captura el codigo autogenerado

    -- Se retorna el codigo recien creado (util para el front)
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION AGREGAR FACTURA ----



-- ============================================================
-- FUNCION MODIFICAR FACTURA
-- SE UTILIZA LA FUNCION PARA MODIFICAR UN REGISTRO EN LA TABLA FACTURAS
-- NOTA: aqui SI se envia p1_id_factura desde el front, con el
--       codigo del registro seleccionado en la lista.
-- NOTA: la columna fecha_emision usa DEFAULT now(), no se envia desde el front.
-- ============================================================
-- DROP FUNCTION public.facturas_modificar(integer, character varying, integer, numeric, estado_factura_enum);

CREATE OR REPLACE FUNCTION public.facturas_modificar(
    p1_id_factura integer,
    p2_numero_factura character varying,
    p3_fk_venta integer,
    p4_total_base numeric,
    p5_estado_fact estado_factura_enum)
    RETURNS integer
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN
    -- Se actualiza la tabla facturas con los nuevos valores
    UPDATE public.facturas SET
        numero_factura = p2_numero_factura,
        fk_venta = p3_fk_venta,
        total_base = p4_total_base,
        estado_fact = p5_estado_fact
    WHERE id_factura = p1_id_factura  -- WHERE especifica el registro a modificar
    RETURNING id_factura INTO valor;

    -- Validacion: si el codigo no existe, se informa el error
    IF valor IS NULL THEN
        RAISE EXCEPTION 'No existe el registro con codigo %', p1_id_factura;
    END IF;

    -- Se retorna el codigo del registro modificado
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION MODIFICAR FACTURA ----



-- ============================================================
-- FUNCION LISTADO FACTURA
-- SE UTILIZA LA FUNCION PARA LISTAR LOS REGISTROS DE LA TABLA FACTURAS
-- NOTA: version corregida, sin bucle FOR: se retorna directamente
--       el SELECT de la tabla.
-- ============================================================
-- DROP FUNCTION public.facturas_listado();

CREATE OR REPLACE FUNCTION public.facturas_listado()
    RETURNS SETOF public.facturas  -- TIPO DE RETORNO DE LA FUNCION
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
BEGIN  -- Se inicia el bloque de la funcion
    -- Se retornan directamente todos los registros de la tabla
    RETURN QUERY
    SELECT * FROM public.facturas
    ORDER BY id_factura;  -- se lista ordenado por codigo
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION
-- FIN FUNCION LISTADO FACTURA ----



-- ============================================================
-- FUNCION ELIMINAR FACTURA
-- SE UTILIZA LA FUNCION PARA ELIMINAR UN REGISTRO EN LA TABLA FACTURAS
-- NOTA: aqui SI se envia p1_id_factura desde el front, con el
--       codigo del registro seleccionado en la lista.
-- ============================================================
-- DROP FUNCTION public.facturas_eliminar(integer);

CREATE OR REPLACE FUNCTION public.facturas_eliminar(
    p1_id_factura integer)
    RETURNS integer
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN  -- Se inicia el bloque de la funcion
    DELETE FROM public.facturas
    WHERE id_factura = p1_id_factura  -- WHERE especifica el registro a eliminar
    RETURNING id_factura INTO valor;

    -- Validacion: si el codigo no existe, se informa el error
    IF valor IS NULL THEN
        RAISE EXCEPTION 'No existe el registro con codigo %', p1_id_factura;
    END IF;

    -- Se retorna el codigo del registro eliminado
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION ELIMINAR FACTURA ----



-- ============================================================
-- FUNCION AGREGAR PAGO_VENTA
-- SE UTILIZA LA FUNCION PARA AGREGAR UN REGISTRO A LA TABLA PAGOS_VENTAS
-- NOTA: NO se envia el codigo desde el front. La secuencia SERIAL
--       genera el codigo y la funcion lo retorna.
-- NOTA: la columna fecha_pago usa DEFAULT now(), no se envia desde el front.
-- ============================================================
-- DROP FUNCTION public.pagos_ventas_agregar(integer, moneda_pago_enum, metodo_pago_enum, numeric, numeric, numeric, integer, character varying, character varying, character varying, character varying);

CREATE OR REPLACE FUNCTION public.pagos_ventas_agregar(
    p1_fk_venta integer,
    p2_moneda moneda_pago_enum,
    p3_metodo_pago metodo_pago_enum,
    p4_monto_recibido numeric,
    p5_tasa_cambio numeric,
    p6_monto_base numeric,
    p7_fk_usuario integer,
    p8_referencia character varying,
    p9_titular_origen character varying,
    p10_comprobante_url character varying,
    p11_notas character varying)
    RETURNS integer  -- retorna el codigo generado por la secuencia
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN
    INSERT INTO public.pagos_ventas(
        fk_venta,
        moneda,
        metodo_pago,
        monto_recibido,
        tasa_cambio,
        monto_base,
        fk_usuario,
        referencia,
        titular_origen,
        comprobante_url,
        notas)
    VALUES(
        p1_fk_venta,
        p2_moneda,
        p3_metodo_pago,
        p4_monto_recibido,
        p5_tasa_cambio,
        p6_monto_base,
        p7_fk_usuario,
        p8_referencia,
        p9_titular_origen,
        p10_comprobante_url,
        p11_notas)
    RETURNING id_pago_venta INTO valor;  -- captura el codigo autogenerado

    -- Se retorna el codigo recien creado (util para el front)
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION AGREGAR PAGO_VENTA ----



-- ============================================================
-- FUNCION MODIFICAR PAGO_VENTA
-- SE UTILIZA LA FUNCION PARA MODIFICAR UN REGISTRO EN LA TABLA PAGOS_VENTAS
-- NOTA: aqui SI se envia p1_id_pago_venta desde el front, con el
--       codigo del registro seleccionado en la lista.
-- NOTA: la columna fecha_pago usa DEFAULT now(), no se envia desde el front.
-- ============================================================
-- DROP FUNCTION public.pagos_ventas_modificar(integer, integer, moneda_pago_enum, metodo_pago_enum, numeric, numeric, numeric, integer, character varying, character varying, character varying, character varying);

CREATE OR REPLACE FUNCTION public.pagos_ventas_modificar(
    p1_id_pago_venta integer,
    p2_fk_venta integer,
    p3_moneda moneda_pago_enum,
    p4_metodo_pago metodo_pago_enum,
    p5_monto_recibido numeric,
    p6_tasa_cambio numeric,
    p7_monto_base numeric,
    p8_fk_usuario integer,
    p9_referencia character varying,
    p10_titular_origen character varying,
    p11_comprobante_url character varying,
    p12_notas character varying)
    RETURNS integer
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN
    -- Se actualiza la tabla pagos_ventas con los nuevos valores
    UPDATE public.pagos_ventas SET
        fk_venta = p2_fk_venta,
        moneda = p3_moneda,
        metodo_pago = p4_metodo_pago,
        monto_recibido = p5_monto_recibido,
        tasa_cambio = p6_tasa_cambio,
        monto_base = p7_monto_base,
        fk_usuario = p8_fk_usuario,
        referencia = p9_referencia,
        titular_origen = p10_titular_origen,
        comprobante_url = p11_comprobante_url,
        notas = p12_notas
    WHERE id_pago_venta = p1_id_pago_venta  -- WHERE especifica el registro a modificar
    RETURNING id_pago_venta INTO valor;

    -- Validacion: si el codigo no existe, se informa el error
    IF valor IS NULL THEN
        RAISE EXCEPTION 'No existe el registro con codigo %', p1_id_pago_venta;
    END IF;

    -- Se retorna el codigo del registro modificado
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION MODIFICAR PAGO_VENTA ----



-- ============================================================
-- FUNCION LISTADO PAGO_VENTA
-- SE UTILIZA LA FUNCION PARA LISTAR LOS REGISTROS DE LA TABLA PAGOS_VENTAS
-- NOTA: version corregida, sin bucle FOR: se retorna directamente
--       el SELECT de la tabla.
-- ============================================================
-- DROP FUNCTION public.pagos_ventas_listado();

CREATE OR REPLACE FUNCTION public.pagos_ventas_listado()
    RETURNS SETOF public.pagos_ventas  -- TIPO DE RETORNO DE LA FUNCION
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
BEGIN  -- Se inicia el bloque de la funcion
    -- Se retornan directamente todos los registros de la tabla
    RETURN QUERY
    SELECT * FROM public.pagos_ventas
    ORDER BY id_pago_venta;  -- se lista ordenado por codigo
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION
-- FIN FUNCION LISTADO PAGO_VENTA ----



-- ============================================================
-- FUNCION ELIMINAR PAGO_VENTA
-- SE UTILIZA LA FUNCION PARA ELIMINAR UN REGISTRO EN LA TABLA PAGOS_VENTAS
-- NOTA: aqui SI se envia p1_id_pago_venta desde el front, con el
--       codigo del registro seleccionado en la lista.
-- ============================================================
-- DROP FUNCTION public.pagos_ventas_eliminar(integer);

CREATE OR REPLACE FUNCTION public.pagos_ventas_eliminar(
    p1_id_pago_venta integer)
    RETURNS integer
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN  -- Se inicia el bloque de la funcion
    DELETE FROM public.pagos_ventas
    WHERE id_pago_venta = p1_id_pago_venta  -- WHERE especifica el registro a eliminar
    RETURNING id_pago_venta INTO valor;

    -- Validacion: si el codigo no existe, se informa el error
    IF valor IS NULL THEN
        RAISE EXCEPTION 'No existe el registro con codigo %', p1_id_pago_venta;
    END IF;

    -- Se retorna el codigo del registro eliminado
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION ELIMINAR PAGO_VENTA ----


-- ============================================================
-- FUNCION AGREGAR COMPRA
-- SE UTILIZA LA FUNCION PARA AGREGAR UN REGISTRO A LA TABLA COMPRAS
-- NOTA: NO se envia el codigo desde el front. La secuencia SERIAL
--       genera el codigo y la funcion lo retorna.
-- NOTA: la columna fecha usa DEFAULT now(), no se envia desde el front.
-- NOTA: p4_fk_ubicacion_destino es el deposito o sucursal donde
--       entran las motos/accesorios comprados.
-- ============================================================
-- DROP FUNCTION public.compras_agregar(character varying, integer, integer, character varying, numeric, tipo_pago_enum, estado_compra_enum);

CREATE OR REPLACE FUNCTION public.compras_agregar(
    p1_numero_compra character varying,
    p2_fk_proveedor integer,
    p3_fk_usuario integer,
    p4_fk_ubicacion_destino character varying,
    p5_total_base numeric,
    p6_tipo_pago tipo_pago_enum,
    p7_estado_compra estado_compra_enum)
    RETURNS integer  -- retorna el codigo generado por la secuencia
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN
    INSERT INTO public.compras(
        numero_compra,
        fk_proveedor,
        fk_usuario,
        fk_ubicacion_destino,
        total_base,
        tipo_pago,
        estado_compra)
    VALUES(
        p1_numero_compra,
        p2_fk_proveedor,
        p3_fk_usuario,
        p4_fk_ubicacion_destino,
        p5_total_base,
        p6_tipo_pago,
        p7_estado_compra)
    RETURNING id_compra INTO valor;  -- captura el codigo autogenerado

    -- Se retorna el codigo recien creado (util para el front)
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION AGREGAR COMPRA ----



-- ============================================================
-- FUNCION MODIFICAR COMPRA
-- SE UTILIZA LA FUNCION PARA MODIFICAR UN REGISTRO EN LA TABLA COMPRAS
-- NOTA: aqui SI se envia p1_id_compra desde el front, con el
--       codigo del registro seleccionado en la lista.
-- NOTA: la columna fecha usa DEFAULT now(), no se envia desde el front.
-- NOTA: no usar para revertir una compra: el kardex generado por sus
--       detalles es inmutable; la anulación es solo comercial.
-- ============================================================
-- DROP FUNCTION public.compras_modificar(integer, character varying, integer, integer, character varying, numeric, tipo_pago_enum, estado_compra_enum);

CREATE OR REPLACE FUNCTION public.compras_modificar(
    p1_id_compra integer,
    p2_numero_compra character varying,
    p3_fk_proveedor integer,
    p4_fk_usuario integer,
    p5_fk_ubicacion_destino character varying,
    p6_total_base numeric,
    p7_tipo_pago tipo_pago_enum,
    p8_estado_compra estado_compra_enum)
    RETURNS integer
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN
    -- Se actualiza la tabla compras con los nuevos valores
    UPDATE public.compras SET
        numero_compra = p2_numero_compra,
        fk_proveedor = p3_fk_proveedor,
        fk_usuario = p4_fk_usuario,
        fk_ubicacion_destino = p5_fk_ubicacion_destino,
        total_base = p6_total_base,
        tipo_pago = p7_tipo_pago,
        estado_compra = p8_estado_compra
    WHERE id_compra = p1_id_compra  -- WHERE especifica el registro a modificar
    RETURNING id_compra INTO valor;

    -- Validacion: si el codigo no existe, se informa el error
    IF valor IS NULL THEN
        RAISE EXCEPTION 'No existe el registro con codigo %', p1_id_compra;
    END IF;

    -- Se retorna el codigo del registro modificado
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION MODIFICAR COMPRA ----



-- ============================================================
-- FUNCION LISTADO COMPRA
-- SE UTILIZA LA FUNCION PARA LISTAR LOS REGISTROS DE LA TABLA COMPRAS
-- NOTA: version corregida, sin bucle FOR: se retorna directamente
--       el SELECT de la tabla.
-- ============================================================
-- DROP FUNCTION public.compras_listado();

CREATE OR REPLACE FUNCTION public.compras_listado()
    RETURNS SETOF public.compras  -- TIPO DE RETORNO DE LA FUNCION
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
BEGIN  -- Se inicia el bloque de la funcion
    -- Se retornan directamente todos los registros de la tabla
    RETURN QUERY
    SELECT * FROM public.compras
    ORDER BY id_compra;  -- se lista ordenado por codigo
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION
-- FIN FUNCION LISTADO COMPRA ----



-- ============================================================
-- FUNCION ELIMINAR COMPRA
-- SE UTILIZA LA FUNCION PARA ELIMINAR UN REGISTRO EN LA TABLA COMPRAS
-- NOTA: aqui SI se envia p1_id_compra desde el front, con el
--       codigo del registro seleccionado en la lista.
-- NOTA: eliminar la compra NO elimina el kardex generado por sus
--       detalles (el kardex es inmutable). Preferir la anulación
--       comercial (estado_compra = 'anulada').
-- ============================================================
-- DROP FUNCTION public.compras_eliminar(integer);

CREATE OR REPLACE FUNCTION public.compras_eliminar(
    p1_id_compra integer)
    RETURNS integer
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN  -- Se inicia el bloque de la funcion
    DELETE FROM public.compras
    WHERE id_compra = p1_id_compra  -- WHERE especifica el registro a eliminar
    RETURNING id_compra INTO valor;

    -- Validacion: si el codigo no existe, se informa el error
    IF valor IS NULL THEN
        RAISE EXCEPTION 'No existe el registro con codigo %', p1_id_compra;
    END IF;

    -- Se retorna el codigo del registro eliminado
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION ELIMINAR COMPRA ----



-- ============================================================
-- FUNCION AGREGAR DETALLE_COMPRA
-- SE UTILIZA LA FUNCION PARA AGREGAR UN REGISTRO A LA TABLA DETALLE_COMPRAS
-- NOTA: NO se envia el codigo desde el front. La secuencia SERIAL
--       genera el codigo y la funcion lo retorna.
-- NOTA: al insertar el detalle, la BD genera AUTOMATICAMENTE el
--       movimiento de kardex (entrada), suma el stock y registra
--       las unidades con su serial en la ubicacion destino.
-- NOTA: para motos (productos con requiere_serial) el p6_seriales
--       es OBLIGATORIO y debe traer un serial por unidad
--       (cardinalidad = cantidad); para accesorios se envia NULL.
-- ============================================================
-- DROP FUNCTION public.detalle_compras_agregar(integer, integer, integer, numeric, numeric, text[]);

CREATE OR REPLACE FUNCTION public.detalle_compras_agregar(
    p1_fk_compra integer,
    p2_fk_variante integer,
    p3_cantidad integer,
    p4_costo_unitario_base numeric,
    p5_subtotal_base numeric,
    p6_seriales text[])
    RETURNS integer  -- retorna el codigo generado por la secuencia
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN
    INSERT INTO public.detalle_compras(
        fk_compra,
        fk_variante,
        cantidad,
        costo_unitario_base,
        subtotal_base,
        seriales)
    VALUES(
        p1_fk_compra,
        p2_fk_variante,
        p3_cantidad,
        p4_costo_unitario_base,
        p5_subtotal_base,
        p6_seriales)
    RETURNING id_detalle_compra INTO valor;  -- captura el codigo autogenerado

    -- Se retorna el codigo recien creado (util para el front)
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION AGREGAR DETALLE_COMPRA ----



-- ============================================================
-- FUNCION MODIFICAR DETALLE_COMPRA
-- SE UTILIZA LA FUNCION PARA MODIFICAR UN REGISTRO EN LA TABLA DETALLE_COMPRAS
-- NOTA: aqui SI se envia p1_id_detalle_compra desde el front, con el
--       codigo del registro seleccionado en la lista.
-- NOTA: modificar o eliminar un detalle NO revierte el kardex ya
--       generado (es inmutable). Usar solo para correcciones
--       administrativas y documentarlas en auditoria.
-- ============================================================
-- DROP FUNCTION public.detalle_compras_modificar(integer, integer, integer, integer, numeric, numeric, text[]);

CREATE OR REPLACE FUNCTION public.detalle_compras_modificar(
    p1_id_detalle_compra integer,
    p2_fk_compra integer,
    p3_fk_variante integer,
    p4_cantidad integer,
    p5_costo_unitario_base numeric,
    p6_subtotal_base numeric,
    p7_seriales text[])
    RETURNS integer
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN
    -- Se actualiza la tabla detalle_compras con los nuevos valores
    UPDATE public.detalle_compras SET
        fk_compra = p2_fk_compra,
        fk_variante = p3_fk_variante,
        cantidad = p4_cantidad,
        costo_unitario_base = p5_costo_unitario_base,
        subtotal_base = p6_subtotal_base,
        seriales = p7_seriales
    WHERE id_detalle_compra = p1_id_detalle_compra  -- WHERE especifica el registro a modificar
    RETURNING id_detalle_compra INTO valor;

    -- Validacion: si el codigo no existe, se informa el error
    IF valor IS NULL THEN
        RAISE EXCEPTION 'No existe el registro con codigo %', p1_id_detalle_compra;
    END IF;

    -- Se retorna el codigo del registro modificado
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION MODIFICAR DETALLE_COMPRA ----



-- ============================================================
-- FUNCION LISTADO DETALLE_COMPRA
-- SE UTILIZA LA FUNCION PARA LISTAR LOS REGISTROS DE LA TABLA DETALLE_COMPRAS
-- NOTA: version corregida, sin bucle FOR: se retorna directamente
--       el SELECT de la tabla.
-- ============================================================
-- DROP FUNCTION public.detalle_compras_listado();

CREATE OR REPLACE FUNCTION public.detalle_compras_listado()
    RETURNS SETOF public.detalle_compras  -- TIPO DE RETORNO DE LA FUNCION
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
BEGIN  -- Se inicia el bloque de la funcion
    -- Se retornan directamente todos los registros de la tabla
    RETURN QUERY
    SELECT * FROM public.detalle_compras
    ORDER BY id_detalle_compra;  -- se lista ordenado por codigo
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION
-- FIN FUNCION LISTADO DETALLE_COMPRA ----



-- ============================================================
-- FUNCION ELIMINAR DETALLE_COMPRA
-- SE UTILIZA LA FUNCION PARA ELIMINAR UN REGISTRO EN LA TABLA DETALLE_COMPRAS
-- NOTA: aqui SI se envia p1_id_detalle_compra desde el front, con el
--       codigo del registro seleccionado en la lista.
-- NOTA: eliminar el detalle NO revierte el kardex generado (el
--       kardex es inmutable).
-- ============================================================
-- DROP FUNCTION public.detalle_compras_eliminar(integer);

CREATE OR REPLACE FUNCTION public.detalle_compras_eliminar(
    p1_id_detalle_compra integer)
    RETURNS integer
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN  -- Se inicia el bloque de la funcion
    DELETE FROM public.detalle_compras
    WHERE id_detalle_compra = p1_id_detalle_compra  -- WHERE especifica el registro a eliminar
    RETURNING id_detalle_compra INTO valor;

    -- Validacion: si el codigo no existe, se informa el error
    IF valor IS NULL THEN
        RAISE EXCEPTION 'No existe el registro con codigo %', p1_id_detalle_compra;
    END IF;

    -- Se retorna el codigo del registro eliminado
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION ELIMINAR DETALLE_COMPRA ----



-- ============================================================
-- FUNCION AGREGAR PAGO_COMPRA
-- SE UTILIZA LA FUNCION PARA AGREGAR UN REGISTRO A LA TABLA PAGOS_COMPRAS
-- NOTA: NO se envia el codigo desde el front. La secuencia SERIAL
--       genera el codigo y la funcion lo retorna.
-- NOTA: la columna fecha_pago usa DEFAULT now(), no se envia desde el front.
-- ============================================================
-- DROP FUNCTION public.pagos_compras_agregar(integer, moneda_pago_enum, metodo_pago_enum, numeric, numeric, numeric, character varying, character varying, character varying, character varying);

CREATE OR REPLACE FUNCTION public.pagos_compras_agregar(
    p1_fk_compra integer,
    p2_moneda moneda_pago_enum,
    p3_metodo_pago metodo_pago_enum,
    p4_monto_recibido numeric,
    p5_tasa_cambio numeric,
    p6_monto_base numeric,
    p7_referencia character varying,
    p8_titular_origen character varying,
    p9_comprobante_url character varying,
    p10_notas character varying)
    RETURNS integer  -- retorna el codigo generado por la secuencia
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN
    INSERT INTO public.pagos_compras(
        fk_compra,
        moneda,
        metodo_pago,
        monto_recibido,
        tasa_cambio,
        monto_base,
        referencia,
        titular_origen,
        comprobante_url,
        notas)
    VALUES(
        p1_fk_compra,
        p2_moneda,
        p3_metodo_pago,
        p4_monto_recibido,
        p5_tasa_cambio,
        p6_monto_base,
        p7_referencia,
        p8_titular_origen,
        p9_comprobante_url,
        p10_notas)
    RETURNING id_pago_compra INTO valor;  -- captura el codigo autogenerado

    -- Se retorna el codigo recien creado (util para el front)
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION AGREGAR PAGO_COMPRA ----



-- ============================================================
-- FUNCION MODIFICAR PAGO_COMPRA
-- SE UTILIZA LA FUNCION PARA MODIFICAR UN REGISTRO EN LA TABLA PAGOS_COMPRAS
-- NOTA: aqui SI se envia p1_id_pago_compra desde el front, con el
--       codigo del registro seleccionado en la lista.
-- NOTA: la columna fecha_pago usa DEFAULT now(), no se envia desde el front.
-- ============================================================
-- DROP FUNCTION public.pagos_compras_modificar(integer, integer, moneda_pago_enum, metodo_pago_enum, numeric, numeric, numeric, character varying, character varying, character varying, character varying);

CREATE OR REPLACE FUNCTION public.pagos_compras_modificar(
    p1_id_pago_compra integer,
    p2_fk_compra integer,
    p3_moneda moneda_pago_enum,
    p4_metodo_pago metodo_pago_enum,
    p5_monto_recibido numeric,
    p6_tasa_cambio numeric,
    p7_monto_base numeric,
    p8_referencia character varying,
    p9_titular_origen character varying,
    p10_comprobante_url character varying,
    p11_notas character varying)
    RETURNS integer
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN
    -- Se actualiza la tabla pagos_compras con los nuevos valores
    UPDATE public.pagos_compras SET
        fk_compra = p2_fk_compra,
        moneda = p3_moneda,
        metodo_pago = p4_metodo_pago,
        monto_recibido = p5_monto_recibido,
        tasa_cambio = p6_tasa_cambio,
        monto_base = p7_monto_base,
        referencia = p8_referencia,
        titular_origen = p9_titular_origen,
        comprobante_url = p10_comprobante_url,
        notas = p11_notas
    WHERE id_pago_compra = p1_id_pago_compra  -- WHERE especifica el registro a modificar
    RETURNING id_pago_compra INTO valor;

    -- Validacion: si el codigo no existe, se informa el error
    IF valor IS NULL THEN
        RAISE EXCEPTION 'No existe el registro con codigo %', p1_id_pago_compra;
    END IF;

    -- Se retorna el codigo del registro modificado
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION MODIFICAR PAGO_COMPRA ----



-- ============================================================
-- FUNCION LISTADO PAGO_COMPRA
-- SE UTILIZA LA FUNCION PARA LISTAR LOS REGISTROS DE LA TABLA PAGOS_COMPRAS
-- NOTA: version corregida, sin bucle FOR: se retorna directamente
--       el SELECT de la tabla.
-- ============================================================
-- DROP FUNCTION public.pagos_compras_listado();

CREATE OR REPLACE FUNCTION public.pagos_compras_listado()
    RETURNS SETOF public.pagos_compras  -- TIPO DE RETORNO DE LA FUNCION
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
BEGIN  -- Se inicia el bloque de la funcion
    -- Se retornan directamente todos los registros de la tabla
    RETURN QUERY
    SELECT * FROM public.pagos_compras
    ORDER BY id_pago_compra;  -- se lista ordenado por codigo
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION
-- FIN FUNCION LISTADO PAGO_COMPRA ----



-- ============================================================
-- FUNCION ELIMINAR PAGO_COMPRA
-- SE UTILIZA LA FUNCION PARA ELIMINAR UN REGISTRO EN LA TABLA PAGOS_COMPRAS
-- NOTA: aqui SI se envia p1_id_pago_compra desde el front, con el
--       codigo del registro seleccionado en la lista.
-- ============================================================
-- DROP FUNCTION public.pagos_compras_eliminar(integer);

CREATE OR REPLACE FUNCTION public.pagos_compras_eliminar(
    p1_id_pago_compra integer)
    RETURNS integer
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor integer;
BEGIN  -- Se inicia el bloque de la funcion
    DELETE FROM public.pagos_compras
    WHERE id_pago_compra = p1_id_pago_compra  -- WHERE especifica el registro a eliminar
    RETURNING id_pago_compra INTO valor;

    -- Validacion: si el codigo no existe, se informa el error
    IF valor IS NULL THEN
        RAISE EXCEPTION 'No existe el registro con codigo %', p1_id_pago_compra;
    END IF;

    -- Se retorna el codigo del registro eliminado
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION ELIMINAR PAGO_COMPRA ----



-- ============================================================
-- FUNCION AGREGAR AUDITORIA
-- SE UTILIZA LA FUNCION PARA AGREGAR UN REGISTRO A LA TABLA AUDITORIA
-- NOTA: NO se envia el codigo desde el front. La secuencia BIGSERIAL
--       genera el codigo y la funcion lo retorna.
-- NOTA: la columna fecha_hora usa DEFAULT now(), no se envia desde el front.
-- NOTA: respetar el CHECK de la tabla: INSERT -> solo datos_nuevos,
--       DELETE -> solo datos_anteriores, UPDATE -> ambos.
-- ============================================================
-- DROP FUNCTION public.auditoria_agregar(character varying, operacion_auditoria_enum, bigint, jsonb, jsonb, integer, character varying);

CREATE OR REPLACE FUNCTION public.auditoria_agregar(
    p1_tabla_afectada character varying,
    p2_operacion operacion_auditoria_enum,
    p3_id_registro_afectado bigint,
    p4_datos_anteriores jsonb,
    p5_datos_nuevos jsonb,
    p6_fk_usuario integer,
    p7_ip_origen character varying)
    RETURNS bigint  -- retorna el codigo generado por la secuencia
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor bigint;
BEGIN
    INSERT INTO public.auditoria(
        tabla_afectada,
        operacion,
        id_registro_afectado,
        datos_anteriores,
        datos_nuevos,
        fk_usuario,
        ip_origen)
    VALUES(
        p1_tabla_afectada,
        p2_operacion,
        p3_id_registro_afectado,
        p4_datos_anteriores,
        p5_datos_nuevos,
        p6_fk_usuario,
        p7_ip_origen)
    RETURNING id_auditoria INTO valor;  -- captura el codigo autogenerado

    -- Se retorna el codigo recien creado (util para el front)
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION AGREGAR AUDITORIA ----



-- ============================================================
-- FUNCION MODIFICAR AUDITORIA
-- SE UTILIZA LA FUNCION PARA MODIFICAR UN REGISTRO EN LA TABLA AUDITORIA
-- NOTA: aqui SI se envia p1_id_auditoria desde el front, con el
--       codigo del registro seleccionado en la lista.
-- NOTA: la columna fecha_hora usa DEFAULT now(), no se envia desde el front.
-- ============================================================
-- DROP FUNCTION public.auditoria_modificar(bigint, character varying, operacion_auditoria_enum, bigint, jsonb, jsonb, integer, character varying);

CREATE OR REPLACE FUNCTION public.auditoria_modificar(
    p1_id_auditoria bigint,
    p2_tabla_afectada character varying,
    p3_operacion operacion_auditoria_enum,
    p4_id_registro_afectado bigint,
    p5_datos_anteriores jsonb,
    p6_datos_nuevos jsonb,
    p7_fk_usuario integer,
    p8_ip_origen character varying)
    RETURNS bigint
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor bigint;
BEGIN
    -- Se actualiza la tabla auditoria con los nuevos valores
    UPDATE public.auditoria SET
        tabla_afectada = p2_tabla_afectada,
        operacion = p3_operacion,
        id_registro_afectado = p4_id_registro_afectado,
        datos_anteriores = p5_datos_anteriores,
        datos_nuevos = p6_datos_nuevos,
        fk_usuario = p7_fk_usuario,
        ip_origen = p8_ip_origen
    WHERE id_auditoria = p1_id_auditoria  -- WHERE especifica el registro a modificar
    RETURNING id_auditoria INTO valor;

    -- Validacion: si el codigo no existe, se informa el error
    IF valor IS NULL THEN
        RAISE EXCEPTION 'No existe el registro con codigo %', p1_id_auditoria;
    END IF;

    -- Se retorna el codigo del registro modificado
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION MODIFICAR AUDITORIA ----



-- ============================================================
-- FUNCION LISTADO AUDITORIA
-- SE UTILIZA LA FUNCION PARA LISTAR LOS REGISTROS DE LA TABLA AUDITORIA
-- NOTA: version corregida, sin bucle FOR: se retorna directamente
--       el SELECT de la tabla.
-- ============================================================
-- DROP FUNCTION public.auditoria_listado();

CREATE OR REPLACE FUNCTION public.auditoria_listado()
    RETURNS SETOF public.auditoria  -- TIPO DE RETORNO DE LA FUNCION
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
BEGIN  -- Se inicia el bloque de la funcion
    -- Se retornan directamente todos los registros de la tabla
    RETURN QUERY
    SELECT * FROM public.auditoria
    ORDER BY id_auditoria;  -- se lista ordenado por codigo
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION
-- FIN FUNCION LISTADO AUDITORIA ----



-- ============================================================
-- FUNCION ELIMINAR AUDITORIA
-- SE UTILIZA LA FUNCION PARA ELIMINAR UN REGISTRO EN LA TABLA AUDITORIA
-- NOTA: aqui SI se envia p1_id_auditoria desde el front, con el
--       codigo del registro seleccionado en la lista.
-- ============================================================
-- DROP FUNCTION public.auditoria_eliminar(bigint);

CREATE OR REPLACE FUNCTION public.auditoria_eliminar(
    p1_id_auditoria bigint)
    RETURNS bigint
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$  -- INICIO CUERPO DE LA FUNCION
DECLARE
    valor bigint;
BEGIN  -- Se inicia el bloque de la funcion
    DELETE FROM public.auditoria
    WHERE id_auditoria = p1_id_auditoria  -- WHERE especifica el registro a eliminar
    RETURNING id_auditoria INTO valor;

    -- Validacion: si el codigo no existe, se informa el error
    IF valor IS NULL THEN
        RAISE EXCEPTION 'No existe el registro con codigo %', p1_id_auditoria;
    END IF;

    -- Se retorna el codigo del registro eliminado
    RETURN valor;
END;
$BODY$;  -- FIN CUERPO DE LA FUNCION

-- FIN FUNCION ELIMINAR AUDITORIA ----


-- ============================================================

-- ==================== 4. SEED INICIAL ====================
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

    -- Reportes y Auditoría
    ('reportes.ver',           'Consultar reportes gerenciales y trazabilidad'),
    ('reportes.sucursales',    'Consultar reportes de todas las sucursales de forma individual o consolidada'),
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
