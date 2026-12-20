const db = require('../database/db');
const productoRepository = require('../repository/productoRepository');
const varianteRepository = require('../repository/varianteRepository');
const categoriaRepository = require('../repository/categoriaRepository');
const proveedorRepository = require('../repository/proveedorRepository');
const auditoriaHelper = require('../utils/auditoriaHelper');
const { redondear } = require('../utils/numeracion');
const { AppError } = require('../middleware/errores');

async function listar(filtros = {}) {
  return productoRepository.listar(filtros);
}

async function obtenerPorCodigo(codigo) {
  const prod = await productoRepository.obtenerPorCodigo(String(codigo || '').trim());
  if (!prod) throw new AppError('Producto no encontrado.', 404);
  return prod;
}

async function obtenerHistorialPrecios(codigo) {
  await obtenerPorCodigo(codigo);
  return productoRepository.listarHistorialPrecios(String(codigo || '').trim());
}

async function crear(datos, actor, ip) {
  const codigo = String(datos.codigo || '').trim().toUpperCase();
  const nombre = String(datos.nombre || '').trim();
  const descripcion = datos.descripcion ? String(datos.descripcion).trim() : null;
  const fk_categoria = parseInt(datos.fk_categoria, 10);
  const fk_proveedor = parseInt(datos.fk_proveedor, 10);
  const es_servicio = Boolean(datos.es_servicio);
  const requiere_serial = es_servicio
    ? false
    : datos.requiere_serial !== undefined
      ? Boolean(datos.requiere_serial)
      : true;
  const precio_compra_base = redondear(datos.precio_compra_base ?? 0, 2);
  const precio_venta_base = redondear(datos.precio_venta_base ?? 0, 2);
  const estado_prod = (datos.estado_prod || 'A').toUpperCase();

  if (!codigo || !nombre) {
    throw new AppError('Código y nombre del producto son obligatorios.', 400);
  }
  if (!Number.isInteger(fk_categoria) || !Number.isInteger(fk_proveedor)) {
    throw new AppError('Categoría y proveedor son obligatorios.', 400);
  }
  if (precio_compra_base < 0 || precio_venta_base < 0) {
    throw new AppError('Los precios no pueden ser negativos.', 400);
  }
  if (!['A', 'I'].includes(estado_prod)) {
    throw new AppError("El estado debe ser 'A' o 'I'.", 400);
  }

  const categoria = await categoriaRepository.obtenerPorId(fk_categoria);
  if (!categoria || categoria.estado_cat !== 'A') {
    throw new AppError('La categoría seleccionada no existe o está inactiva.', 400);
  }

  const proveedor = await proveedorRepository.obtenerPorId(fk_proveedor);
  if (!proveedor || proveedor.estado_prov !== 'A') {
    throw new AppError('El proveedor seleccionado no existe o está inactivo.', 400);
  }

  return db.withTransaction(async (client) => {
    await productoRepository.agregar(
      {
        codigo,
        nombre,
        descripcion,
        fk_categoria,
        fk_proveedor,
        requiere_serial,
        precio_compra_base,
        precio_venta_base,
        estado_prod
      },
      client
    );

    await productoRepository.actualizarEsServicio(codigo, es_servicio, client);

    // Servicios o accesorios/repuestos sin serial: crear automáticamente su variante única estándar
    if (!requiere_serial) {
      await varianteRepository.agregar(
        {
          fk_producto: codigo,
          cilindrada: null,
          color: null,
          anio_modelo: null,
          codigo_barras: null,
          stock_minimo: 0,
          estado_variante: 'A'
        },
        client
      );
    }

    const creado = await productoRepository.obtenerPorCodigo(codigo, client);

    await auditoriaHelper.registrar({
      tabla: 'productos',
      operacion: 'INSERT',
      idRegistro: 0,
      datosAnteriores: null,
      datosNuevos: creado,
      idUsuario: actor.id_usuario,
      ip,
      client
    });

    return creado;
  });
}

