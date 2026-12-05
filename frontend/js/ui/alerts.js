/* Componente reutilizable de Alertas inline (estilo pill limpio) y detector de tasa atípica */
globalThis.ErpAlert = (function () {
  const ICONOS = {
    success:
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m9 12 2 2 4-4"/></svg>',
    info:
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 16v-4m0-4h.01"/></svg>',
    warning:
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 9v4m0 4h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"/></svg>',
    error:
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m15 9-6 6m0-6 6 6"/></svg>'
  };

  const RANGOS_DEFECTO = {
    USDT: { min: 0.85, max: 1.15 },
    VES: { min: 10, max: 2500 },
    COP: { min: 1000, max: 10000 }
  };

  /**
   * Genera el HTML de un alert inline limpio (success | info | warning | error).
   */
  function html({ tipo = 'info', titulo = '', mensaje = '', accionTexto = '', accionId = '', dismissible = true } = {}) {
    const t = ICONOS[tipo] ? tipo : 'info';
    return `
      <div class="erp-alert erp-alert-${t}" role="${t === 'error' || t === 'warning' ? 'alert' : 'status'}">
        <span class="erp-alert-icon">${ICONOS[t]}</span>
        <div class="erp-alert-body">
          ${titulo ? `<strong class="erp-alert-title">${esc(titulo)}</strong>` : ''}
          ${mensaje ? `<div class="erp-alert-msg">${esc(mensaje)}</div>` : ''}
        </div>
        ${accionTexto ? `<button type="button" class="erp-alert-action" ${accionId ? `id="${esc(accionId)}"` : ''}>${esc(accionTexto)}</button>` : ''}
        ${dismissible ? `<button type="button" class="erp-alert-close" aria-label="Cerrar alerta" onclick="this.closest('.erp-alert').remove()">×</button>` : ''}
      </div>
    `;
  }

  /**
   * Renderiza una lista de alertas dentro de un contenedor DOM.
   */
  function renderLista(container, alertas = []) {
    if (!container) return;
    const validas = (alertas || []).filter(Boolean);
    if (!validas.length) {
      container.innerHTML = '';
      container.hidden = true;
      return;
    }
    container.hidden = false;
    container.innerHTML = `<div class="erp-alert-stack">${validas.map((a) => html(a)).join('')}</div>`;
  }

  /**
   * Evalúa si una tasa de cambio tecleada se aleja de forma atípica respecto a la última usada
   * (desviación >= 30%) o respecto a un rango razonable de referencia.
   * Devuelve `{ atipica, titulo, mensaje }` o `{ atipica: false }`.
   */
  function evaluarTasaAtipica(moneda, tasaActual, ultimaTasa = null) {
    const curr = String(moneda || 'USD').toUpperCase();
    const tasa = Number(tasaActual);
    if (!tasa || tasa <= 0 || curr === 'USD') {
      return { atipica: false };
    }

    const ref = Number(ultimaTasa);
    if (ref > 0) {
      const diffRel = Math.abs(tasa - ref) / ref;
      if (diffRel >= 0.3) {
        const pct = Math.round(diffRel * 100);
        const dir = tasa > ref ? 'por encima' : 'por debajo';
        return {
          atipica: true,
          titulo: 'Tasa de cambio atípica',
          mensaje: `Ingresaste ${tasa.toFixed(2)} ${curr}/USD (${pct}% ${dir} de la última tasa ${ref.toFixed(2)}). Verifica que no haya un error de dedo antes de guardar.`
        };
      }
      return { atipica: false };
    }

    const rango = RANGOS_DEFECTO[curr];
    if (rango && (tasa < rango.min || tasa > rango.max)) {
      return {
        atipica: true,
        titulo: 'Verifica la tasa de cambio',
        mensaje: `La tasa ${tasa.toFixed(2)} ${curr}/USD está fuera del rango habitual (${rango.min} – ${rango.max}). Revisa antes de confirmar.`
      };
    }

    return { atipica: false };
  }

  /**
   * Actualiza un contenedor de alerta de tasa en tiempo real.
   * Devuelve el resultado de `evaluarTasaAtipica`.
   */
  function mostrarAlertaTasa(container, moneda, tasaActual, ultimaTasa = null) {
    const res = evaluarTasaAtipica(moneda, tasaActual, ultimaTasa);
    if (!container) return res;
    if (!res.atipica) {
      container.innerHTML = '';
      container.hidden = true;
      return res;
    }
    container.hidden = false;
    container.innerHTML = html({
      tipo: 'warning',
      titulo: res.titulo,
      mensaje: res.mensaje,
      dismissible: false
    });
    return res;
  }

  return {
    html,
    renderLista,
    evaluarTasaAtipica,
    mostrarAlertaTasa
  };
})();
