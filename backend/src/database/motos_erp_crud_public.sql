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

ALTER FUNCTION public.roles_agregar(
    character varying,
    character varying,
    character varying)
    OWNER TO postgres;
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

ALTER FUNCTION public.roles_modificar(
    integer,
    character varying,
    character varying,
    character varying)
    OWNER TO postgres;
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

ALTER FUNCTION public.roles_eliminar(integer)
    OWNER TO postgres;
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

ALTER FUNCTION public.permisos_agregar(
    character varying,
    character varying)
    OWNER TO postgres;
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

ALTER FUNCTION public.permisos_modificar(
    integer,
    character varying,
    character varying)
    OWNER TO postgres;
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

ALTER FUNCTION public.permisos_eliminar(integer)
    OWNER TO postgres;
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

ALTER FUNCTION public.roles_permisos_agregar(
    integer,
    integer)
    OWNER TO postgres;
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

ALTER FUNCTION public.roles_permisos_modificar(
    integer,
    integer,
    integer)
    OWNER TO postgres;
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

ALTER FUNCTION public.roles_permisos_eliminar(
    integer,
    integer)
    OWNER TO postgres;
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

ALTER FUNCTION public.ubicaciones_agregar(
    character varying,
    character varying)
    OWNER TO postgres;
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

ALTER FUNCTION public.ubicaciones_modificar(
    character varying,
    character varying)
    OWNER TO postgres;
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

ALTER FUNCTION public.ubicaciones_eliminar(
    character varying)
    OWNER TO postgres;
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

ALTER FUNCTION public.usuarios_agregar(
    character varying,
    character varying,
    character varying,
    character varying,
    character varying,
    integer,
    character varying,
    character varying)
    OWNER TO postgres;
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

ALTER FUNCTION public.usuarios_modificar(
    integer,
    character varying,
    character varying,
    character varying,
    character varying,
    character varying,
    integer,
    character varying,
    character varying)
    OWNER TO postgres;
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

ALTER FUNCTION public.usuarios_eliminar(integer)
    OWNER TO postgres;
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

ALTER FUNCTION public.clientes_agregar(
    character varying,
    character varying,
    tipo_documento_enum,
    character varying,
    character varying,
    character varying,
    character varying,
    character varying)
    OWNER TO postgres;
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

ALTER FUNCTION public.clientes_modificar(
    integer,
    character varying,
    character varying,
    tipo_documento_enum,
    character varying,
    character varying,
    character varying,
    character varying,
    character varying)
    OWNER TO postgres;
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

ALTER FUNCTION public.clientes_eliminar(integer)
    OWNER TO postgres;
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

ALTER FUNCTION public.proveedores_agregar(
    character varying,
    character varying,
    tipo_documento_enum,
    character varying,
    character varying,
    character varying,
    character varying,
    character varying)
    OWNER TO postgres;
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

ALTER FUNCTION public.proveedores_modificar(
    integer,
    character varying,
    character varying,
    tipo_documento_enum,
    character varying,
    character varying,
    character varying,
    character varying,
    character varying)
    OWNER TO postgres;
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

ALTER FUNCTION public.proveedores_eliminar(integer)
    OWNER TO postgres;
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

ALTER FUNCTION public.categoria_productos_agregar(
    character varying,
    character varying,
    character varying)
    OWNER TO postgres;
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

ALTER FUNCTION public.categoria_productos_modificar(
    integer,
    character varying,
    character varying,
    character varying)
    OWNER TO postgres;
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

ALTER FUNCTION public.categoria_productos_eliminar(integer)
    OWNER TO postgres;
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

ALTER FUNCTION public.productos_agregar(
    character varying,
    character varying,
    character varying,
    integer,
    integer,
    boolean,
    numeric,
    numeric,
    character varying)
    OWNER TO postgres;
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

ALTER FUNCTION public.productos_modificar(
    character varying,
    character varying,
    character varying,
    integer,
    integer,
    boolean,
    numeric,
    numeric,
    character varying)
    OWNER TO postgres;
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

ALTER FUNCTION public.productos_eliminar(character varying)
    OWNER TO postgres;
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