async function actualizar(codigoParam, datos, actor, ip) {
  const codigo = decodeURIComponent(String(codigoParam || '')).trim();
  const anterior = await productoRepository.obtenerPorCodigo(codigo);
  if (!anterior) throw new AppError('Producto no encontrado.', 404);

  const nombre = datos.nombre !== undefined ? String(datos.nombre).trim() : anterior.nombre;
  const descripcion =
    datos.descripcion !== undefined
      ? datos.descripcion
        ? String(datos.descripcion).trim()
        : null
      : anterior.descripcion;
  const fk_categoria =
    datos.fk_categoria !== undefined ? parseInt(datos.fk_categoria, 10) : anterior.fk_categoria;
  const fk_proveedor =
    datos.fk_proveedor !== undefined ? parseInt(datos.fk_proveedor, 10) : anterior.fk_proveedor;
  const es_servicio =
    datos.es_servicio !== undefined ? Boolean(datos.es_servicio) : Boolean(anterior.es_servicio);
  const requiere_serial = es_servicio
    ? false
    : datos.requiere_serial !== undefined
      ? Boolean(datos.requiere_serial)
      : anterior.requiere_serial;
  const precio_compra_base =
    datos.precio_compra_base !== undefined
      ? redondear(datos.precio_compra_base, 2)
      : Number(anterior.precio_compra_base);
  const precio_venta_base =
    datos.precio_venta_base !== undefined
      ? redondear(datos.precio_venta_base, 2)
      : Number(anterior.precio_venta_base);
  const estado_prod =
    datos.estado_prod !== undefined
      ? String(datos.estado_prod).toUpperCase()
      : anterior.estado_prod;

  if (!nombre) throw new AppError('El nombre del producto es obligatorio.', 400);
  if (precio_compra_base < 0 || precio_venta_base < 0) {
    throw new AppError('Los precios no pueden ser negativos.', 400);
  }
  if (!['A', 'I'].includes(estado_prod)) {
    throw new AppError("El estado debe ser 'A' o 'I'.", 400);
  }

  const costoCambio = Number(anterior.precio_compra_base) !== precio_compra_base;
  const ventaCambio = Number(anterior.precio_venta_base) !== precio_venta_base;

  return db.withTransaction(async (client) => {
    await productoRepository.modificar(
      {
        codigo,
        nombre,
        descripcion,
        fk_categoria,
        fk_proveedor,
        requiere_serial,
        precio_compra_base,
        precio_venta_base,
        estado_prod
      },
      client
    );

    await productoRepository.actualizarEsServicio(codigo, es_servicio, client);

    if (es_servicio) {
      const { rows: vars } = await client.query(
        "SELECT id_variante FROM producto_variantes WHERE fk_producto = $1 AND estado_variante = 'A' LIMIT 1",
        [codigo]
      );
      if (!vars.length) {
        await varianteRepository.agregar(
          {
            fk_producto: codigo,
            cilindrada: null,
            color: null,
            anio_modelo: null,
            codigo_barras: null,
            stock_minimo: 0,
            estado_variante: 'A'
          },
          client
        );
      }
    }

    if (costoCambio || ventaCambio) {
      await productoRepository.registrarHistorialPrecio(
        {
          fk_producto: codigo,
          precio_costo_anterior: Number(anterior.precio_compra_base),
          precio_costo_nuevo: precio_compra_base,
          precio_venta_anterior: Number(anterior.precio_venta_base),
          precio_venta_nuevo: precio_venta_base,
          fk_usuario: actor.id_usuario
        },
        client
      );
    }

    const actualizado = await productoRepository.obtenerPorCodigo(codigo, client);

    await auditoriaHelper.registrar({
      tabla: 'productos',
      operacion: 'UPDATE',
      idRegistro: 0,
      datosAnteriores: anterior,
      datosNuevos: actualizado,
      idUsuario: actor.id_usuario,
      ip,
      client
    });

    return actualizado;
  });
}

async function eliminar(codigoParam, actor, ip) {
  return actualizar(codigoParam, { estado_prod: 'I' }, actor, ip);
}

module.exports = {
  listar,
  obtenerPorCodigo,
  obtenerHistorialPrecios,
  crear,
  actualizar,
  eliminar
};
