class AppError extends Error {
  constructor(mensaje, statusCode = 400, detalles = null) {
    super(mensaje);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.detalles = detalles;
    this.esOperacional = true;
  }
}

function mapearErrorPostgres(err) {
  const code = err.code;
  const msg = String(err.message || '');
  const constraint = String(err.constraint || '');

  // Errores de triggers PL/pgSQL (ERRCODE P0001 o excepciones explícitas)
  if (msg.includes('El historial de inventario (kardex) es inmutable')) {
    return {
      status: 500,
      mensaje: 'El historial de inventario (kardex) es inmutable y no puede modificarse.'
    };
  }

  if (msg.includes('Alguna moto ya no está disponible en tu ubicación')) {
    return {
      status: 409,
      mensaje: msg
    };
  }

  if (
    msg.includes('Debes indicar un serial por cada moto') ||
    msg.includes('Indica el serial de la moto vendida') ||
    msg.includes('Los seriales deben ser válidos y distintos') ||
    msg.includes('Indica seriales válidos y distintos') ||
    msg.includes('La cantidad supera las unidades pendientes')
  ) {
    return {
      status: 400,
      mensaje: msg
    };
  }

  if (code === 'P0001') {
    return {
      status: 400,
      mensaje: msg || 'Error de validación en base de datos.'
    };
  }

  // CHECK constraints (23514)
  if (code === '23514') {
    if (constraint === 'stock_cantidad_check' || msg.includes('stock_cantidad_check')) {
      return {
        status: 409,
        mensaje: 'Stock insuficiente en la ubicación seleccionada.'
      };
    }
    if (constraint === 'movimientos_check' || msg.includes('movimientos_check')) {
      return {
        status: 400,
        mensaje: 'El origen y el destino del movimiento no son válidos (no pueden ser iguales).'
      };
    }
    if (constraint === 'chk_detalle_venta_serial') {
      return {
        status: 400,
        mensaje: 'Cada moto con serial debe registrarse con cantidad igual a 1.'
      };
    }
    if (constraint === 'chk_pago_venta_ref' || constraint === 'chk_pago_compra_ref') {
      return {
        status: 400,
        mensaje: 'La referencia de pago no puede estar vacía.'
      };
    }
    return {
      status: 400,
      mensaje: 'Los datos no cumplen las reglas de validación de la base de datos.'
    };
  }

  // UNIQUE constraints (23505)
  if (code === '23505') {
    if (constraint.includes('serial') || msg.includes('unidades_motos_serial_key')) {
      return {
        status: 409,
        mensaje: 'Uno de los seriales ingresados ya existe en el sistema.'
      };
    }
    if (constraint === 'uq_pago_venta_ref' || constraint === 'uq_pago_compra_ref') {
      return {
        status: 409,
        mensaje: 'Ya existe un pago registrado con esa misma referencia para este método de pago.'
      };
    }
    if (constraint.includes('numero_documento')) {
      return {
        status: 409,
        mensaje: 'Ya existe un registro con ese número de documento.'
      };
    }
    if (constraint.includes('codigo_barras')) {
      return {
        status: 409,
        mensaje: 'El código de barras ya está asignado a otra variante.'
      };
    }
    if (constraint.includes('usuario') || constraint.includes('correo')) {
      return {
        status: 409,
        mensaje: 'El nombre de usuario o correo electrónico ya está en uso.'
      };
    }
    return {
      status: 409,
      mensaje: 'Ya existe un registro duplicado con los mismos datos únicos.'
    };
  }

  // FOREIGN KEY constraints (23503)
  if (code === '23503') {
    return {
      status: 400,
      mensaje: 'Referencia inválida: el registro relacionado no existe o no puede eliminarse porque está en uso.'
    };
  }

  // NOT NULL (23502)
  if (code === '23502') {
    return {
      status: 400,
      mensaje: `Falta un campo obligatorio (${err.column || 'requerido'}).`
    };
  }

  // Tipo de dato o ENUM inválido (22P02)
  if (code === '22P02') {
    return {
      status: 400,
      mensaje: 'Formato de dato o valor enumerado inválido.'
    };
  }

  return null;
}

function manejadorErrores(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  if (err instanceof AppError || err.esOperacional) {
    const body = { ok: false, mensaje: err.message };
    if (err.detalles) body.detalles = err.detalles;
    return res.status(err.statusCode || 400).json(body);
  }

  // Error de JSON malformado en el body
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      ok: false,
      mensaje: 'El cuerpo de la solicitud contiene JSON inválido.'
    });
  }

  const pgMapeado = mapearErrorPostgres(err);
  if (pgMapeado) {
    if (pgMapeado.status >= 500) {
      console.error('[ERROR DB 500]', err);
    }
    return res.status(pgMapeado.status).json({
      ok: false,
      mensaje: pgMapeado.mensaje
    });
  }

  console.error('[ERROR INTERNO]', err);
  return res.status(500).json({
    ok: false,
    mensaje: 'Error interno del servidor. Intente nuevamente.'
  });
}

function rutaNoEncontrada(req, res) {
  return res.status(404).json({
    ok: false,
    mensaje: `Ruta no encontrada: ${req.method} ${req.originalUrl}`
  });
}

module.exports = {
  AppError,
  mapearErrorPostgres,
  manejadorErrores,
  rutaNoEncontrada
};
