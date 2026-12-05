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
    opcionesTipoDocHtml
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
})();
