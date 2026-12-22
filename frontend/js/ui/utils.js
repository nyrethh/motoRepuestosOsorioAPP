/* Utilidades compartidas de UI, formato, modales, notificaciones y carga de vistas HTML */
(function () {
  let toastTimer = null;
  const viewCache = new Map();

  const $ = (s, root = document) => root.querySelector(s);

  const esc = (v) =>
    String(v ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[c]));

  const num = (n) => Number(n || 0).toLocaleString('es-VE');

  const money = (n, curr = null) => {
    const c = curr || globalThis.ErpMoneda?.getBase?.() || 'USD';
    return `${c} ${Number(n || 0).toLocaleString('es-VE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })}`;
  };

  const date = (d) =>
    d
      ? new Date(d).toLocaleString('es-VE', {
          dateStyle: 'short',
          timeStyle: 'short',
          timeZone: 'America/Caracas'
        })
      : '—';

  const daysOld = (d) => Math.max(0, Math.floor((Date.now() - new Date(d).getTime()) / 86400000));

  function parseNumero(raw) {
    if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
    const s = String(raw ?? '').trim().replace(/\s+/g, '');
    if (!s) return 0;
    let norm = s;
    if (s.includes(',')) {
      norm = s.replace(/\./g, '').replace(',', '.');
    } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
      norm = s.replace(/\./g, '');
    }
    const n = Number(norm);
    return Number.isFinite(n) ? n : 0;
  }

  function formatearNumeroInput(n, { maxDec = 2, siempreDecimales = false } = {}) {
    const val = typeof n === 'number' ? n : parseNumero(n);
    if (!Number.isFinite(val)) return '';
    const factor = Math.pow(10, maxDec);
    const red = Math.round((val + Number.EPSILON) * factor) / factor;
    const [ent, dec] = red.toFixed(maxDec).split('.');
    const entMiles = ent.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    if (siempreDecimales || Number(dec) !== 0) {
      const decLimpio = siempreDecimales ? dec : dec.replace(/0+$/, '');
      return decLimpio ? `${entMiles},${decLimpio}` : entMiles;
    }
    return entMiles;
  }

  function vincularInputNumerico(input, { maxDec = 2 } = {}) {
    if (!input || input.dataset.numMask === '1') return input;
    input.dataset.numMask = '1';

    const formatearTexto = (raw) => {
      let limpio = String(raw || '').replace(/[^\d.,]/g, '');
      // Si el usuario teclea '.' en teclado numérico cuando ya no hay ',', tratarlo como ',' si son <=2 decimales y no es parte de miles, o simplemente dejar que '.' se convierta en ',' solo si el usuario no está pegando miles
      const tieneComa = limpio.includes(',');
      if (!tieneComa && limpio.includes('.')) {
        const partesPto = limpio.split('.');
        if (partesPto.length === 2 && partesPto[1].length <= maxDec) {
          limpio = partesPto[0] + ',' + partesPto[1];
        }
      }
      const idxComa = limpio.indexOf(',');
      let ent = idxComa >= 0 ? limpio.slice(0, idxComa) : limpio;
      let dec = idxComa >= 0 ? limpio.slice(idxComa + 1).replace(/[.,]/g, '').slice(0, maxDec) : '';
      ent = ent.replace(/\./g, '').replace(/^0+(?=\d)/, '');
      const entMiles = ent.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
      return idxComa >= 0 ? `${entMiles || '0'},${dec}` : entMiles;
    };

    input.addEventListener('input', () => {
      const prev = input.value;
      const selStart = input.selectionStart ?? prev.length;
      const sigAntes = prev.slice(0, selStart).replace(/[^\d,]/g, '').length;
      const nuevo = formatearTexto(prev);
      if (nuevo !== prev) {
        input.value = nuevo;
        let pos = 0;
        let cont = 0;
        while (pos < nuevo.length && cont < sigAntes) {
          if (/[\d,]/.test(nuevo[pos])) cont++;
          pos++;
        }
        try {
          input.setSelectionRange(pos, pos);
        } catch (_) {}
      }
    });

    if (input.value) {
      const n = parseNumero(input.value);
      if (n > 0) input.value = formatearNumeroInput(n, { maxDec });
    }
    return input;
  }

  function toast(msg, esError = false) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.style.background = esError ? '#991b1b' : '#162238';
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.hidden = true;
    }, 4000);
  }

  function openModal(html, { maxWidth = null } = {}) {
    const m = $('#modal');
    if (!m) return;
    m.style.maxWidth = maxWidth || '';
    m.innerHTML = `<button type="button" class="close" aria-label="Cerrar" onclick="closeModal()">×</button>${html}`;
    if (!m.open) m.showModal();
  }

  function closeModal() {
    const m = $('#modal');
    if (m?.open) m.close();
  }

  function exportCSV(nombreArchivo, cabeceras, filas) {
    const escapar = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lineas = [cabeceras.map(escapar).join(','), ...filas.map((f) => f.map(escapar).join(','))];
    const blob = new Blob(['\uFEFF' + lineas.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nombreArchivo;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function loadView(path) {
    if (viewCache.has(path)) return viewCache.get(path);
    const res = await fetch(path, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`No se pudo cargar la vista ${path}`);
    const html = await res.text();
    viewCache.set(path, html);
    return html;
  }

  const TIPOS_DOC_VE = [
    ['Cedula', 'Cédula'],
    ['RUC', 'RIF'],
    ['Pasaporte', 'Pasaporte']
  ];

  function formatTipoDoc(tipo) {
    const t = String(tipo || '');
    if (t === 'RUC') return 'RIF';
    if (t === 'Cedula') return 'Cédula';
    if (t === 'Pasaporte') return 'Pasaporte';
    return t || 'Doc';
  }

  function opcionesTipoDocHtml(seleccionado = 'Cedula') {
    return TIPOS_DOC_VE.map(
      ([val, lbl]) => `<option value="${val}" ${seleccionado === val ? 'selected' : ''}>${lbl}</option>`
    ).join('');
  }

  function formatVarianteDesc(v) {
    return [v?.cilindrada, v?.color, v?.anio_modelo].filter(Boolean).join(' · ');
  }

  globalThis.ErpUI = {
    $,
    esc,
    num,
    money,
    date,
    daysOld,
    toast,
    openModal,
    closeModal,
    exportCSV,
    loadView,
    formatVarianteDesc,
    formatTipoDoc,
    opcionesTipoDocHtml,
    parseNumero,
    formatearNumeroInput,
    vincularInputNumerico
  };

  // Compatibilidad global con vistas existentes
  globalThis.$ = $;
  globalThis.esc = esc;
  globalThis.num = num;
  globalThis.money = money;
  globalThis.date = date;
  globalThis.daysOld = daysOld;
  globalThis.toast = toast;
  globalThis.openModal = openModal;
  globalThis.closeModal = closeModal;
  globalThis.exportCSV = exportCSV;
  globalThis.loadView = loadView;
  globalThis.formatVarianteDesc = formatVarianteDesc;
  globalThis.formatTipoDoc = formatTipoDoc;
  globalThis.opcionesTipoDocHtml = opcionesTipoDocHtml;
  globalThis.parseNumero = parseNumero;
  globalThis.formatearNumeroInput = formatearNumeroInput;
  globalThis.vincularInputNumerico = vincularInputNumerico;
})();
