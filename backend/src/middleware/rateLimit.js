/**
 * Rate limiter ligero en memoria (sin dependencias externas) para proteger /api/auth/login
 * contra ataques de fuerza bruta por IP.
 */
function crearRateLimit({ ventanaMs = 15 * 60 * 1000, maxIntentos = 12 } = {}) {
  const registros = new Map();

  return (req, res, next) => {
    const ahora = Date.now();
    const ip =
      String(req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress || 'desconocida')
        .split(',')[0]
        .trim();

    let entrada = registros.get(ip);
    if (!entrada || ahora > entrada.expira) {
      entrada = { cuenta: 0, expira: ahora + ventanaMs };
      registros.set(ip, entrada);
    }

    entrada.cuenta += 1;

    // Limpieza periódica simple para no acumular IPs antiguas en memoria
    if (registros.size > 2000) {
      for (const [k, v] of registros.entries()) {
        if (ahora > v.expira) registros.delete(k);
      }
    }

    if (entrada.cuenta > maxIntentos) {
      const minutos = Math.max(1, Math.ceil((entrada.expira - ahora) / 60000));
      return res.status(429).json({
        ok: false,
        mensaje: `Demasiados intentos de inicio de sesión. Intenta nuevamente en ${minutos} minuto(s).`
      });
    }

    return next();
  };
}

module.exports = { crearRateLimit };
