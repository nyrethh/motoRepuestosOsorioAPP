const db = require('../database/db');
const rolRepository = require('../repository/rolRepository');
const auditoriaHelper = require('../utils/auditoriaHelper');
const { AppError } = require('../middleware/errores');

async function listarPermisosAgrupados() {
  const permisos = await rolRepository.listarPermisos();
  const porModulo = {};

  for (const p of permisos) {
    const [modulo, accion] = String(p.nombre).split('.');
    if (!porModulo[modulo]) {
      porModulo[modulo] = [];
    }
    porModulo[modulo].push({
      id_permiso: p.id_permiso,
      nombre: p.nombre,
      modulo,
      accion: accion || '',
      descripcion: p.descripcion
    });
  }

  return {
    permisos,
    por_modulo: porModulo
  };
}

async function resolverIdsPermisos(permisosEntrada = []) {
  if (!Array.isArray(permisosEntrada)) {
    throw new AppError('El campo permisos debe ser un arreglo.', 400);
  }
  const catalogo = await rolRepository.listarPermisos();
  const porId = new Map(catalogo.map((p) => [Number(p.id_permiso), p]));
  const porNombre = new Map(catalogo.map((p) => [p.nombre, p]));

  const ids = new Set();
  for (const item of permisosEntrada) {
    if (typeof item === 'number' || /^\d+$/.test(String(item))) {
      const idNum = Number(item);
      if (!porId.has(idNum)) {
        throw new AppError(`Permiso inválido (id ${item}).`, 400);
      }
      ids.add(idNum);
    } else {
      const nombre = String(item || '').trim();
      const encontrado = porNombre.get(nombre);
      if (!encontrado) {
        throw new AppError(`Permiso inválido (${nombre}).`, 400);
      }
      ids.add(Number(encontrado.id_permiso));
    }
  }

  return { ids: Array.from(ids), catalogoPorId: porId };
}

async function listar() {
  return rolRepository.listarRoles();
}

async function obtenerPorId(idRol) {
  const rol = await rolRepository.obtenerPorId(idRol);
  if (!rol) {
    throw new AppError('Rol no encontrado.', 404);
  }
  return rol;
}

async function crear(datos, actor, ip) {
  const nombre = String(datos.nombre || '').trim();
  const descripcion = String(datos.descripcion || '').trim();
  const estado_rol = (datos.estado_rol || 'A').toUpperCase();

  if (!nombre) throw new AppError('El nombre del rol es obligatorio.', 400);
  if (!descripcion) throw new AppError('La descripción del rol es obligatoria.', 400);
  if (!['A', 'I'].includes(estado_rol)) {
    throw new AppError("El estado del rol debe ser 'A' o 'I'.", 400);
  }

  const { ids } = await resolverIdsPermisos(datos.permisos || []);

  const rolCreado = await db.withTransaction(async (client) => {
    const idRol = await rolRepository.agregar({ nombre, descripcion, estado_rol }, client);

    for (const idPermiso of ids) {
      await rolRepository.agregarPermisoARol(idRol, idPermiso, client);
    }

    const completo = await rolRepository.obtenerPorId(idRol, client);

    await auditoriaHelper.registrar({
      tabla: 'roles',
      operacion: 'INSERT',
      idRegistro: idRol,
      datosAnteriores: null,
      datosNuevos: completo,
      idUsuario: actor.id_usuario,
      ip,
      client
    });

    return completo;
  });

  return rolCreado;
}

async function actualizar(idRol, datos, actor, ip) {
  const anterior = await rolRepository.obtenerPorId(idRol);
  if (!anterior) {
    throw new AppError('Rol no encontrado.', 404);
  }

  const nombre = datos.nombre !== undefined ? String(datos.nombre).trim() : anterior.nombre;
  const descripcion =
    datos.descripcion !== undefined ? String(datos.descripcion).trim() : anterior.descripcion;
  const estado_rol =
    datos.estado_rol !== undefined ? String(datos.estado_rol).toUpperCase() : anterior.estado_rol;

  if (!nombre) throw new AppError('El nombre del rol es obligatorio.', 400);
  if (!descripcion) throw new AppError('La descripción del rol es obligatoria.', 400);
  if (!['A', 'I'].includes(estado_rol)) {
    throw new AppError("El estado del rol debe ser 'A' o 'I'.", 400);
  }

  const actualizaPermisos = datos.permisos !== undefined;
  let nuevosIds = anterior.permisos_ids.map(Number);
  let nuevosNombres = anterior.permisos_nombres;

  if (actualizaPermisos) {
    const resuelto = await resolverIdsPermisos(datos.permisos);
    nuevosIds = resuelto.ids;
    nuevosNombres = nuevosIds.map((id) => resuelto.catalogoPorId.get(id).nombre);
  }

  // Protección: no dejar al sistema sin ningún usuario activo con roles.eliminar
  const pierdeProteccion =
    anterior.permisos_nombres.includes('roles.eliminar') &&
    (estado_rol === 'I' || !nuevosNombres.includes('roles.eliminar'));

  if (pierdeProteccion) {
    const otrosAdmins = await rolRepository.contarUsuariosActivosConPermisoExcluyendoRol(
      'roles.eliminar',
      idRol
    );
    if (otrosAdmins === 0) {
      throw new AppError(
        'No se puede desactivar ni quitar roles.eliminar al único rol que administra permisos.',
        409
      );
    }
  }

  const actualizado = await db.withTransaction(async (client) => {
    await rolRepository.modificar({ id_rol: idRol, nombre, descripcion, estado_rol }, client);

    if (actualizaPermisos) {
      const actualesSet = new Set(anterior.permisos_ids.map(Number));
      const nuevosSet = new Set(nuevosIds);

      for (const idActual of actualesSet) {
        if (!nuevosSet.has(idActual)) {
          await rolRepository.eliminarPermisoDeRol(idRol, idActual, client);
        }
      }
      for (const idNuevo of nuevosSet) {
        if (!actualesSet.has(idNuevo)) {
          await rolRepository.agregarPermisoARol(idRol, idNuevo, client);
        }
      }
    }

    const completo = await rolRepository.obtenerPorId(idRol, client);

    await auditoriaHelper.registrar({
      tabla: 'roles',
      operacion: 'UPDATE',
      idRegistro: idRol,
      datosAnteriores: anterior,
      datosNuevos: completo,
      idUsuario: actor.id_usuario,
      ip,
      client
    });

    return completo;
  });

  return actualizado;
}

async function eliminar(idRol, actor, ip) {
  return actualizar(idRol, { estado_rol: 'I' }, actor, ip);
}

module.exports = {
  listarPermisosAgrupados,
  listar,
  obtenerPorId,
  crear,
  actualizar,
  eliminar
};