ALTER FUNCTION public.producto_variantes_agregar(
    character varying,
    character varying,
    character varying,
    integer,
    character varying,
    integer,
    character varying)
    OWNER TO postgres;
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

ALTER FUNCTION public.producto_variantes_modificar(
    integer,
    character varying,
    character varying,
    character varying,
    integer,
    character varying,
    integer,
    character varying)
    OWNER TO postgres;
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

ALTER FUNCTION public.producto_variantes_eliminar(integer)
    OWNER TO postgres;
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

ALTER FUNCTION public.historial_precios_agregar(
    character varying,
    numeric,
    numeric,
    numeric,
    numeric,
    integer)
    OWNER TO postgres;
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

ALTER FUNCTION public.historial_precios_modificar(
    integer,
    character varying,
    numeric,
    numeric,
    numeric,
    numeric,
    integer)
    OWNER TO postgres;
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

ALTER FUNCTION public.historial_precios_eliminar(integer)
    OWNER TO postgres;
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

ALTER FUNCTION public.movimientos_agregar(
    tipo_movimiento_enum,
    integer,
    integer,
    character varying,
    character varying,
    text[],
    character varying,
    character varying)
    OWNER TO postgres;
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

ALTER FUNCTION public.ventas_agregar(
    character varying,
    integer,
    integer,
    character varying,
    moneda_base_enum,
    numeric,
    numeric,
    numeric,
    numeric,
    tipo_pago_enum,
    estado_venta_enum)
    OWNER TO postgres;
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

ALTER FUNCTION public.ventas_modificar(
    integer,
    character varying,
    integer,
    integer,
    character varying,
    moneda_base_enum,
    numeric,
    numeric,
    numeric,
    numeric,
    tipo_pago_enum,
    estado_venta_enum)
    OWNER TO postgres;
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

ALTER FUNCTION public.ventas_eliminar(integer)
    OWNER TO postgres;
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

ALTER FUNCTION public.detalle_ventas_agregar(
    integer,
    integer,
    integer,
    numeric,
    numeric,
    character varying)
    OWNER TO postgres;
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

ALTER FUNCTION public.detalle_ventas_modificar(
    integer,
    integer,
    integer,
    integer,
    numeric,
    numeric,
    character varying)
    OWNER TO postgres;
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

ALTER FUNCTION public.detalle_ventas_eliminar(integer)
    OWNER TO postgres;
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

ALTER FUNCTION public.facturas_agregar(
    character varying,
    integer,
    numeric,
    estado_factura_enum)
    OWNER TO postgres;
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

ALTER FUNCTION public.facturas_modificar(
    integer,
    character varying,
    integer,
    numeric,
    estado_factura_enum)
    OWNER TO postgres;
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

ALTER FUNCTION public.facturas_eliminar(integer)
    OWNER TO postgres;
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

ALTER FUNCTION public.pagos_ventas_agregar(
    integer,
    moneda_pago_enum,
    metodo_pago_enum,
    numeric,
    numeric,
    numeric,
    integer,
    character varying,
    character varying,
    character varying,
    character varying)
    OWNER TO postgres;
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

ALTER FUNCTION public.pagos_ventas_modificar(
    integer,
    integer,
    moneda_pago_enum,
    metodo_pago_enum,
    numeric,
    numeric,
    numeric,
    integer,
    character varying,
    character varying,
    character varying,
    character varying)
    OWNER TO postgres;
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

ALTER FUNCTION public.pagos_ventas_eliminar(integer)
    OWNER TO postgres;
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

ALTER FUNCTION public.compras_agregar(
    character varying,
    integer,
    integer,
    character varying,
    numeric,
    tipo_pago_enum,
    estado_compra_enum)
    OWNER TO postgres;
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

ALTER FUNCTION public.compras_modificar(
    integer,
    character varying,
    integer,
    integer,
    character varying,
    numeric,
    tipo_pago_enum,
    estado_compra_enum)
    OWNER TO postgres;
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

ALTER FUNCTION public.compras_eliminar(integer)
    OWNER TO postgres;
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

