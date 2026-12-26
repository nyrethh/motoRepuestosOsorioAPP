const db = require('./db');

const PERMISOS_EXTRA = [
  {
    nombre: 'reportes.sucursales',
    descripcion: 'Consultar reportes de todas las sucursales de forma individual o consolidada'
  },
  {
    nombre: 'caja.ver',
    descripcion: 'Consultar saldos de caja por sucursal/moneda e historial de tesorería'
  },
  {
    nombre: 'caja.operar',
    descripcion: 'Registrar ingresos de servicios/repuestos, egresos de caja chica y fondos iniciales'
  },
  {
    nombre: 'caja.trasladar',
    descripcion: 'Retirar y trasladar dinero entre sucursales y la sede principal'
  },
  {
    nombre: 'caja.anular',
    descripcion: 'Anular movimientos de caja registrados (con auditoría)'
  }
];

const DDL_CAJA = `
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
`;

const DDL_SERVICIOS = `
ALTER TABLE productos
  ADD COLUMN IF NOT EXISTS es_servicio BOOLEAN NOT NULL DEFAULT FALSE;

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
`;

/**
 * Garantiza de forma idempotente que la tabla `movimientos_caja`, el soporte
 * de productos tipo servicio (`productos.es_servicio`) y los permisos
 * agregados después del seed inicial existan en PostgreSQL (local y Neon) y
 * queden asignados por defecto a los roles administradores (`roles.editar`).
 */
async function asegurarPermisosSistema() {
  await db.query(DDL_CAJA);
  await db.query(DDL_SERVICIOS);

  for (const perm of PERMISOS_EXTRA) {
    const { rows } = await db.query(
      `INSERT INTO permisos (nombre, descripcion)
       VALUES ($1, $2)
       ON CONFLICT (nombre) DO UPDATE SET descripcion = EXCLUDED.descripcion
       RETURNING id_permiso`,
      [perm.nombre, perm.descripcion]
    );
    const idPermiso = Number(rows[0]?.id_permiso);
    if (!idPermiso) continue;

    await db.query(
      `INSERT INTO roles_permisos (fk_rol, fk_permiso)
       SELECT DISTINCT rp.fk_rol, $1::int
       FROM roles_permisos rp
       JOIN permisos p ON p.id_permiso = rp.fk_permiso
       WHERE p.nombre = 'roles.editar'
       ON CONFLICT DO NOTHING`,
      [idPermiso]
    );
  }
}

module.exports = {
  asegurarPermisosSistema
};
