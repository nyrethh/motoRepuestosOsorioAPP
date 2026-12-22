/* Comprobantes corporativos imprimibles/PDF con QR único por documento y envío por WhatsApp */
globalThis.ErpComprobantes = (function () {
  const KIRO_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.6" stroke="currentColor" width="32" height="32"><path stroke-linecap="round" stroke-linejoin="round" d="M14.25 9.75 16.5 12l-2.25 2.25m-4.5 0L7.5 12l2.25-2.25M6 20.25h12A2.25 2.25 0 0 0 20.25 18V6A2.25 2.25 0 0 0 18 3.75H6A2.25 2.25 0 0 0 3.75 6v12A2.25 2.25 0 0 0 6 20.25Z"/></svg>`;

  const PAISES_WA = [
    { codigo: '58', etiqueta: 'VE +58 (Venezuela)' },
    { codigo: '57', etiqueta: 'CO +57 (Colombia)' },
    { codigo: '54', etiqueta: 'AR +54 (Argentina)' },
    { codigo: '1', etiqueta: 'US +1 (EE.UU. / Canadá)' },
    { codigo: '56', etiqueta: 'CL +56 (Chile)' },
    { codigo: '51', etiqueta: 'PE +51 (Perú)' },
    { codigo: '593', etiqueta: 'EC +593 (Ecuador)' },
    { codigo: '34', etiqueta: 'ES +34 (España)' },
    { codigo: '52', etiqueta: 'MX +52 (México)' },
    { codigo: '507', etiqueta: 'PA +507 (Panamá)' },
    { codigo: '55', etiqueta: 'BR +55 (Brasil)' },
    { codigo: '', etiqueta: 'Otro (incluir código en el número)' }
  ];

  const CODIGOS_CONOCIDOS = ['593', '507', '58', '57', '54', '56', '51', '34', '52', '55', '1'];

  function detectarPaisYNumero(raw = '') {
    const original = String(raw || '').trim();
    if (!original) {
      return { codigo: '58', local: '', nota: 'Sin teléfono guardado. Puedes escribirlo o elegir el contacto en WhatsApp.' };
    }

    const tienePrefijoIntl = original.startsWith('+') || original.startsWith('00');
    let digitos = original.replace(/\D/g, '');
    if (digitos.startsWith('00')) digitos = digitos.slice(2);

    for (const cod of CODIGOS_CONOCIDOS) {
      if (digitos.startsWith(cod)) {
        const resto = digitos.slice(cod.length);
        const esInternacional =
          tienePrefijoIntl ||
          (cod === '58' && resto.length === 10) ||
          (cod === '57' && resto.length === 10) ||
          (cod === '54' && resto.length >= 10) ||
          (cod === '1' && resto.length === 10) ||
          (cod.length === 3 && resto.length >= 8) ||
          (cod.length === 2 && resto.length >= 9 && !digitos.startsWith('0'));
        if (esInternacional && resto.length >= 7) {
          return {
            codigo: cod,
            local: resto.replace(/^0+/, ''),
            nota: `Código de país detectado automáticamente (+${cod}).`
          };
        }
      }
    }

    if (/^0?4(12|14|16|24|26)\d{7}$/.test(digitos)) {
      return {
        codigo: '58',
        local: digitos.replace(/^0/, ''),
        nota: 'Detectado formato móvil de Venezuela (+58).'
      };
    }

    if (/^3\d{9}$/.test(digitos)) {
      return {
        codigo: '57',
        local: digitos,
        nota: 'Detectado formato móvil de Colombia (+57). Verifica el país si corresponde a otro.'
      };
    }

    if (/^(11|15|911)\d{7,8}$/.test(digitos)) {
      return {
        codigo: '54',
        local: digitos,
        nota: 'Posible formato de Argentina (+54). Verifica el código de país antes de enviar.'
      };
    }

    return {
      codigo: '58',
      local: digitos.replace(/^0+/, ''),
      nota: 'No se detectó código de país. Selecciona el país correcto antes de abrir WhatsApp.'
    };
  }

  /**
   * Genera un código QR SVG nítido único por documento (soporta acentos UTF-8).
   */
  function generarQrSvg(texto) {
    try {
      if (typeof globalThis.qrcode !== 'function') return '';
      // Nivel 'L' genera módulos más grandes y fáciles de escanear en papel o pantalla
      const qr = globalThis.qrcode(0, 'L');
      const utf8 = unescape(encodeURIComponent(String(texto || '').slice(0, 700)));
      qr.addData(utf8, 'Byte');
      qr.make();
      return qr.createSvgTag({ cellSize: 4, margin: 4, scalable: true });
    } catch {
      return '';
    }
  }

  function obtenerEstilosFactura() {
    return `
      @page { size: A4; margin: 0; }
      * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
      body {
        margin: 0;
        padding: 0;
        font: 12.5px/1.45 'Segoe UI', system-ui, -apple-system, sans-serif;
        color: #131415;
        background: #F2F4F7;
      }
      .inv-sheet {
        width: 210mm;
        min-height: 296mm;
        margin: 0 auto;
        background: #FFFFFF;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        position: relative;
      }
      .inv-body {
        padding: 0 16mm 10mm;
        flex: 1;
      }
      .inv-top {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        margin-bottom: 18px;
      }
      .inv-logo-flag {
        background: #162238;
        color: #FFFFFF;
        width: 112px;
        padding: 22px 12px 16px;
        text-align: center;
        border-bottom-left-radius: 4px;
        border-bottom-right-radius: 4px;
      }
      .inv-logo-flag .inv-logo-icon {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        color: #DFE9FF;
        margin-bottom: 6px;
      }
      .inv-logo-flag strong {
        display: block;
        font-size: 11px;
        line-height: 1.25;
        letter-spacing: 0.02em;
      }
      .inv-logo-flag small {
        display: block;
        font-size: 8.5px;
        color: #94A3B8;
        margin-top: 3px;
      }
      .inv-doc-heading {
        text-align: right;
        padding-top: 26px;
      }
      .inv-doc-heading h1 {
        margin: 0;
        font-size: 28px;
        font-weight: 800;
        letter-spacing: 0.06em;
        color: #162238;
        text-transform: uppercase;
      }
      .inv-doc-heading .inv-doc-sub {
        font-size: 12px;
        color: #767A8C;
        margin-top: 4px;
      }
      .inv-info-grid {
        display: grid;
        grid-template-columns: 1.15fr 0.85fr;
        gap: 24px;
        margin-bottom: 20px;
      }
      .inv-kicker {
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.06em;
        color: #767A8C;
        text-transform: uppercase;
        margin-bottom: 4px;
      }
      .inv-client-name {
        font-size: 18px;
        font-weight: 750;
        color: #131415;
        margin: 0 0 2px;
      }
      .inv-client-sub {
        font-size: 12px;
        color: #4B5666;
        padding-bottom: 10px;
        border-bottom: 1px solid #DBE1E8;
        margin-bottom: 10px;
      }
      .inv-kv {
        display: grid;
        grid-template-columns: 96px 1fr;
        gap: 3px 8px;
        font-size: 12px;
        color: #4B5666;
      }
      .inv-kv strong {
        color: #131415;
        font-weight: 600;
      }
      .inv-right-meta {
        display: grid;
        gap: 10px;
        align-content: start;
      }
      .inv-table {
        width: 100%;
        border-collapse: collapse;
        margin-bottom: 18px;
        font-variant-numeric: tabular-nums;
      }
      .inv-table thead th {
        background: #162238;
        color: #FFFFFF;
        font-size: 10.5px;
        font-weight: 700;
        letter-spacing: 0.05em;
        text-transform: uppercase;
        padding: 10px 12px;
        text-align: left;
      }
      .inv-table thead th.num,
      .inv-table tbody td.num {
        text-align: right;
        white-space: nowrap;
      }
      .inv-table thead th.center,
      .inv-table tbody td.center {
        text-align: center;
      }
      .inv-table tbody td {
        padding: 10px 12px;
        font-size: 12.5px;
        color: #131415;
        border-bottom: 1px solid #EDF1F6;
        vertical-align: top;
      }
      .inv-table tbody tr:nth-child(even) td {
        background: #F2F4F7;
      }
      .inv-serial-tag {
        display: inline-block;
        margin-top: 3px;
        padding: 2px 6px;
        border-radius: 4px;
        background: #EEF4FF;
        color: #0F295C;
        font-family: ui-monospace, Consolas, monospace;
        font-size: 11px;
        font-weight: 600;
      }
      .inv-summary-row {
        display: grid;
        grid-template-columns: 1fr 270px;
        gap: 24px;
        align-items: start;
        margin-bottom: 18px;
      }
      .inv-due-qr {
        display: flex;
        align-items: flex-start;
        gap: 18px;
      }
      .inv-qr-box {
        width: 156px;
        flex-shrink: 0;
        text-align: center;
        padding: 10px;
        border: 1px solid #DBE1E8;
        border-radius: 10px;
        background: #FFFFFF;
      }
      .inv-qr-box svg {
        display: block;
        width: 134px;
        height: 134px;
        margin: 0 auto;
      }
      .inv-qr-box span {
        display: block;
        font-size: 9.5px;
        color: #767A8C;
        margin-top: 6px;
        line-height: 1.25;
      }
      .inv-due-box {
        padding-top: 4px;
      }
      .inv-due-label {
        font-size: 11px;
        font-weight: 600;
        color: #4B5666;
        text-transform: uppercase;
        letter-spacing: 0.04em;
      }
      .inv-due-amount {
        font-size: 22px;
        font-weight: 800;
        color: #162238;
        margin: 4px 0 6px;
        padding-bottom: 6px;
        border-bottom: 2px solid #162238;
      }
      .inv-due-note {
        font-size: 11px;
        color: #767A8C;
      }
      .inv-totals-box {
        font-variant-numeric: tabular-nums;
      }
      .inv-totals-line {
        display: flex;
        justify-content: space-between;
        padding: 6px 12px;
        font-size: 12.5px;
        color: #4B5666;
        border-bottom: 1px solid #EDF1F6;
      }
      .inv-totals-line strong {
        color: #131415;
      }
      .inv-totals-bar {
        display: flex;
        justify-content: space-between;
        align-items: center;
        background: #162238;
        color: #FFFFFF;
        padding: 10px 14px;
        font-size: 15px;
        font-weight: 800;
        margin-top: 4px;
        border-radius: 4px;
      }
      .inv-pagos-mini {
        margin-bottom: 16px;
        padding: 10px 12px;
        background: #F8FAFC;
        border: 1px solid #DBE1E8;
        border-radius: 6px;
        font-size: 11.5px;
      }
      .inv-pagos-mini strong {
        display: block;
        margin-bottom: 4px;
        color: #162238;
        text-transform: uppercase;
        font-size: 10px;
        letter-spacing: 0.05em;
      }
      .inv-bottom-notes {
        display: grid;
        grid-template-columns: 1.3fr 0.7fr;
        gap: 24px;
        align-items: end;
        margin-top: 14px;
      }
      .inv-terms h4 {
        margin: 0 0 4px;
        font-size: 12px;
        color: #162238;
      }
      .inv-terms p {
        margin: 0;
        font-size: 11px;
        color: #767A8C;
        line-height: 1.45;
      }
      .inv-signature {
        text-align: center;
      }
      .inv-signature-line {
        border-top: 1px solid #4B5666;
        padding-top: 6px;
        margin-top: 34px;
        font-size: 12px;
        font-weight: 600;
        color: #131415;
      }
      .inv-signature small {
        display: block;
        font-size: 10.5px;
        color: #767A8C;
      }
      .inv-footer-wrap {
        margin-top: auto;
      }
      .inv-footer-contact {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 12px;
        padding: 12px 16mm;
        border-top: 1px solid #DBE1E8;
        font-size: 11px;
        color: #4B5666;
      }
      .inv-footer-strip {
        height: 14px;
        background: #162238;
      }
      .no-print {
        display: flex;
        justify-content: center;
        gap: 10px;
        padding: 12px;
        background: #162238;
      }
      .no-print button {
        padding: 8px 16px;
        border-radius: 8px;
        border: 1px solid rgba(255,255,255,0.22);
        background: #1153ED;
        color: #FFFFFF;
        font-weight: 600;
        cursor: pointer;
      }
      .no-print button.sec {
        background: transparent;
        color: #E2E8F0;
      }
      @media print {
        body { background: #FFFFFF; }
        .no-print { display: none !important; }
        .inv-sheet { width: 100%; min-height: 296mm; }
      }
    `;
  }

  function imprimirHtml(titulo, sheetHtml) {
    const win = window.open('', '_blank', 'width=860,height=960');
    if (!win) {
      toast('Permite ventanas emergentes en tu navegador para imprimir el comprobante.', true);
      return;
    }

    win.document.open();
    win.document.write(`<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <title>${esc(titulo)} · Moto Repuestos Osorio</title>
  <style>${obtenerEstilosFactura()}</style>
</head>
<body>
  <div class="no-print">
    <button type="button" class="sec" onclick="window.close()">Cerrar</button>
    <button type="button" onclick="window.print()">Imprimir / Guardar PDF</button>
  </div>
  ${sheetHtml}
  <script>
    window.addEventListener('load', function () {
      setTimeout(function () { window.print(); }, 260);
    });
  </script>
</body>
</html>`);
    win.document.close();
  }

  /**
   * Genera un archivo PDF real con html2pdf.js.
   * - Si `modo === 'compartir'` y el dispositivo soporta Web Share API con archivos (Android / iOS),
   *   abre el menú nativo para enviar el PDF directo a WhatsApp.
   * - En escritorio (o sin Web Share de archivos), descarga el .pdf inmediatamente.
   */
  async function generarYCompartirPdf({ nombreArchivo, sheetHtml, titulo, textoResumen = '', soloDescargar = false }) {
    if (typeof globalThis.html2pdf !== 'function') {
      toast('El generador PDF no está disponible sin conexión; usando vista de impresión.', true);
      imprimirHtml(titulo, sheetHtml);
      return false;
    }

    const host = document.createElement('div');
    host.style.position = 'fixed';
    host.style.left = '-99999px';
    host.style.top = '0';
    host.style.width = '210mm';
    host.style.background = '#FFFFFF';
    host.innerHTML = `<style>${obtenerEstilosFactura()}</style>${sheetHtml}`;
    document.body.appendChild(host);

    const target = host.querySelector('.inv-sheet') || host;
    const opciones = {
      margin: 0,
      filename: nombreArchivo,
      image: { type: 'jpeg', quality: 0.96 },
      html2canvas: { scale: 2, useCORS: true, logging: false, backgroundColor: '#FFFFFF' },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
    };

    try {
      toast('Generando PDF…');
      const worker = globalThis.html2pdf().set(opciones).from(target);

      if (!soloDescargar && navigator.share && navigator.canShare) {
        const blob = await worker.outputPdf('blob');
        const file = new File([blob], nombreArchivo, { type: 'application/pdf' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: titulo,
            text: textoResumen || titulo,
            files: [file]
          });
          return true;
        }
      }

      await worker.save();
      toast(`PDF descargado: ${nombreArchivo}`);
      return true;
    } catch (err) {
      if (err && err.name === 'AbortError') return false;
      toast('No se pudo generar el PDF automático; abriendo vista de impresión.', true);
      imprimirHtml(titulo, sheetHtml);
      return false;
    } finally {
      host.remove();
    }
  }

  function abrirModalWhatsApp({ titulo = 'Enviar por WhatsApp', telefono = '', texto = '', pdfConfig = null }) {
    const det = detectarPaisYNumero(telefono);
    const opcionesPais = PAISES_WA.map(
      (p) => `<option value="${p.codigo}" ${p.codigo === det.codigo ? 'selected' : ''}>${esc(p.etiqueta)}</option>`
    ).join('');

    openModal(
      `
      <h2>${esc(titulo)}</h2>
      <p class="caption" style="margin-top:0">${esc(det.nota)}</p>

      <div class="modal-form" style="display:grid;gap:14px">
        <div class="form-grid">
          <label>País / código de área
            <select id="wa-pais">${opcionesPais}</select>
          </label>
          <label>Número de WhatsApp (sin el 0 inicial)
            <input type="tel" id="wa-numero" value="${esc(det.local)}" autocomplete="tel">
          </label>
        </div>

        <label>Mensaje a enviar (puedes editarlo antes de abrir WhatsApp)
          <textarea id="wa-texto" rows="8" style="font-family:ui-monospace,Consolas,monospace;font-size:12.5px;line-height:1.45">${esc(texto)}</textarea>
        </label>

        <div class="form-footer" style="flex-wrap:wrap;gap:8px;justify-content:space-between">
          <div style="display:flex;flex-wrap:wrap;gap:8px">
            <button type="button" class="button secondary small" id="wa-btn-copiar">Copiar texto</button>
            ${pdfConfig ? `<button type="button" class="button secondary small" id="wa-btn-pdf">${ErpIcon('share', 15)} Enviar / Descargar PDF</button>` : ''}
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px">
            <button type="button" class="button secondary small" id="wa-btn-sin-num">Elegir contacto</button>
            <button type="button" class="button btn-whatsapp small" id="wa-btn-enviar">${ErpIcon('whatsapp', 16)} Abrir WhatsApp</button>
          </div>
        </div>
      </div>
    `,
      { maxWidth: '600px' }
    );

    const obtenerMensaje = () => ($('#wa-texto')?.value || '').trim();

    $('#wa-btn-copiar').onclick = async () => {
      try {
        await navigator.clipboard.writeText(obtenerMensaje());
        toast('Mensaje copiado al portapapeles.');
      } catch {
        toast('No se pudo copiar automáticamente; selecciona el texto manualmente.', true);
      }
    };

    if (pdfConfig && $('#wa-btn-pdf')) {
      $('#wa-btn-pdf').onclick = async () => {
        await generarYCompartirPdf({ ...pdfConfig, textoResumen: obtenerMensaje() });
      };
    }

    $('#wa-btn-sin-num').onclick = () => {
      window.open(`https://wa.me/?text=${encodeURIComponent(obtenerMensaje())}`, '_blank', 'noopener');
    };

    $('#wa-btn-enviar').onclick = () => {
      const cod = ($('#wa-pais')?.value || '').replace(/\D/g, '');
      const numLocal = ($('#wa-numero')?.value || '').replace(/\D/g, '').replace(/^0+/, '');
      const msg = obtenerMensaje();

      if (!numLocal) {
        toast('Escribe un número o usa "Elegir contacto".', true);
        $('#wa-numero')?.focus();
        return;
      }

      const numeroFinal = cod && !numLocal.startsWith(cod) ? `${cod}${numLocal}` : numLocal;
      if (numeroFinal.length < 8) {
        toast('El número parece incompleto. Verifica el código de país y los dígitos.', true);
        return;
      }

      window.open(`https://wa.me/${numeroFinal}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
    };
  }

  /* ===================== 1. NOTA DE VENTA ===================== */
  function construirQrPayloadVenta(v) {
    const seriales = (v.detalles || []).map((d) => d.serial).filter(Boolean);
    return [
      `MOTO REPUESTOS OSORIO`,
      `Factura: ${v.numero_factura || v.numero_venta}`,
      `Venta: ${v.numero_venta}`,
      `Fecha: ${date(v.fecha)}`,
      `Sede: ${v.ubicacion_nombre || v.fk_ubicacion_origen}`,
      `Cliente: ${v.cliente_nombre || 'Cliente general'}`,
      seriales.length ? `Seriales: ${seriales.join(', ')}` : null,
      `Total: ${money(v.total_base, v.moneda_base)}`,
      `Abonado: ${money(v.abonado_base, v.moneda_base)}`,
      `Saldo: ${money(v.saldo_base, v.moneda_base)}`
    ]
      .filter(Boolean)
      .join('\n');
  }

  function construirTextoVenta(v) {
    const lineas = [
      `*MOTO REPUESTOS OSORIO*`,
      `Nota de Venta: *${v.numero_venta}*`,
      v.numero_factura ? `Factura: ${v.numero_factura}` : null,
      `Fecha: ${date(v.fecha)}`,
      `Sucursal: ${v.ubicacion_nombre || v.fk_ubicacion_origen}`,
      `Cliente: ${v.cliente_nombre || 'Cliente general'}${v.cliente_documento ? ` (${formatTipoDoc(v.cliente_tipo_documento || '')}: ${v.cliente_documento})` : ''}`,
      `Condición: ${v.tipo_pago === 'credito' ? 'Crédito' : 'Contado'}`,
      ``,
      `*Detalle:*`
    ].filter((x) => x !== null);

    (v.detalles || []).forEach((d) => {
      const varDesc = [d.cilindrada, d.color, d.anio_modelo].filter(Boolean).join(' · ');
      lineas.push(`• ${d.cantidad}x ${d.producto_nombre}${varDesc ? ` (${varDesc})` : ''} — ${money(d.subtotal_base, v.moneda_base)}`);
      if (d.serial) lineas.push(`  Serial: *${d.serial}*`);
    });

    lineas.push(``);
    if (Number(v.descuento) > 0) lineas.push(`Descuento: -${money(v.descuento, v.moneda_base)}`);
    if (Number(v.impuesto) > 0) lineas.push(`Impuesto: +${money(v.impuesto, v.moneda_base)}`);
    lineas.push(`*Total: ${money(v.total_base, v.moneda_base)}*`);
    if (Number(v.abonado_base) > 0) lineas.push(`Abonado: ${money(v.abonado_base, v.moneda_base)}`);
    lineas.push(Number(v.saldo_base) > 0 ? `*Saldo pendiente: ${money(v.saldo_base, v.moneda_base)}*` : `Estado: Pagada`);

    if ((v.pagos || []).length) {
      lineas.push(``, `*Pagos registrados:*`);
      v.pagos.forEach((p) => {
        lineas.push(`• ${money(p.monto_recibido, p.moneda)} (${p.metodo_pago}) = ${money(p.monto_base, v.moneda_base)}${p.referencia ? ` · Ref: ${p.referencia}` : ''}`);
      });
    }

    lineas.push(``, `¡Gracias por su compra!`);
    return lineas.join('\n');
  }

  function construirSheetVenta(v) {
    const docCliente = v.cliente_documento
      ? `${formatTipoDoc(v.cliente_tipo_documento || '')}: ${v.cliente_documento}`
      : '—';
    const qrSvg = generarQrSvg(construirQrPayloadVenta(v));

    const filas = (v.detalles || [])
      .map((d, idx) => {
        const varDesc = [d.cilindrada, d.color, d.anio_modelo].filter(Boolean).join(' · ');
        return `
          <tr>
            <td class="center">${String(idx + 1).padStart(2, '0')}</td>
            <td>
              <strong>${esc(d.producto_nombre)}</strong>
              ${varDesc ? `<div style="font-size:11px;color:#767A8C">${esc(varDesc)}</div>` : ''}
              ${d.serial ? `<span class="inv-serial-tag">Serial: ${esc(d.serial)}</span>` : ''}
            </td>
            <td class="num">${money(d.precio_unitario_base, v.moneda_base)}</td>
            <td class="center">${num(d.cantidad)}</td>
            <td class="num"><strong>${money(d.subtotal_base, v.moneda_base)}</strong></td>
          </tr>`;
      })
      .join('');

    const pagosHtml = (v.pagos || []).length
      ? `
        <div class="inv-pagos-mini">
          <strong>Pagos aplicados</strong>
          ${v.pagos
            .map(
              (p) =>
                `<div>• ${date(p.fecha_pago)} — ${money(p.monto_recibido, p.moneda)} (${esc(p.metodo_pago)}) · Tasa ${Number(p.tasa_cambio).toFixed(2)} = <b>${money(p.monto_base, v.moneda_base)}</b>${p.referencia ? ` · Ref: ${esc(p.referencia)}` : ''}</div>`
            )
            .join('')}
        </div>`
      : '';

    return `
      <div class="inv-sheet">
        <div class="inv-body">
          <div class="inv-top">
            <div class="inv-logo-flag">
              <div class="inv-logo-icon">${KIRO_LOGO_SVG}</div>
              <strong>Moto Repuestos Osorio</strong>
              <small>Kiro - Inventario</small>
            </div>
            <div class="inv-doc-heading">
              <h1>Nota de Venta</h1>
              <div class="inv-doc-sub">${esc(v.ubicacion_nombre || v.fk_ubicacion_origen)}</div>
            </div>
          </div>

          <div class="inv-info-grid">
            <div>
              <div class="inv-kicker">Facturado a</div>
              <div class="inv-client-name">${esc(v.cliente_nombre || 'Cliente general')}</div>
              <div class="inv-client-sub">${esc(docCliente)}</div>
              <div class="inv-kv">
                <span>Teléfono:</span><strong>${esc(v.cliente_telefono || '—')}</strong>
                <span>Condición:</span><strong>${v.tipo_pago === 'credito' ? 'Crédito (CxC)' : 'Contado'}</strong>
              </div>
            </div>

            <div class="inv-right-meta">
              <div class="inv-kv">
                <span>N° Venta:</span><strong>${esc(v.numero_venta)}</strong>
                <span>Factura:</span><strong>${esc(v.numero_factura || '—')}</strong>
                <span>Fecha:</span><strong>${date(v.fecha)}</strong>
                <span>Vendedor:</span><strong>${esc(v.usuario_nombre || v.usuario_login || '—')}</strong>
              </div>
            </div>
          </div>

          <table class="inv-table">
            <thead>
              <tr>
                <th class="center" style="width:42px">#</th>
                <th>Descripción</th>
                <th class="num" style="width:110px">Precio</th>
                <th class="center" style="width:70px">Cant.</th>
                <th class="num" style="width:115px">Monto</th>
              </tr>
            </thead>
            <tbody>${filas}</tbody>
          </table>

          <div class="inv-summary-row">
            <div class="inv-due-qr">
              ${
                qrSvg
                  ? `<div class="inv-qr-box">${qrSvg}<span>QR único · ${esc(v.numero_factura || v.numero_venta)}</span></div>`
                  : ''
              }
              <div class="inv-due-box">
                <div class="inv-due-label">Saldo pendiente</div>
                <div class="inv-due-amount">${money(v.saldo_base, v.moneda_base)}</div>
                <div class="inv-due-note">${Number(v.saldo_base) > 0 ? 'Cuenta por cobrar activa' : 'Factura cancelada en su totalidad'}</div>
              </div>
            </div>

            <div class="inv-totals-box">
              <div class="inv-totals-line"><span>Sub Total</span><strong>${money(v.subtotal, v.moneda_base)}</strong></div>
              ${Number(v.descuento) > 0 ? `<div class="inv-totals-line"><span>Descuento</span><span>− ${money(v.descuento, v.moneda_base)}</span></div>` : ''}
              ${Number(v.impuesto) > 0 ? `<div class="inv-totals-line"><span>Impuesto</span><span>+ ${money(v.impuesto, v.moneda_base)}</span></div>` : ''}
              <div class="inv-totals-line"><span>Abonado</span><strong>${money(v.abonado_base, v.moneda_base)}</strong></div>
              <div class="inv-totals-bar"><span>TOTAL</span><span>${money(v.total_base, v.moneda_base)}</span></div>
            </div>
          </div>

          ${pagosHtml}

          <div class="inv-bottom-notes">
            <div class="inv-terms">
              <h4>Términos y condiciones</h4>
              <p>Verifique los seriales de chasis/motor y repuestos al momento de la entrega. Conserve este comprobante o su código QR para garantías, soporte o seguimiento de abonos.</p>
            </div>
            <div class="inv-signature">
              <div class="inv-signature-line">Moto Repuestos Osorio</div>
              <small>Firma / Sello autorizado</small>
            </div>
          </div>
        </div>

        <div class="inv-footer-wrap">
          <div class="inv-footer-contact">
            <div><strong>Sede:</strong> ${esc(v.ubicacion_nombre || v.fk_ubicacion_origen)}</div>
            <div><strong>Sistema:</strong> Kiro - Inventario</div>
            <div><strong>Emitido:</strong> ${date(v.fecha)}</div>
          </div>
          <div class="inv-footer-strip"></div>
        </div>
      </div>
    `;
  }

  function imprimirVenta(v) {
    imprimirHtml(`Nota de Venta ${v.numero_venta}`, construirSheetVenta(v));
  }

  function compartirPdfVenta(v) {
    const nombre = `${(v.numero_factura || v.numero_venta || 'nota_venta').replace(/[^\w-]/g, '_')}.pdf`;
    return generarYCompartirPdf({
      nombreArchivo: nombre,
      sheetHtml: construirSheetVenta(v),
      titulo: `Nota de Venta ${v.numero_venta}`,
      textoResumen: construirTextoVenta(v)
    });
  }

  function whatsappVenta(v) {
    const nombre = `${(v.numero_factura || v.numero_venta || 'nota_venta').replace(/[^\w-]/g, '_')}.pdf`;
    abrirModalWhatsApp({
      titulo: `Enviar Nota ${v.numero_venta} por WhatsApp`,
      telefono: v.cliente_telefono || '',
      texto: construirTextoVenta(v),
      pdfConfig: {
        nombreArchivo: nombre,
        sheetHtml: construirSheetVenta(v),
        titulo: `Nota de Venta ${v.numero_venta}`
      }
    });
  }

  /* ===================== 2. ESTADO DE CUENTA CxC ===================== */
  function construirTextoEstadoCuenta(d) {
    const cli = d.cliente || {};
    const res = d.resumen || {};
    const nombre = `${cli.nombre || ''} ${cli.apellidos || ''}`.trim();
    const lineas = [
      `*MOTO REPUESTOS OSORIO*`,
      `Estado de Cuenta · *${nombre}*`,
      cli.numero_documento ? `Documento: ${formatTipoDoc(cli.tipo_documento || '')} ${cli.numero_documento}` : null,
      ``,
      `Total facturado: ${money(res.total_facturado)}`,
      `Total abonado: ${money(res.total_abonado)}`,
      `*Saldo pendiente: ${money(res.saldo_total)}*`
    ].filter((x) => x !== null);

    const pendientes = (d.facturas || []).filter((f) => Number(f.saldo_base || 0) > 0);
    if (pendientes.length) {
      lineas.push(``, `*Facturas pendientes:*`);
      pendientes.forEach((f) => {
        lineas.push(`• ${f.numero_factura} (${date(f.fecha_emision)}) — Saldo: *${money(f.saldo_base)}*`);
      });
    }

    if ((d.pagos || []).length) {
      lineas.push(``, `*Últimos abonos:*`);
      d.pagos.slice(0, 5).forEach((p) => {
        lineas.push(`• ${date(p.fecha_pago)}: ${money(p.monto_recibido, p.moneda)} (${p.metodo_pago}) = ${money(p.monto_base)}`);
      });
    }

    lineas.push(``, `Quedamos atentos para cualquier consulta.`);
    return lineas.join('\n');
  }

  function construirSheetEstadoCuenta(d) {
    const cli = d.cliente || {};
    const res = d.resumen || {};
    const nombre = `${cli.nombre || ''} ${cli.apellidos || ''}`.trim();
    const qrSvg = generarQrSvg(
      `MOTO REPUESTOS OSORIO\nEstado de Cuenta\nCliente: ${nombre}\nDoc: ${cli.numero_documento || '—'}\nFacturado: ${money(res.total_facturado)}\nAbonado: ${money(res.total_abonado)}\nSaldo: ${money(res.saldo_total)}`
    );

    const filasPagos = (d.pagos || [])
      .map(
        (p, idx) => `
        <tr>
          <td class="center">${String(idx + 1).padStart(2, '0')}</td>
          <td><strong>${esc(p.numero_factura || 'Abono')}</strong><div style="font-size:11px;color:#767A8C">${date(p.fecha_pago)} · ${esc(p.metodo_pago)} (${esc(p.moneda)})</div></td>
          <td class="num">${money(p.monto_recibido, p.moneda)}</td>
          <td class="center">${Number(p.tasa_cambio).toFixed(2)}</td>
          <td class="num"><strong>${money(p.monto_base)}</strong></td>
        </tr>`
      )
      .join('') || '<tr><td colspan="5" class="center">Sin abonos registrados aún.</td></tr>';

    return `
      <div class="inv-sheet">
        <div class="inv-body">
          <div class="inv-top">
            <div class="inv-logo-flag">
              <div class="inv-logo-icon">${KIRO_LOGO_SVG}</div>
              <strong>Moto Repuestos Osorio</strong>
              <small>Kiro - Inventario</small>
            </div>
            <div class="inv-doc-heading">
              <h1>Estado de Cuenta</h1>
              <div class="inv-doc-sub">Cuentas por Cobrar</div>
            </div>
          </div>

          <div class="inv-info-grid">
            <div>
              <div class="inv-kicker">Cliente</div>
              <div class="inv-client-name">${esc(nombre)}</div>
              <div class="inv-client-sub">${esc(formatTipoDoc(cli.tipo_documento || ''))}: ${esc(cli.numero_documento || '—')}</div>
              <div class="inv-kv">
                <span>Teléfono:</span><strong>${esc(cli.telefono || '—')}</strong>
                <span>Correo:</span><strong>${esc(cli.correo || '—')}</strong>
              </div>
            </div>
            <div class="inv-right-meta">
              <div class="inv-kv">
                <span>Emisión:</span><strong>${date(new Date().toISOString())}</strong>
                <span>Abonos:</span><strong>${num((d.pagos || []).length)} registro(s)</strong>
              </div>
            </div>
          </div>

          <table class="inv-table">
            <thead>
              <tr>
                <th class="center" style="width:42px">#</th>
                <th>Factura / Detalle de pago</th>
                <th class="num" style="width:120px">Recibido</th>
                <th class="center" style="width:75px">Tasa</th>
                <th class="num" style="width:115px">Equiv. USD</th>
              </tr>
            </thead>
            <tbody>${filasPagos}</tbody>
          </table>

          <div class="inv-summary-row">
            <div class="inv-due-qr">
              ${qrSvg ? `<div class="inv-qr-box">${qrSvg}<span>QR estado de cuenta</span></div>` : ''}
              <div class="inv-due-box">
                <div class="inv-due-label">Saldo pendiente</div>
                <div class="inv-due-amount">${money(res.saldo_total)}</div>
                <div class="inv-due-note">Corte al ${date(new Date().toISOString())}</div>
              </div>
            </div>

            <div class="inv-totals-box">
              <div class="inv-totals-line"><span>Total facturado</span><strong>${money(res.total_facturado)}</strong></div>
              <div class="inv-totals-line"><span>Total abonado</span><strong>${money(res.total_abonado)}</strong></div>
              <div class="inv-totals-bar"><span>SALDO</span><span>${money(res.saldo_total)}</span></div>
            </div>
          </div>
        </div>

        <div class="inv-footer-wrap">
          <div class="inv-footer-contact">
            <div><strong>Empresa:</strong> Moto Repuestos Osorio</div>
            <div><strong>Sistema:</strong> Kiro - Inventario</div>
            <div><strong>Corte:</strong> ${date(new Date().toISOString())}</div>
          </div>
          <div class="inv-footer-strip"></div>
        </div>
      </div>
    `;
  }

  function imprimirEstadoCuenta(d) {
    const cli = d.cliente || {};
    const nombre = `${cli.nombre || ''} ${cli.apellidos || ''}`.trim();
    imprimirHtml(`Estado de Cuenta - ${nombre}`, construirSheetEstadoCuenta(d));
  }

  function compartirPdfEstadoCuenta(d) {
    const cli = d.cliente || {};
    const nombre = `${cli.nombre || ''} ${cli.apellidos || ''}`.trim();
    const archivo = `estado_cuenta_${(cli.numero_documento || 'cliente').replace(/[^\w-]/g, '_')}.pdf`;
    return generarYCompartirPdf({
      nombreArchivo: archivo,
      sheetHtml: construirSheetEstadoCuenta(d),
      titulo: `Estado de Cuenta - ${nombre}`,
      textoResumen: construirTextoEstadoCuenta(d)
    });
  }

  function whatsappEstadoCuenta(d) {
    const cli = d.cliente || {};
    const nombre = `${cli.nombre || ''} ${cli.apellidos || ''}`.trim();
    const archivo = `estado_cuenta_${(cli.numero_documento || 'cliente').replace(/[^\w-]/g, '_')}.pdf`;
    abrirModalWhatsApp({
      titulo: 'Enviar Estado de Cuenta por WhatsApp',
      telefono: cli.telefono || '',
      texto: construirTextoEstadoCuenta(d),
      pdfConfig: {
        nombreArchivo: archivo,
        sheetHtml: construirSheetEstadoCuenta(d),
        titulo: `Estado de Cuenta - ${nombre}`
      }
    });
  }

  /* ===================== 3. GUÍA DE TRASLADO ===================== */
  function construirTextoTraslado(t) {
    const varDesc = [t.cilindrada, t.color, t.anio_modelo].filter(Boolean).join(' · ');
    const seriales = t.seriales || [];
    const lineas = [
      `*MOTO REPUESTOS OSORIO*`,
      `*Guía de Traslado entre Sedes*`,
      `Fecha: ${date(t.fecha)}`,
      `Origen: ${t.origen_nombre || t.origen}`,
      `Destino: *${t.destino_nombre || t.destino}*`,
      ``,
      `Producto: *${t.producto_nombre}*${varDesc ? ` (${varDesc})` : ''}`,
      `Cantidad: *${num(t.cantidad)}* ${Number(t.cantidad) === 1 ? 'unidad' : 'unidades'}`
    ];

    if (seriales.length) {
      lineas.push(`Seriales:`);
      seriales.forEach((s) => lineas.push(`• ${s}`));
    }
    if (t.nota) lineas.push(`Observaciones: ${t.nota}`);
    if (t.actor) lineas.push(`Despachado por: ${t.actor}`);
    return lineas.join('\n');
  }

  function construirSheetTraslado(t) {
    const varDesc = [t.cilindrada, t.color, t.anio_modelo].filter(Boolean).join(' · ');
    const seriales = t.seriales || [];
    const qrSvg = generarQrSvg(
      `MOTO REPUESTOS OSORIO\nGuía de Traslado\nFecha: ${date(t.fecha)}\nOrigen: ${t.origen_nombre || t.origen}\nDestino: ${t.destino_nombre || t.destino}\nProducto: ${t.producto_nombre}\nCant: ${t.cantidad}${seriales.length ? `\nSeriales: ${seriales.join(', ')}` : ''}`
    );

    return `
      <div class="inv-sheet">
        <div class="inv-body">
          <div class="inv-top">
            <div class="inv-logo-flag">
              <div class="inv-logo-icon">${KIRO_LOGO_SVG}</div>
              <strong>Moto Repuestos Osorio</strong>
              <small>Kiro - Inventario</small>
            </div>
            <div class="inv-doc-heading">
              <h1>Guía de Traslado</h1>
              <div class="inv-doc-sub">Control interno de inventario</div>
            </div>
          </div>

          <div class="inv-info-grid">
            <div>
              <div class="inv-kicker">Ruta de traslado</div>
              <div class="inv-client-name">${esc(t.origen_nombre || t.origen)} → ${esc(t.destino_nombre || t.destino)}</div>
              <div class="inv-client-sub">Movimiento auditado en Kardex</div>
            </div>
            <div class="inv-right-meta">
              <div class="inv-kv">
                <span>Fecha:</span><strong>${date(t.fecha)}</strong>
                <span>Despachado:</span><strong>${esc(t.actor || '—')}</strong>
              </div>
            </div>
          </div>

          <table class="inv-table">
            <thead>
              <tr>
                <th class="center" style="width:42px">#</th>
                <th>Producto / Variante</th>
                <th class="center" style="width:80px">Cant.</th>
                <th>Seriales</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td class="center">01</td>
                <td>
                  <strong>${esc(t.producto_nombre)}</strong>
                  ${varDesc ? `<div style="font-size:11px;color:#767A8C">${esc(varDesc)}</div>` : ''}
                  ${t.fk_producto ? `<div style="font-size:11px;color:#767A8C">Código: ${esc(t.fk_producto)}</div>` : ''}
                </td>
                <td class="center"><strong>${num(t.cantidad)}</strong></td>
                <td>${seriales.length ? seriales.map((s) => `<span class="inv-serial-tag" style="margin-right:4px">${esc(s)}</span>`).join('') : '—'}</td>
              </tr>
            </tbody>
          </table>

          <div class="inv-summary-row">
            <div class="inv-due-qr">
              ${qrSvg ? `<div class="inv-qr-box">${qrSvg}<span>QR guía traslado</span></div>` : ''}
              <div class="inv-due-box">
                <div class="inv-due-label">Observaciones</div>
                <div class="inv-due-note" style="font-size:12.5px;color:#131415;margin-top:4px">${esc(t.nota || 'Sin observaciones adicionales.')}</div>
              </div>
            </div>
            <div class="inv-totals-box">
              <div class="inv-totals-bar"><span>UNIDADES</span><span>${num(t.cantidad)}</span></div>
            </div>
          </div>

          <div class="inv-bottom-notes" style="grid-template-columns:1fr 1fr">
            <div class="inv-signature">
              <div class="inv-signature-line">Entregado por (${esc(t.origen_nombre || t.origen)})</div>
              <small>Nombre y firma</small>
            </div>
            <div class="inv-signature">
              <div class="inv-signature-line">Recibido conforme (${esc(t.destino_nombre || t.destino)})</div>
              <small>Nombre y firma</small>
            </div>
          </div>
        </div>

        <div class="inv-footer-wrap">
          <div class="inv-footer-contact">
            <div><strong>Origen:</strong> ${esc(t.origen_nombre || t.origen)}</div>
            <div><strong>Destino:</strong> ${esc(t.destino_nombre || t.destino)}</div>
            <div><strong>Sistema:</strong> Kiro - Inventario</div>
          </div>
          <div class="inv-footer-strip"></div>
        </div>
      </div>
    `;
  }

  function imprimirTraslado(t) {
    imprimirHtml(`Guía de Traslado - ${t.producto_nombre}`, construirSheetTraslado(t));
  }

  function compartirPdfTraslado(t) {
    const archivo = `guia_traslado_${(t.fk_producto || 'item').replace(/[^\w-]/g, '_')}.pdf`;
    return generarYCompartirPdf({
      nombreArchivo: archivo,
      sheetHtml: construirSheetTraslado(t),
      titulo: `Guía de Traslado - ${t.producto_nombre}`,
      textoResumen: construirTextoTraslado(t)
    });
  }

  function whatsappTraslado(t) {
    const archivo = `guia_traslado_${(t.fk_producto || 'item').replace(/[^\w-]/g, '_')}.pdf`;
    abrirModalWhatsApp({
      titulo: 'Compartir Guía de Traslado por WhatsApp',
      telefono: '',
      texto: construirTextoTraslado(t),
      pdfConfig: {
        nombreArchivo: archivo,
        sheetHtml: construirSheetTraslado(t),
        titulo: `Guía de Traslado - ${t.producto_nombre}`
      }
    });
  }

  /* ===================== 4. COMPROBANTE DE CAJA Y TESORERÍA ===================== */
  const CAJA_LABELS = {
    ingreso_servicio: 'Ingreso por Repuestos / Servicio',
    egreso_gasto: 'Egreso / Gasto de Caja',
    traslado_caja: 'Retiro / Traslado de Efectivo',
    fondo_inicial: 'Fondo Inicial de Caja'
  };

  function construirTextoCaja(m) {
    const titulo = CAJA_LABELS[m.tipo] || 'Movimiento de Caja';
    const ruta =
      m.tipo === 'traslado_caja'
        ? `Origen: ${m.origen_nombre || m.fk_ubicacion_origen}\nDestino: *${m.destino_nombre || m.fk_ubicacion_destino}*`
        : m.tipo === 'egreso_gasto'
          ? `Sucursal: ${m.origen_nombre || m.fk_ubicacion_origen} → Externo`
          : `Sucursal: *${m.destino_nombre || m.fk_ubicacion_destino}*`;

    return [
      `*MOTO REPUESTOS OSORIO*`,
      `*${titulo}* (${m.numero_movimiento})`,
      `Fecha: ${date(m.fecha)}`,
      ruta,
      m.categoria_gasto ? `Categoría: ${m.categoria_gasto}` : null,
      `Concepto: ${m.concepto}`,
      m.responsable ? `Responsable: *${m.responsable}*` : null,
      ``,
      `*Monto: ${money(m.monto, m.moneda)}* (${m.metodo_pago})`,
      m.moneda !== 'USD' ? `Equivalente USD: ${money(m.monto_base, 'USD')} (Tasa ${Number(m.tasa_cambio).toFixed(2)})` : null,
      m.referencia ? `Referencia: ${m.referencia}` : null,
      `Registrado por: ${m.usuario_nombre || m.usuario_login || '—'}`
    ]
      .filter(Boolean)
      .join('\n');
  }

  function construirSheetCaja(m) {
    const titulo = CAJA_LABELS[m.tipo] || 'Movimiento de Caja';
    const qrSvg = generarQrSvg(
      `MOTO REPUESTOS OSORIO\n${titulo}\nN°: ${m.numero_movimiento}\nFecha: ${date(m.fecha)}\nConcepto: ${m.concepto}\nMonto: ${money(m.monto, m.moneda)} (${m.metodo_pago})${m.responsable ? `\nResp: ${m.responsable}` : ''}`
    );

    const origenTxt = m.origen_nombre || m.fk_ubicacion_origen || 'Externo / Cliente';
    const destinoTxt = m.destino_nombre || m.fk_ubicacion_destino || 'Externo / Gasto';

    return `
      <div class="inv-sheet">
        <div class="inv-body">
          <div class="inv-top">
            <div class="inv-logo-flag">
              <div class="inv-logo-icon">${KIRO_LOGO_SVG}</div>
              <strong>Moto Repuestos Osorio</strong>
              <small>Kiro - Inventario</small>
            </div>
            <div class="inv-doc-heading">
              <h1 style="font-size:22px">${esc(titulo)}</h1>
              <div class="inv-doc-sub">${esc(m.numero_movimiento)} · ${date(m.fecha)}</div>
            </div>
          </div>

          <div class="inv-info-grid">
            <div>
              <div class="inv-kicker">Detalle del movimiento</div>
              <div class="inv-client-name" style="font-size:16px">${esc(m.concepto)}</div>
              <div class="inv-client-sub">${esc(m.categoria_gasto || 'Tesorería / Caja')}</div>
              <div class="inv-kv">
                <span>Origen:</span><strong>${esc(origenTxt)}</strong>
                <span>Destino:</span><strong>${esc(destinoTxt)}</strong>
                <span>Responsable:</span><strong>${esc(m.responsable || '—')}</strong>
              </div>
            </div>
            <div class="inv-right-meta">
              <div class="inv-kv">
                <span>N° Mov.:</span><strong>${esc(m.numero_movimiento)}</strong>
                <span>Moneda:</span><strong>${esc(m.moneda)} (${esc(m.metodo_pago)})</strong>
                <span>Referencia:</span><strong>${esc(m.referencia || '—')}</strong>
                <span>Registró:</span><strong>${esc(m.usuario_nombre || m.usuario_login || '—')}</strong>
              </div>
            </div>
          </div>

          <div class="inv-summary-row" style="margin-top:24px">
            <div class="inv-due-qr">
              ${qrSvg ? `<div class="inv-qr-box">${qrSvg}<span>QR · ${esc(m.numero_movimiento)}</span></div>` : ''}
              <div class="inv-due-box">
                <div class="inv-due-label">Monto registrado</div>
                <div class="inv-due-amount">${money(m.monto, m.moneda)}</div>
                <div class="inv-due-note">${m.moneda !== 'USD' ? `Equivalente: ${money(m.monto_base, 'USD')} · Tasa ${Number(m.tasa_cambio).toFixed(2)}` : `Método: ${esc(m.metodo_pago)}`}</div>
              </div>
            </div>

            <div class="inv-totals-box">
              <div class="inv-totals-line"><span>Método</span><strong>${esc(m.metodo_pago)}</strong></div>
              <div class="inv-totals-line"><span>Estado</span><strong>${m.estado === 'activo' ? 'Activo' : 'Anulado'}</strong></div>
              <div class="inv-totals-bar"><span>TOTAL</span><span>${money(m.monto, m.moneda)}</span></div>
            </div>
          </div>

          <div class="inv-bottom-notes" style="grid-template-columns:1fr 1fr;margin-top:42px">
            <div class="inv-signature">
              <div class="inv-signature-line">Entregado / Registrado por</div>
              <small>${esc(m.usuario_nombre || m.usuario_login || 'Firma y sello')}</small>
            </div>
            <div class="inv-signature">
              <div class="inv-signature-line">Recibido conforme</div>
              <small>${esc(m.responsable || 'Nombre y firma')}</small>
            </div>
          </div>
        </div>

        <div class="inv-footer-wrap">
          <div class="inv-footer-contact">
            <div><strong>Empresa:</strong> Moto Repuestos Osorio</div>
            <div><strong>Sistema:</strong> Kiro - Inventario</div>
            <div><strong>Emitido:</strong> ${date(m.fecha)}</div>
          </div>
          <div class="inv-footer-strip"></div>
        </div>
      </div>
    `;
  }

  function imprimirMovimientoCaja(m) {
    imprimirHtml(`Comprobante Caja ${m.numero_movimiento}`, construirSheetCaja(m));
  }

  function compartirPdfMovimientoCaja(m) {
    const archivo = `${(m.numero_movimiento || 'caja').replace(/[^\w-]/g, '_')}.pdf`;
    return generarYCompartirPdf({
      nombreArchivo: archivo,
      sheetHtml: construirSheetCaja(m),
      titulo: `Comprobante Caja ${m.numero_movimiento}`,
      textoResumen: construirTextoCaja(m)
    });
  }

  function whatsappMovimientoCaja(m) {
    const archivo = `${(m.numero_movimiento || 'caja').replace(/[^\w-]/g, '_')}.pdf`;
    abrirModalWhatsApp({
      titulo: `Compartir ${m.numero_movimiento} por WhatsApp`,
      telefono: '',
      texto: construirTextoCaja(m),
      pdfConfig: {
        nombreArchivo: archivo,
        sheetHtml: construirSheetCaja(m),
        titulo: `Comprobante Caja ${m.numero_movimiento}`
      }
    });
  }

  function normalizarCierre(c) {
    const fecha = String(c.fecha || c.fecha_cierre || '').slice(0, 10);
    const numero = c.numero_cierre || `CIERRE-${fecha}`;
    const sede = c.ubicacion_nombre || 'Todas las sedes';
    const fact = c.facturacion || c.resumen_detalle?.facturacion || {
      facturas_total: Number(c.facturas_total || 0),
      facturas_contado: Number(c.facturas_contado || 0),
      facturas_credito: Number(c.facturas_credito || 0),
      facturas_anuladas: Number(c.facturas_anuladas || 0),
      total_facturado_base: Number(c.total_facturado_base || 0)
    };
    const ing = c.ingresos_por_moneda || {};
    const egr = c.egresos_por_moneda || {};
    const ret = c.retiros_por_moneda || c.resumen_detalle?.retiros_por_moneda || {};
    const esp = c.esperado_por_moneda || {};
    const cont = c.contado_por_moneda || null;
    const diff = c.diferencia_por_moneda || null;
    const creds = c.facturas_credito && Array.isArray(c.facturas_credito)
      ? c.facturas_credito
      : c.resumen_detalle?.facturas_credito || [];
    const detalle = c.ingresos_detalle || c.resumen_detalle?.ingresos_detalle || [];
    const usuario = c.usuario_login || S?.user?.usuario || 'Sistema';
    const estado = c.estado || null;
    const obs = c.observaciones || '';
    return { fecha, numero, sede, fact, ing, egr, ret, esp, cont, diff, creds, detalle, usuario, estado, obs };
  }

  function construirTextoCierreDia(raw) {
    const d = normalizarCierre(raw);
    const lineas = [
      `*MOTO REPUESTOS OSORIO · CIERRE DEL DIA*`,
      `Sede: ${d.sede}`,
      `Fecha: ${d.fecha}${raw.numero_cierre ? ' · Acta: ' + d.numero_cierre : ''}`,
      `Facturas emitidas: ${d.fact.facturas_total} (${d.fact.facturas_contado} contado / ${d.fact.facturas_credito} credito${d.fact.facturas_anuladas ? ' / ' + d.fact.facturas_anuladas + ' anulada(s)' : ''})`,
      `Total facturado: ${money(d.fact.total_facturado_base, 'USD')}`,
      ``,
      `*Ingresos cobrados hoy:*`,
      `- USD: ${money(d.ing.USD || 0, 'USD')}`,
      `- COP: ${money(d.ing.COP || 0, 'COP')}`,
      `- VES: ${money(d.ing.VES || 0, 'VES')}`
    ];
    if (Number(d.ing.USDT || 0) > 0) lineas.push(`- USDT: ${money(d.ing.USDT, 'USDT')}`);

    const gastosTxt = ['USD', 'COP', 'VES', 'USDT']
      .filter((m) => Number(d.egr[m] || 0) > 0)
      .map((m) => money(d.egr[m], m));
    if (gastosTxt.length) {
      lineas.push(`Gastos caja chica hoy: ${gastosTxt.join(' | ')}`);
    }

    if (d.creds.length) {
      lineas.push(``, `*Facturas a credito hoy (${d.creds.length}):*`);
      d.creds.forEach((cr) => {
        lineas.push(
          `- ${cr.numero_factura || cr.numero_venta} | ${cr.cliente_nombre || 'Cliente'} | Total ${money(cr.total_base, 'USD')} | Saldo ${money(cr.saldo_base, 'USD')}`
        );
      });
    } else {
      lineas.push(``, `Sin facturas a credito en esta fecha.`);
    }

    if (d.estado) {
      lineas.push(``, `Arqueo fisico: ${d.estado === 'cuadrada' ? 'Cuadrada' : 'Con diferencia'}`);
    }
    if (d.obs) lineas.push(`Notas: ${d.obs}`);
    return lineas.join('\n');
  }

  function construirSheetCierreDia(raw) {
    const d = normalizarCierre(raw);
    const qrPayload = [
      'MOTO REPUESTOS OSORIO',
      `CIERRE: ${d.numero}`,
      `FECHA: ${d.fecha}`,
      `SEDE: ${d.sede}`,
      `FACTURAS: ${d.fact.facturas_total} (CRED: ${d.fact.facturas_credito})`,
      `USD: ${Number(d.ing.USD || 0).toFixed(2)} | COP: ${Number(d.ing.COP || 0).toFixed(2)} | VES: ${Number(d.ing.VES || 0).toFixed(2)}`
    ].join('\n');
    const qrSvg = generarQrSvg(qrPayload);

    const filasMonedas = ['USD', 'COP', 'VES', 'USDT']
      .filter(
        (m) =>
          Number(d.ing[m] || 0) !== 0 ||
          Number(d.egr[m] || 0) !== 0 ||
          Number(d.esp[m] || 0) !== 0 ||
          (d.cont && Number(d.cont[m] || 0) !== 0)
      )
      .map((m) => {
        const contTxt = d.cont ? money(d.cont[m] || 0, m) : '—';
        const diffVal = d.diff ? Number(d.diff[m] || 0) : null;
        const diffTxt =
          diffVal === null
            ? '—'
            : Math.abs(diffVal) <= 0.01
              ? 'Cuadrada'
              : `${diffVal < 0 ? 'Faltante' : 'Sobrante'} ${money(Math.abs(diffVal), m)}`;
        return `
          <tr>
            <td><strong>${m}</strong></td>
            <td class="num">${money(d.ing[m] || 0, m)}</td>
            <td class="num">${money(d.egr[m] || 0, m)}</td>
            <td class="num">${money(d.esp[m] || 0, m)}</td>
            <td class="num">${contTxt}</td>
            <td class="num">${esc(diffTxt)}</td>
          </tr>`;
      })
      .join('');

    const filasCreds = d.creds
      .map(
        (cr, i) => `
        <tr>
          <td>${String(i + 1).padStart(2, '0')}</td>
          <td><strong>${esc(cr.numero_factura || cr.numero_venta)}</strong></td>
          <td>${esc(cr.cliente_nombre || 'Cliente general')}</td>
          <td class="num">${money(cr.total_base, 'USD')}</td>
          <td class="num">${money(cr.abonado_base || 0, 'USD')}</td>
          <td class="num"><strong>${money(cr.saldo_base, 'USD')}</strong></td>
        </tr>`
      )
      .join('');

    return `
      <div class="inv-sheet">
        <div class="inv-body">
          <div class="inv-top">
            <div class="inv-logo-flag">
              <div class="inv-logo-icon">${KIRO_LOGO_SVG}</div>
              <strong>Moto Repuestos Osorio</strong>
              <small>Kiro - Inventario</small>
            </div>
            <div class="inv-doc-heading">
              <h1 style="font-size:24px">CIERRE DEL DÍA</h1>
              <div class="inv-doc-sub">${esc(d.numero)} · ${esc(d.fecha)}</div>
            </div>
          </div>

          <div class="inv-info-grid">
            <div>
              <div class="inv-kicker">Sucursal / Alcance</div>
              <div class="inv-client-name" style="font-size:17px">${esc(d.sede)}</div>
              <div class="inv-kv">
                <span>Facturas emitidas:</span><strong>${num(d.fact.facturas_total)}</strong>
                <span>Contado / Crédito:</span><strong>${num(d.fact.facturas_contado)} / ${num(d.fact.facturas_credito)}</strong>
                <span>Anuladas:</span><strong>${num(d.fact.facturas_anuladas)}</strong>
              </div>
            </div>
            <div class="inv-right-meta">
              <div class="inv-kv">
                <span>Fecha cierre:</span><strong>${esc(d.fecha)}</strong>
                <span>Facturado total:</span><strong>${money(d.fact.total_facturado_base, 'USD')}</strong>
                <span>Responsable:</span><strong>${esc(d.usuario)}</strong>
                <span>Estado:</span><strong>${d.estado ? (d.estado === 'cuadrada' ? 'Cuadrada' : 'Con diferencia') : 'Consulta previa'}</strong>
              </div>
            </div>
          </div>

          <table class="inv-table">
            <thead>
              <tr>
                <th>Moneda</th>
                <th class="num">Ingresos hoy</th>
                <th class="num">Gastos hoy</th>
                <th class="num">Esperado efectivo</th>
                <th class="num">Contado</th>
                <th class="num">Diferencia</th>
              </tr>
            </thead>
            <tbody>
              ${filasMonedas || '<tr><td colspan="6" style="text-align:center;color:#64748B">Sin movimientos registrados en esta fecha.</td></tr>'}
            </tbody>
          </table>

          ${
            d.creds.length
              ? `
            <div style="margin-top:18px;font-size:12px;font-weight:700;color:#1E293B;text-transform:uppercase;letter-spacing:.04em">
              Facturas emitidas a crédito (${d.creds.length})
            </div>
            <table class="inv-table" style="margin-top:6px">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Factura</th>
                  <th>Cliente</th>
                  <th class="num">Total</th>
                  <th class="num">Abono</th>
                  <th class="num">Saldo CxC</th>
                </tr>
              </thead>
              <tbody>${filasCreds}</tbody>
            </table>`
              : ''
          }

          <div class="inv-summary-row" style="margin-top:20px">
            <div class="inv-due-qr">
              ${qrSvg ? `<div class="inv-qr-box">${qrSvg}<span>QR · ${esc(d.numero)}</span></div>` : ''}
              <div class="inv-due-box">
                <div class="inv-due-label">Facturado del día</div>
                <div class="inv-due-amount">${money(d.fact.total_facturado_base, 'USD')}</div>
                <div class="inv-due-note">${d.obs ? esc(d.obs) : `${num(d.fact.facturas_total)} factura(s) emitida(s)`}</div>
              </div>
            </div>
            <div class="inv-signature" style="align-self:end">
              <div class="inv-signature-line">Firma del responsable</div>
              <small>${esc(d.usuario)}</small>
            </div>
          </div>
        </div>

        <div class="inv-footer-wrap">
          <div class="inv-footer-contact">
            <div><strong>Empresa:</strong> Moto Repuestos Osorio</div>
            <div><strong>Sistema:</strong> Kiro - Inventario</div>
            <div><strong>Fecha:</strong> ${esc(d.fecha)}</div>
          </div>
          <div class="inv-footer-strip"></div>
        </div>
      </div>
    `;
  }

  function imprimirCierreDia(c) {
    const d = normalizarCierre(c);
    imprimirHtml(`Cierre del día ${d.fecha}`, construirSheetCierreDia(c));
  }

  function compartirPdfCierreDia(c) {
    const d = normalizarCierre(c);
    const archivo = `${d.numero.replace(/[^\w-]/g, '_')}.pdf`;
    return generarYCompartirPdf({
      nombreArchivo: archivo,
      sheetHtml: construirSheetCierreDia(c),
      titulo: `Cierre del día ${d.fecha}`,
      textoResumen: construirTextoCierreDia(c)
    });
  }

  function whatsappCierreDia(c) {
    const d = normalizarCierre(c);
    const archivo = `${d.numero.replace(/[^\w-]/g, '_')}.pdf`;
    abrirModalWhatsApp({
      titulo: `Enviar cierre ${d.fecha} por WhatsApp`,
      telefono: '',
      texto: construirTextoCierreDia(c),
      pdfConfig: {
        nombreArchivo: archivo,
        sheetHtml: construirSheetCierreDia(c),
        titulo: `Cierre del día ${d.fecha}`
      }
    });
  }

  return {
    detectarPaisYNumero,
    generarQrSvg,
    abrirModalWhatsApp,
    imprimirVenta,
    compartirPdfVenta,
    whatsappVenta,
    imprimirEstadoCuenta,
    compartirPdfEstadoCuenta,
    whatsappEstadoCuenta,
    imprimirTraslado,
    compartirPdfTraslado,
    whatsappTraslado,
    imprimirMovimientoCaja,
    compartirPdfMovimientoCaja,
    whatsappMovimientoCaja,
    imprimirCierreDia,
    compartirPdfCierreDia,
    whatsappCierreDia
  };
})();