ALTER FUNCTION public.detalle_compras_agregar(
    integer,
    integer,
    integer,
    numeric,
    numeric,
    text[])
    OWNER TO postgres;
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

ALTER FUNCTION public.detalle_compras_modificar(
    integer,
    integer,
    integer,
    integer,
    numeric,
    numeric,
    text[])
    OWNER TO postgres;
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

ALTER FUNCTION public.detalle_compras_eliminar(integer)
    OWNER TO postgres;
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

ALTER FUNCTION public.pagos_compras_agregar(
    integer,
    moneda_pago_enum,
    metodo_pago_enum,
    numeric,
    numeric,
    numeric,
    character varying,
    character varying,
    character varying,
    character varying)
    OWNER TO postgres;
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

ALTER FUNCTION public.pagos_compras_modificar(
    integer,
    integer,
    moneda_pago_enum,
    metodo_pago_enum,
    numeric,
    numeric,
    numeric,
    character varying,
    character varying,
    character varying,
    character varying)
    OWNER TO postgres;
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

ALTER FUNCTION public.pagos_compras_eliminar(integer)
    OWNER TO postgres;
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

ALTER FUNCTION public.auditoria_agregar(
    character varying,
    operacion_auditoria_enum,
    bigint,
    jsonb,
    jsonb,
    integer,
    character varying)
    OWNER TO postgres;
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

ALTER FUNCTION public.auditoria_modificar(
    bigint,
    character varying,
    operacion_auditoria_enum,
    bigint,
    jsonb,
    jsonb,
    integer,
    character varying)
    OWNER TO postgres;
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

ALTER FUNCTION public.auditoria_eliminar(bigint)
    OWNER TO postgres;
-- FIN FUNCION ELIMINAR AUDITORIA ----


-- ============================================================
-- LLAMADO DE LAS FUNCIONES -- PRUEBA DE LAS FUNCIONES ----
-- ORDEN: PADRE PRIMERO, HIJO DESPUES (respeta las claves foraneas)
-- NOTA: los codigos retornados por agregar son 1 en una BD vacia;
--       ajustarlos si ya hay registros cargados.
-- NOTA: al insertar los detalles de compra y de venta, la BD genera
--       automaticamente el kardex, el stock y las unidades (triggers).
-- ============================================================

-- TABLA roles ----
SELECT public.roles_agregar(
    'Administrador',
    'Acceso total al sistema',
    'A');
SELECT public.roles_modificar(
    1,
    'Administrador',
    'Acceso total al sistema',
    'A');
SELECT * FROM public.roles_listado();
-- FIN TABLA roles ----

-- TABLA permisos ----
SELECT public.permisos_agregar(
    'Gestionar Productos',
    'Crear, modificar y eliminar productos');
SELECT public.permisos_modificar(
    1,
    'Gestionar Productos',
    'Crear, modificar y eliminar productos');
SELECT * FROM public.permisos_listado();
SELECT public.permisos_agregar('Gestionar Ventas', 'Registrar y anular ventas');  -- id_permiso = 2
-- FIN TABLA permisos ----

-- TABLA roles_permisos ----
-- Agregar (asigna el permiso 1 al rol 1)
SELECT public.roles_permisos_agregar(1, 1);
-- Modificar (cambia el permiso 1 del rol 1 por el permiso 2)
SELECT public.roles_permisos_modificar(1, 1, 2);
-- Listar
SELECT * FROM public.roles_permisos_listado();
-- FIN TABLA roles_permisos ----

-- TABLA ubicaciones ----
SELECT public.ubicaciones_agregar('Deposito Principal', 'Depósito Principal');
SELECT public.ubicaciones_agregar('Sucursal 1', 'Sucursal 1');
SELECT public.ubicaciones_agregar('Sucursal 2', 'Sucursal 2');
SELECT public.ubicaciones_modificar('Sucursal 1', 'Sucursal Principal 1');
SELECT * FROM public.ubicaciones_listado();
-- FIN TABLA ubicaciones ----

-- TABLA usuarios ----
SELECT public.usuarios_agregar(
    'Ana',
    'Perez',
    'anaperez',
    'ana@motosempresa.com',
    'Clave123*',
    1,
    NULL,          -- administrador sin ubicacion fija
    'A');
