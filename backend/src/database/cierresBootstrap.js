const db = require('./db');

const DDL_CIERRES = `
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
`;

async function asegurarTablaCierres() {
  await db.query(DDL_CIERRES);
}

module.exports = {
  asegurarTablaCierres
};
