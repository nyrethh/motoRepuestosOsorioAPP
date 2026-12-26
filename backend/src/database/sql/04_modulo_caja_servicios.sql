-- Módulo de Caja / Tesorería, Cierres de Caja y Soporte de Servicios (sin inventario)
-- Idempotente: puede ejecutarse sobre una base nueva o ya instalada.

SET client_encoding = 'UTF8';

BEGIN;

-- 1. Movimientos de Caja / Tesorería
CREATE TABLE IF NOT EXISTS movimientos_caja (
  id_mov_caja           SERIAL          PRIMARY KEY,
  numero_movimiento     VARCHAR(20)     NOT NULL UNIQUE,
  fecha                 TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
  tipo                  VARCHAR(30)     NOT NULL CHECK (tipo IN ('ingreso_servicio', 'egreso_gasto', 'traslado_caja', 'fondo_inicial')),
  categoria_gasto       VARCHAR(50)     NULL,
  fk_ubicacion_origen   TEXT            NULL REFERENCES ubicaciones(id_ubicacion),
  fk_ubicacion_destino  TEXT            NULL REFERENCES ubicaciones(id_ubicacion),
  moneda                VARCHAR(10)     NOT NULL CHECK (moneda IN ('USD', 'VES', 'COP', 'USDT')),
  metodo_pago           VARCHAR(30)     NOT NULL,
  monto                 NUMERIC(14,2)   NOT NULL CHECK (monto > 0),
  tasa_cambio           NUMERIC(12,4)   NOT NULL DEFAULT 1 CHECK (tasa_cambio > 0),
  monto_base            NUMERIC(12,2)   NOT NULL CHECK (monto_base > 0),
  concepto              VARCHAR(255)    NOT NULL,
  responsable           VARCHAR(120)    NULL,
  referencia            VARCHAR(100)    NULL,
  estado                VARCHAR(20)     NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'anulado')),
  fk_usuario            INT             NOT NULL REFERENCES usuarios(id_usuario)
);

CREATE INDEX IF NOT EXISTS idx_mov_caja_fecha   ON movimientos_caja (fecha DESC);
CREATE INDEX IF NOT EXISTS idx_mov_caja_origen  ON movimientos_caja (fk_ubicacion_origen);
CREATE INDEX IF NOT EXISTS idx_mov_caja_destino ON movimientos_caja (fk_ubicacion_destino);

-- 2. Cierres diarios y arqueo físico de caja
CREATE TABLE IF NOT EXISTS cierres_caja (
  id_cierre             SERIAL          PRIMARY KEY,
  numero_cierre         VARCHAR(20)     NOT NULL UNIQUE,
  fecha_cierre          DATE            NOT NULL,
  creado_en             TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
  fk_ubicacion          TEXT            NULL REFERENCES ubicaciones(id_ubicacion),
  fk_usuario            INT             NOT NULL REFERENCES usuarios(id_usuario),
  facturas_total        INT             NOT NULL DEFAULT 0,
  facturas_contado      INT             NOT NULL DEFAULT 0,
  facturas_credito      INT             NOT NULL DEFAULT 0,
  facturas_anuladas     INT             NOT NULL DEFAULT 0,
  total_facturado_base  NUMERIC(14,2)   NOT NULL DEFAULT 0,
  ingresos_por_moneda   JSONB           NOT NULL DEFAULT '{}'::jsonb,
  egresos_por_moneda    JSONB           NOT NULL DEFAULT '{}'::jsonb,
  esperado_por_moneda   JSONB           NOT NULL DEFAULT '{}'::jsonb,
  contado_por_moneda    JSONB           NOT NULL DEFAULT '{}'::jsonb,
  diferencia_por_moneda JSONB           NOT NULL DEFAULT '{}'::jsonb,
  resumen_detalle       JSONB           NOT NULL DEFAULT '{}'::jsonb,
  observaciones         VARCHAR(300)    NULL,
  estado                VARCHAR(20)     NOT NULL DEFAULT 'cuadrada'
    CHECK (estado IN ('cuadrada', 'con_diferencia'))
);

CREATE INDEX IF NOT EXISTS idx_cierres_caja_fecha ON cierres_caja (fecha_cierre DESC, id_cierre DESC);
CREATE INDEX IF NOT EXISTS idx_cierres_caja_ubic  ON cierres_caja (fk_ubicacion, fecha_cierre DESC);

-- 3. Productos tipo servicio (sin control de inventario ni kardex)
ALTER TABLE productos
  ADD COLUMN IF NOT EXISTS es_servicio BOOLEAN NOT NULL DEFAULT FALSE;

-- 4. Moneda y tasa pactada en ventas y compras (respalda deudas a crédito en moneda original)
ALTER TABLE ventas
  ADD COLUMN IF NOT EXISTS moneda_pactada VARCHAR(10) NOT NULL DEFAULT 'USD',
  ADD COLUMN IF NOT EXISTS tasa_pactada   NUMERIC(12,4) NOT NULL DEFAULT 1;

ALTER TABLE compras
  ADD COLUMN IF NOT EXISTS moneda_pactada VARCHAR(10) NOT NULL DEFAULT 'USD',
  ADD COLUMN IF NOT EXISTS tasa_pactada   NUMERIC(12,4) NOT NULL DEFAULT 1;

CREATE OR REPLACE FUNCTION fn_generar_movimiento_venta() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    v_origen      TEXT;
    v_actor       VARCHAR(100);
    v_numero      VARCHAR(15);
    v_requiere    BOOLEAN;
    v_es_servicio BOOLEAN;
    v_seriales    TEXT[];
BEGIN
    SELECT p.requiere_serial, COALESCE(p.es_servicio, FALSE)
    INTO v_requiere, v_es_servicio
    FROM productos p
    JOIN producto_variantes v ON v.fk_producto = p.codigo
    WHERE v.id_variante = NEW.fk_variante;

    -- Los servicios / ventas genéricas no controlan inventario ni generan kardex
    IF v_es_servicio THEN
        RETURN NEW;
    END IF;

    SELECT ve.fk_ubicacion_origen, ve.numero_venta, us.usuario
    INTO v_origen, v_numero, v_actor
    FROM ventas ve
    JOIN usuarios us ON us.id_usuario = ve.fk_usuario
    WHERE ve.id_venta = NEW.fk_venta;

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

COMMIT;