SELECT public.usuarios_modificar(
    1,
    'Ana',
    'Perez',
    'anaperez',
    'ana@motosempresa.com',
    'Clave123*',
    1,
    NULL,
    'A');
SELECT * FROM public.usuarios_listado();
-- FIN TABLA usuarios ----

-- TABLA clientes ----
SELECT public.clientes_agregar(
    'Juan',
    'Gomez',
    'DNI',
    '12345678',
    '04141234567',
    'juan@gmail.com',
    'Av. Principal, Caracas',
    'A');
SELECT public.clientes_modificar(
    1,
    'Juan',
    'Gomez',
    'DNI',
    '12345678',
    '04141234567',
    'juan@gmail.com',
    'Av. Principal, Caracas',
    'A');
SELECT * FROM public.clientes_listado();
-- FIN TABLA clientes ----

-- TABLA proveedores ----
SELECT public.proveedores_agregar(
    'MotosImport C.A.',
    'Carlos Ruiz',
    'RUC',
    'J-123456789',
    '02123456789',
    'ventas@motosimport.com',
    'Zona Industrial, Caracas',
    'A');
SELECT public.proveedores_modificar(
    1,
    'MotosImport C.A.',
    'Carlos Ruiz',
    'RUC',
    'J-123456789',
    '02123456789',
    'ventas@motosimport.com',
    'Zona Industrial, Caracas',
    'A');
SELECT * FROM public.proveedores_listado();
-- FIN TABLA proveedores ----

-- TABLA categoria_productos ----
SELECT public.categoria_productos_agregar(
    'Motos',
    'Motocicletas',
    'A');
SELECT public.categoria_productos_agregar(
    'Accesorios',
    'Cascos, aceites y repuestos',
    'A');
SELECT public.categoria_productos_modificar(
    1,
    'Motos',
    'Motocicletas nuevas',
    'A');
SELECT * FROM public.categoria_productos_listado();
-- FIN TABLA categoria_productos ----

-- TABLA productos ----
-- NOTA: productos tiene PK TEXT: el codigo SI se envia desde el front.
-- p6_requiere_serial: TRUE para motos, FALSE para accesorios.
SELECT public.productos_agregar(
    'CG160',
    'Honda CG 160 Fan',
    'Motocicleta economica 160cc',
    1,
    1,
    TRUE,
    1200.00,
    1800.00,
    'A');
SELECT public.productos_agregar(
    'CASCO1',
    'Casco Integral M',
    'Casco de seguridad talla M',
    2,
    1,
    FALSE,
    30.00,
    60.00,
    'A');
SELECT public.productos_modificar(
    'CG160',
    'Honda CG 160 Fan',
    'Motocicleta economica 160cc',
    1,
    1,
    TRUE,
    1200.00,
    1850.00,
    'A');
SELECT * FROM public.productos_listado();
-- FIN TABLA productos ----

-- TABLA producto_variantes ----
-- NOTA: las variantes de moto usan cilindrada / color / anio_modelo.
SELECT public.producto_variantes_agregar(
    'CG160',    -- fk_producto (codigo TEXT)
    '160cc',    -- cilindrada
    'Rojo',     -- color
    2025,       -- anio_modelo
    NULL,       -- codigo_barras (las motos se controlan por serial)
    2,          -- stock_minimo
    'A');
SELECT public.producto_variantes_agregar(
    'CASCO1',
    NULL,
    'Negro',
    NULL,
    '7501234567890',
    2,
    'A');
SELECT public.producto_variantes_modificar(
    1,
    'CG160',
    '160cc',
    'Rojo',
    2025,
    NULL,
    3,
    'A');
SELECT * FROM public.producto_variantes_listado();
-- FIN TABLA producto_variantes ----

-- TABLA historial_precios ----
SELECT public.historial_precios_agregar(
    'CG160',   -- fk_producto (codigo TEXT)
    1100.00,
    1200.00,
    1700.00,
    1800.00,
    1);
SELECT * FROM public.historial_precios_listado();
-- FIN TABLA historial_precios ----

