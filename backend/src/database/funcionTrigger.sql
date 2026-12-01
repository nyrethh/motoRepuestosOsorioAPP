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