-- TABLA stock (SOLO CONSULTA: la mantiene el motor de kardex) ----
SELECT * FROM public.stock_listado();
-- FIN TABLA stock ----

-- TABLA compras ----
SELECT public.compras_agregar(
    'C-000001',
    1,
    1,
    'Deposito Principal',   -- ubicacion destino de la compra
    2460.00,
    'credito',
    'completada');
SELECT * FROM public.compras_listado();
-- FIN TABLA compras ----

-- TABLA detalle_compras ----
-- NOTA: al insertar estos detalles la BD genera AUTOMATICAMENTE el
--       kardex de entrada, suma el stock y crea las unidades con su serial.
SELECT public.detalle_compras_agregar(
    1,
    1,
    2,
    1200.00,
    2400.00,
    ARRAY['SN001A','SN002A']);   -- un serial por moto comprada
SELECT public.detalle_compras_agregar(
    1,
    2,
    2,
    30.00,
    60.00,
    NULL);                        -- accesorios: sin seriales
SELECT * FROM public.detalle_compras_listado();
-- FIN TABLA detalle_compras ----

-- KARDEX: movimientos generados automaticamente por la compra ----
SELECT * FROM public.movimientos_listado();

-- TABLA movimientos (SOLO TRASLADOS) ----
-- Traslado de una moto del deposito a la Sucursal 1
SELECT public.movimientos_agregar(
    'traslado',
    1,
    1,
    'Deposito Principal',
    'Sucursal 1',
    ARRAY['SN001A'],
    'Traslado inicial de moto a sucursal',
    'anaperez');
-- Traslado de cascos del deposito a la Sucursal 1 (sin seriales)
SELECT public.movimientos_agregar(
    'traslado',
    2,
    2,
    'Deposito Principal',
    'Sucursal 1',
    NULL,
    'Traslado de cascos a sucursal',
    'anaperez');
-- FIN TABLA movimientos ----

-- TABLA unidades_motos (SOLO CONSULTA: la mantiene el motor de kardex) ----
SELECT * FROM public.unidades_motos_listado();
-- FIN TABLA unidades_motos ----

-- TABLA stock: estado tras compra y traslados ----
SELECT * FROM public.stock_listado();

-- TABLA ventas ----
SELECT public.ventas_agregar(
    'V-000001',
    1,
    1,
    'Sucursal 1',   -- ubicacion origen de la venta
    'USD',
    1860.00,
    0.00,
    0.00,
    1860.00,
    'contado',
    'completada');
SELECT * FROM public.ventas_listado();
-- FIN TABLA ventas ----

-- TABLA detalle_ventas ----
-- NOTA: al insertar estos detalles la BD genera AUTOMATICAMENTE el
--       kardex de salida, descuenta el stock y marca la moto vendida.
--       La moto se referencia por serial (cantidad = 1 por linea).
SELECT public.detalle_ventas_agregar(
    1,
    1,
    1,
    1800.00,
    1800.00,
    'SN001A');   -- serial de la moto vendida en Sucursal 1
SELECT public.detalle_ventas_agregar(
    1,
    2,
    1,
    60.00,
    60.00,
    NULL);        -- accesorio: sin serial
SELECT * FROM public.detalle_ventas_listado();
-- FIN TABLA detalle_ventas ----

-- TABLA facturas ----
SELECT public.facturas_agregar(
    'F-000001',
    1,
    1860.00,
    'pagada');
SELECT * FROM public.facturas_listado();
-- FIN TABLA facturas ----

-- TABLA pagos_ventas ----
SELECT public.pagos_ventas_agregar(
    1,
    'USDT',
    'binance_usdt',
    930.00,
    0.5000,      -- 0.5 USDT por 1 USD -> monto_base = 930 / 0.5 = 1860
    1860.00,
    1,
    'TRX-0001',
    'Juan Gomez',
    NULL,
    'Pago recibido por cripto');
SELECT * FROM public.pagos_ventas_listado();
-- FIN TABLA pagos_ventas ----

-- TABLA pagos_compras ----
SELECT public.pagos_compras_agregar(
    1,
    'USDT',
    'binance_usdt',
    1200.00,
    1.0000,
    1200.00,
    'REF-C-0001',
    'MotosImport C.A.',
    NULL,
    'Abono a la compra a credito');
SELECT * FROM public.pagos_compras_listado();
-- FIN TABLA pagos_compras ----

-- KARDEX COMPLETO: compras + traslados + ventas (todo automatico) ----
SELECT * FROM public.movimientos_listado();

-- VINCULO MOVIMIENTO-UNIDADES (SOLO CONSULTA) ----
SELECT * FROM public.movimiento_unidades_listado();

-- TABLA auditoria ----
SELECT public.auditoria_agregar(
    'productos',
    'INSERT',
    1,
    NULL,
    '{"codigo": "CG160", "nombre": "Honda CG 160 Fan"}'::jsonb,
    1,
    '192.168.1.10');
SELECT * FROM public.auditoria_listado();
-- FIN TABLA auditoria ----


-- ============================================================
-- PRUEBA DE ELIMINACION -- ORDEN INVERSO: HIJO PRIMERO ----
-- (asi no se violan las claves foraneas al eliminar)
--
-- NOTA IMPORTANTE: eliminar una venta o una compra NO elimina el
-- kardex que generaron sus detalles (el kardex es INMUTABLE). En
-- produccion preferir la anulacion comercial (estado = 'anulada').
-- Las tablas producto_variantes, productos y ubicaciones NO se
-- pueden eliminar una vez que tienen kardex, stock o unidades
-- asociadas (claves foraneas); por eso sus eliminaciones quedan
-- comentadas.
-- ============================================================

SELECT public.pagos_compras_eliminar(1); -- LLAMADO DE LA FUNCION ELIMINAR PAGOS_COMPRAS
SELECT public.detalle_compras_eliminar(2); -- LLAMADO DE LA FUNCION ELIMINAR DETALLE_COMPRAS (accesorios)
SELECT public.detalle_compras_eliminar(1); -- LLAMADO DE LA FUNCION ELIMINAR DETALLE_COMPRAS (motos)
SELECT public.compras_eliminar(1); -- LLAMADO DE LA FUNCION ELIMINAR COMPRAS
SELECT public.pagos_ventas_eliminar(1); -- LLAMADO DE LA FUNCION ELIMINAR PAGOS_VENTAS
SELECT public.facturas_eliminar(1); -- LLAMADO DE LA FUNCION ELIMINAR FACTURAS
SELECT public.detalle_ventas_eliminar(2); -- LLAMADO DE LA FUNCION ELIMINAR DETALLE_VENTAS (accesorio)
SELECT public.detalle_ventas_eliminar(1); -- LLAMADO DE LA FUNCION ELIMINAR DETALLE_VENTAS (moto)
SELECT public.ventas_eliminar(1); -- LLAMADO DE LA FUNCION ELIMINAR VENTAS
SELECT public.auditoria_eliminar(1); -- LLAMADO DE LA FUNCION ELIMINAR AUDITORIA

-- Las siguientes eliminaciones NO se ejecutan en la prueba porque
-- el kardex, el stock, las unidades e historial_precios las referencian:
-- SELECT public.historial_precios_eliminar(1); -- referenciado por usuarios
-- SELECT public.producto_variantes_eliminar(1);-- bloqueada por kardex (FK)
-- SELECT public.productos_eliminar('CG160');   -- bloqueada por variantes (FK)
-- SELECT public.categoria_productos_eliminar(1);-- bloqueada por productos (FK)
-- SELECT public.proveedores_eliminar(1);       -- bloqueada por productos (FK)
-- SELECT public.clientes_eliminar(1);          -- historico de clientes
-- SELECT public.usuarios_eliminar(1);          -- historico de usuarios
-- SELECT public.ubicaciones_eliminar('Sucursal 2'); -- bloqueada por stock (FK)
-- SELECT public.roles_permisos_eliminar(1, 2);
-- SELECT public.permisos_eliminar(1);
-- SELECT public.roles_eliminar(1);
-- FIN LLAMADO DE LAS FUNCIONES ----
