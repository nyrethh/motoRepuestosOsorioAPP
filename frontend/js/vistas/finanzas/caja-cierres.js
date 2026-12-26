/* Submódulo de Caja: Cierre del día, arqueo físico e historial de cierres */
globalThis.CajaCierres = (function () {
  function crearControlador(ctx) {
    const { main, state, puedeOperar } = ctx;

    const inpFechaCierre = $('#cierre-fecha', main);
    const btnCierrePrint = $('#btn-cierre-print', main);
    const btnCierrePdf = $('#btn-cierre-pdf', main);
    const btnCierreWa = $('#btn-cierre-wa', main);
    const btnArqOtras = $('#btn-arq-otras', main);
    const wrapArqOtras = $('#arq-otras-monedas', main);

    function actualizarPreviewDiferencias() {
      const d = state.cierreData;
      const box = $('#arq-diff-preview', main);
      const obsReqBadge = $('#arq-obs-req', main);
      const inpObs = $('#arq-obs', main);
      if (!d || !box) return;
      const esp = d.esperado_por_moneda || {};
      const mons = [
        ['USD', '#arq-usd'],
        ['COP', '#arq-cop'],
        ['VES', '#arq-ves'],
        ['USDT', '#arq-usdt']
      ];
      let hayDiferencia = false;
      const pills = mons
        .map(([m, sel]) => {
          const inp = $(sel, main);
          const esperado = Number(esp[m] || 0);
          const texto = (inp?.value || '').trim();
          if (texto === '') {
            if (esperado > 0) {
              return `<span class="badge" style="margin-right:6px">${m}: Pendiente de contar</span>`;
            }
            return '';
          }
          const contado = parseNumero(texto);
          const diff = Math.round((contado - esperado) * 100) / 100;
          if (Math.abs(diff) <= 0.01) {
            return `<span class="badge-ok" style="margin-right:6px">${m}: Cuadrada</span>`;
          }
          hayDiferencia = true;
          const cls = diff < 0 ? 'badge-err' : 'badge-warn';
          const lbl = diff < 0 ? 'Faltante' : 'Sobrante';
          return `<span class="${cls}" style="margin-right:6px">${m}: ${lbl} ${money(Math.abs(diff), m)}</span>`;
        })
        .filter(Boolean);

      if (obsReqBadge) obsReqBadge.hidden = !hayDiferencia;
      if (inpObs) inpObs.required = hayDiferencia;
      box.innerHTML = pills.length ? pills.join('') : '<span class="caption">Ingresa el efectivo contado para calcular diferencias.</span>';
    }

    function renderCierreDia() {
      const d = state.cierreData;
      if (!d) return;
      const f = d.facturacion || {};
      const ing = d.ingresos_por_moneda || {};
      const egr = d.egresos_por_moneda || {};
      const ret = d.retiros_por_moneda || {};
      const esp = d.esperado_por_moneda || {};

      $('#cierre-subtitulo', main).textContent =
        `${d.ubicacion_nombre || 'Todas las sedes'} · Fecha ${d.fecha} · Facturado total: ${money(f.total_facturado_base || 0, 'USD')}`;

      $('#cierre-kpi-facturas', main).textContent = num(f.facturas_total || 0);
      $('#cierre-kpi-facturas-sub', main).textContent =
        `${num(f.facturas_contado || 0)} contado · ${num(f.facturas_credito || 0)} crédito${f.facturas_anuladas ? ' · ' + num(f.facturas_anuladas) + ' anulada(s)' : ''}`;

      $('#cierre-kpi-usd', main).textContent = money(ing.USD || 0, 'USD');
      $('#cierre-kpi-usd-sub', main).textContent =
        `Gastos: ${money(egr.USD || 0, 'USD')} · Retiros: ${money(ret.USD || 0, 'USD')}`;

      $('#cierre-kpi-cop', main).textContent = money(ing.COP || 0, 'COP');
      $('#cierre-kpi-cop-sub', main).textContent =
        `Gastos: ${money(egr.COP || 0, 'COP')} · Retiros: ${money(ret.COP || 0, 'COP')}`;

      $('#cierre-kpi-ves', main).textContent = money(ing.VES || 0, 'VES');
      $('#cierre-kpi-ves-sub', main).textContent =
        `Gastos: ${money(egr.VES || 0, 'VES')} · Retiros: ${money(ret.VES || 0, 'VES')}`;

      const prevWrap = $('#cierre-previo-alert', main);
      const yaCerradaSede = Boolean(state.ubicacion && (d.cierres_previos || []).length);
      if ((d.cierres_previos || []).length) {
        const ult = d.cierres_previos[0];
        ErpAlert.renderLista(prevWrap, [
          {
            tipo: 'info',
            titulo: `Caja cerrada · Corte Z (${ult.numero_cierre})`,
            mensaje: `Registrado por ${ult.usuario_login} (${date(ult.creado_en)}). Los movimientos y ventas de esta fecha quedaron bloqueados contra anulaciones y no se permite otro cierre para este día.`
          }
        ]);
      } else {
        ErpAlert.renderLista(prevWrap, []);
      }

      const detWrap = $('#cierre-ingresos-detalle', main);
      const efectivoDia = d.efectivo_dia_detalle || (d.ingresos_detalle || []).filter((r) => r.metodo_pago === 'efectivo');
      const elecDia = d.electronicos_dia_detalle || (d.ingresos_detalle || []).filter((r) => r.metodo_pago !== 'efectivo');

      if (!efectivoDia.length && !elecDia.length) {
        detWrap.innerHTML = '<div class="caption">No se registraron cobros de ventas en esta fecha.</div>';
      } else {
        const htmlEfec = efectivoDia.length
          ? `<div style="font-size:12px;font-weight:650;color:#166534;margin-bottom:4px">Efectivo recibido hoy</div>
             <div class="caja-methods-list" style="margin-bottom:10px">${efectivoDia
               .map(
                 (r) => `
               <div class="caja-method-row">
                 <span>${esc(r.moneda)} · Efectivo (${num(r.cantidad)})</span>
                 <strong>${money(r.total_moneda, r.moneda)}</strong>
               </div>`
               )
               .join('')}</div>`
          : '';
        const htmlElec = elecDia.length
          ? `<div style="font-size:12px;font-weight:650;color:#1E3A8A;margin-bottom:4px">Bancos / Electrónicos hoy <small style="font-weight:400;color:#64748B">(no entran en gaveta)</small></div>
             <div class="caja-methods-list">${elecDia
               .map(
                 (r) => `
               <div class="caja-method-row">
                 <span>${esc(r.moneda)} · ${esc(String(r.metodo_pago || '').replace(/_/g, ' '))} (${num(r.cantidad)})</span>
                 <strong>${money(r.total_moneda, r.moneda)}</strong>
               </div>`
               )
               .join('')}</div>`
          : '';
        detWrap.innerHTML = htmlEfec + htmlElec;
      }

      const egrWrap = $('#cierre-egresos-resumen', main);
      const gastos = d.gastos_lista || [];
      const trasladosAll = d.traslados_lista || [];
      const trasladosSalientes = trasladosAll.filter(
        (t) => !state.ubicacion || t.fk_ubicacion_origen === state.ubicacion
      );
      const trasladosEntrantes = state.ubicacion
        ? trasladosAll.filter((t) => t.fk_ubicacion_destino === state.ubicacion)
        : [];

      let salidasHtml = '';
      if (gastos.length) {
        salidasHtml += `
          <h4 style="margin:8px 0 6px;font-size:12.5px;color:#C53030">Gastos de caja chica del día (${gastos.length})</h4>
          <div class="caja-methods-list" style="margin-bottom:10px">${gastos
            .map(
              (g) => `
            <div class="caja-method-row">
              <span>${esc(g.concepto)}${g.categoria_gasto ? ' · ' + esc(g.categoria_gasto) : ''} · ${esc(g.metodo_pago)}</span>
              <strong style="color:#C53030">− ${money(g.monto, g.moneda)}</strong>
            </div>`
            )
            .join('')}</div>`;
      }

      if (trasladosSalientes.length) {
        salidasHtml += `
          <h4 style="margin:8px 0 6px;font-size:12.5px;color:#C53030">Retiros / Traslados salientes (${trasladosSalientes.length})</h4>
          <div class="caja-methods-list" style="margin-bottom:10px">${trasladosSalientes
            .map(
              (t) => `
            <div class="caja-method-row">
              <span>${esc(t.origen_nombre || t.fk_ubicacion_origen)} → ${esc(t.destino_nombre || t.fk_ubicacion_destino)}${t.responsable ? ' · ' + esc(t.responsable) : ''}</span>
              <strong style="color:#C53030">− ${money(t.monto, t.moneda)}</strong>
            </div>`
            )
            .join('')}</div>`;
      }

      if (trasladosEntrantes.length) {
        salidasHtml += `
          <h4 style="margin:8px 0 6px;font-size:12.5px;color:#166534">Traslados recibidos hoy (${trasladosEntrantes.length})</h4>
          <div class="caja-methods-list" style="margin-bottom:10px">${trasladosEntrantes
            .map(
              (t) => `
            <div class="caja-method-row">
              <span>← ${esc(t.origen_nombre || t.fk_ubicacion_origen)}${t.responsable ? ' · ' + esc(t.responsable) : ''}</span>
              <strong style="color:#166534">+ ${money(t.monto, t.moneda)}</strong>
            </div>`
            )
            .join('')}</div>`;
      }

      if (!gastos.length && !trasladosSalientes.length) {
        salidasHtml += '<div class="caption" style="margin-top:8px">Sin gastos ni retiros salientes en esta fecha.</div>';
      }

      const monedasSalidas = ['USD', 'COP', 'VES', 'USDT'].filter(
        (m) => Number(egr[m] || 0) + Number(ret[m] || 0) > 0
      );
      const monedasEsp = ['USD', 'COP', 'VES', 'USDT'].filter((m) => Number(esp[m] || 0) > 0);
      if (monedasSalidas.length || monedasEsp.length) {
        salidasHtml += `<div style="margin-top:10px;padding-top:10px;border-top:1px solid #E5E9F0;display:grid;gap:6px">`;
        if (monedasSalidas.length) {
          salidasHtml += `<div class="caja-method-row"><span>Total salidas hoy</span><strong style="color:#C53030">${monedasSalidas
            .map((m) => '− ' + money(Number(egr[m] || 0) + Number(ret[m] || 0), m))
            .join(' · ')}</strong></div>`;
        }
        if (monedasEsp.length) {
          salidasHtml += `<div class="caja-method-row"><span>Efectivo esperado en gaveta</span><strong>${monedasEsp
            .map((m) => money(esp[m], m))
            .join(' · ')}</strong></div>`;
        }
        salidasHtml += '</div>';
      }

      egrWrap.innerHTML = salidasHtml;

      const sedeMsg = $('#cierre-arq-sede-msg', main);
      const formEl = $('#form-guardar-cierre', main);
      const sinSede = !state.ubicacion;
      if (sedeMsg && formEl) {
        if (sinSede) {
          ErpAlert.renderLista(sedeMsg, [
            {
              tipo: 'info',
              titulo: 'Selecciona una sucursal específica',
              mensaje: 'En "Todas las sedes" ves el resumen consolidado. Elige una sede arriba (ej. Sucursal 1 o Depósito Principal) para contar su efectivo y guardar el cierre.'
            }
          ]);
          formEl.hidden = true;
        } else if (yaCerradaSede) {
          const ult = d.cierres_previos[0];
          ErpAlert.renderLista(sedeMsg, [
            {
              tipo: 'info',
              titulo: `Turno cerrado (${ult.numero_cierre})`,
              mensaje: 'El Corte Z de esta sucursal y fecha ya fue guardado y es inmutable. Puedes consultar el comprobante en Historial de cierres.'
            }
          ]);
          formEl.hidden = true;
        } else {
          ErpAlert.renderLista(sedeMsg, []);
          formEl.hidden = false;
        }
      }

      $('#arq-esp-usd', main).textContent = `(Esp. efectivo: ${money(esp.USD || 0, 'USD')})`;
      $('#arq-esp-cop', main).textContent = `(Esp. efectivo: ${money(esp.COP || 0, 'COP')})`;
      $('#arq-esp-ves', main).textContent = `(Esp. efectivo: ${money(esp.VES || 0, 'VES')})`;
      $('#arq-esp-usdt', main).textContent = `(Esp. efectivo: ${money(esp.USDT || 0, 'USDT')})`;
      $('#arq-usd', main).value = '';
      $('#arq-cop', main).value = '';
      $('#arq-ves', main).value = '';
      $('#arq-usdt', main).value = '';

      const mostrarOtras = Number(esp.VES || 0) > 0 || Number(esp.USDT || 0) > 0;
      if (wrapArqOtras && btnArqOtras) {
        wrapArqOtras.hidden = !mostrarOtras;
        btnArqOtras.textContent = mostrarOtras ? '− Ocultar VES y USDT' : '+ Mostrar VES y USDT';
      }
      actualizarPreviewDiferencias();

      const creds = d.facturas_credito || [];
      $('#cierre-cred-sub', main).textContent =
        creds.length
          ? `${creds.length} factura(s) a crédito emitida(s) el ${d.fecha} por ${money(f.total_credito_base || 0, 'USD')}.`
          : `No se emitieron facturas a crédito el ${d.fecha}.`;

      const fmtCredMonto = (c, montoUsd, { strong = false, warn = false } = {}) => {
        const monP = c.moneda_pactada || 'USD';
        const tasaP = Number(c.tasa_pactada || 0);
        const usaPactada = monP !== 'USD' && tasaP > 0;
        const principalTxt = usaPactada
          ? money(ErpMoneda.desdeBase(montoUsd, monP, tasaP), monP)
          : money(montoUsd, c.moneda_base || 'USD');
        const principalHtml = warn
          ? `<span class="badge-warn">${principalTxt}</span>`
          : strong
            ? `<strong>${principalTxt}</strong>`
            : principalTxt;
        const subHtml = usaPactada ? `<small>Base: ${money(montoUsd, 'USD')}</small>` : '';
        return principalHtml + subHtml;
      };

      const tbCred = $('#tbody-cierre-creditos', main);
      tbCred.innerHTML =
        creds
          .map(
            (c) => `
          <tr>
            <td data-label="Factura / Venta">
              <strong>${esc(c.numero_factura || c.numero_venta)}</strong>
              <small>${esc(c.numero_venta)} · ${date(c.fecha)}</small>
            </td>
            <td data-label="Cliente">
              <strong>${esc(c.cliente_nombre || 'Cliente general')}</strong>
              ${c.cliente_documento ? `<small>${esc(c.cliente_documento)}</small>` : ''}
            </td>
            <td data-label="Sucursal">${esc(c.ubicacion_nombre)}</td>
            <td data-label="Total">${fmtCredMonto(c, c.total_base, { strong: true })}</td>
            <td data-label="Abono inicial">${fmtCredMonto(c, c.abonado_base)}</td>
            <td data-label="Saldo pendiente">${fmtCredMonto(c, c.saldo_base, { warn: true })}</td>
            <td data-label="Acciones" class="row-actions">
              <div class="icon-action-group">
                <button type="button" class="icon-action-btn" data-cred-ver="${c.id_venta}" title="Ver detalle de factura" aria-label="Ver detalle">${ErpIcon('eye', 16)}</button>
              </div>
            </td>
          </tr>`
          )
          .join('') || '<tr><td colspan="7" class="empty">No se emitieron facturas a crédito en esta fecha.</td></tr>';

      tbCred.querySelectorAll('[data-cred-ver]').forEach((b) => {
        b.onclick = () => {
          if (globalThis.VentasDetalle) {
            VentasDetalle.abrirModal(b.dataset.credVer);
          }
        };
      });
    }

    async function cargarCierreDia() {
      $('#cierre-kpi-facturas', main).innerHTML = '<span class="skel skel-kpi-sm"></span>';
      $('#cierre-kpi-facturas-sub', main).innerHTML = '<span class="skel skel-sub"></span>';
      $('#cierre-kpi-usd', main).innerHTML = '<span class="skel skel-kpi"></span>';
      $('#cierre-kpi-usd-sub', main).innerHTML = '<span class="skel skel-sub"></span>';
      $('#cierre-kpi-cop', main).innerHTML = '<span class="skel skel-kpi"></span>';
      $('#cierre-kpi-cop-sub', main).innerHTML = '<span class="skel skel-sub"></span>';
      $('#cierre-kpi-ves', main).innerHTML = '<span class="skel skel-kpi"></span>';
      $('#cierre-kpi-ves-sub', main).innerHTML = '<span class="skel skel-sub"></span>';

      const qs = new URLSearchParams({ fecha: state.cierreFecha });
      if (state.ubicacion) qs.set('ubicacion', state.ubicacion);
      try {
        const res = await ErpApi.get('/caja/cierre-dia?' + qs.toString());
        state.cierreData = res.data;
        renderCierreDia();
      } catch (err) {
        toast(err.message, true);
      }
    }

    function abrirDetalleCierreGuardado(c) {
      const esp = c.esperado_por_moneda || {};
      const cont = c.contado_por_moneda || {};
      const diff = c.diferencia_por_moneda || {};
      const creds = c.resumen_detalle?.facturas_credito || [];
      const ing = c.ingresos_por_moneda || {};

      const filasArqueo = ['USD', 'COP', 'VES', 'USDT']
        .filter((m) => Number(esp[m] || 0) !== 0 || Number(cont[m] || 0) !== 0 || Number(ing[m] || 0) !== 0)
        .map((m) => {
          const df = Number(diff[m] || 0);
          const badge =
            Math.abs(df) <= 0.01
              ? '<span class="badge-ok">Cuadrada</span>'
              : `<span class="${df < 0 ? 'badge-err' : 'badge-warn'}">${df < 0 ? 'Faltante' : 'Sobrante'} ${money(Math.abs(df), m)}</span>`;
          return `
            <tr>
              <td><strong>${m}</strong></td>
              <td>${money(ing[m] || 0, m)}</td>
              <td>${money(esp[m] || 0, m)}</td>
              <td>${money(cont[m] || 0, m)}</td>
              <td>${badge}</td>
            </tr>`;
        })
        .join('');

      openModal(
        `
        <h2>Cierre ${esc(c.numero_cierre)}</h2>
        <p>${esc(c.ubicacion_nombre)} · Fecha ${esc(String(c.fecha_cierre).slice(0, 10))} · Cerrado por ${esc(c.usuario_login)}</p>

        <div class="detail-meta" style="margin-top:0;margin-bottom:14px">
          <div><small>Facturas emitidas</small><strong>${num(c.facturas_total)} (${num(c.facturas_contado)} cont. / ${num(c.facturas_credito)} créd.)</strong></div>
          <div><small>Facturado total</small><strong>${money(c.total_facturado_base, 'USD')}</strong></div>
          <div><small>Estado arqueo</small><strong>${c.estado === 'cuadrada' ? 'Cuadrada' : 'Con diferencia'}</strong></div>
        </div>

        <div class="table-wrap" style="margin-bottom:14px">
          <table>
            <thead><tr><th>Moneda</th><th>Ingresos día</th><th>Esperado caja</th><th>Contado</th><th>Resultado</th></tr></thead>
            <tbody>${filasArqueo || '<tr><td colspan="5" class="empty">Sin montos registrados.</td></tr>'}</tbody>
          </table>
        </div>

        ${
          creds.length
            ? `<h3 style="font-size:13.5px;margin:0 0 6px">Facturas a crédito del día (${creds.length})</h3>
               <div class="table-wrap" style="margin-bottom:12px">
                 <table>
                   <thead><tr><th>Factura</th><th>Cliente</th><th>Total</th><th>Saldo</th></tr></thead>
                   <tbody>${creds
                     .map(
                       (cr) =>
                         `<tr><td><strong>${esc(cr.numero_factura || cr.numero_venta)}</strong></td><td>${esc(cr.cliente_nombre)}</td><td>${money(cr.total_base, 'USD')}</td><td>${money(cr.saldo_base, 'USD')}</td></tr>`
                     )
                     .join('')}</tbody>
                 </table>
               </div>`
            : ''
        }

        ${c.observaciones ? `<p class="caption" style="margin-bottom:12px"><strong>Observaciones:</strong> ${esc(c.observaciones)}</p>` : ''}

        <div class="form-footer" style="justify-content:space-between;flex-wrap:wrap;gap:8px">
          <div class="icon-action-group">
            <button type="button" class="icon-action-btn" id="btn-hc-print" title="Imprimir">${ErpIcon('printer', 16)}<span>Imprimir</span></button>
            <button type="button" class="icon-action-btn" id="btn-hc-pdf" title="PDF">${ErpIcon('share', 16)}<span>PDF</span></button>
            <button type="button" class="icon-action-btn wa" id="btn-hc-wa" title="WhatsApp">${ErpIcon('whatsapp', 16)}<span>WhatsApp</span></button>
          </div>
          <button type="button" class="button secondary" onclick="closeModal()">Cerrar</button>
        </div>
        `,
        { maxWidth: '680px' }
      );

      $('#btn-hc-print').onclick = () => ErpComprobantes.imprimirCierreDia(c);
      $('#btn-hc-pdf').onclick = () => ErpComprobantes.compartirPdfCierreDia(c);
      $('#btn-hc-wa').onclick = () => ErpComprobantes.whatsappCierreDia(c);
    }

    async function cargarHistorialCierres() {
      const qs = new URLSearchParams({
        page: String(state.cierresPag.page),
        limit: String(state.cierresPag.limit)
      });
      if (state.ubicacion) qs.set('ubicacion', state.ubicacion);
      try {
        const res = await ErpApi.get('/caja/cierres?' + qs.toString());
        state.cierresHist = res.data || [];
        const tb = $('#tbody-cierres-hist', main);
        tb.innerHTML =
          state.cierresHist
            .map((c, idx) => {
              const ing = c.ingresos_por_moneda || {};
              return `
                <tr>
                  <td data-label="N° / Fecha">
                    <strong>${esc(c.numero_cierre)}</strong>
                    <small>${esc(String(c.fecha_cierre).slice(0, 10))}</small>
                  </td>
                  <td data-label="Sucursal">${esc(c.ubicacion_nombre)}</td>
                  <td data-label="Facturas">
                    <strong>${num(c.facturas_total)}</strong>
                    <small>${num(c.facturas_contado)} cont. · ${num(c.facturas_credito)} créd.</small>
                  </td>
                  <td data-label="Ingresos">
                    <small>USD: <strong>${money(ing.USD || 0, 'USD')}</strong></small>
                    <small>COP: <strong>${money(ing.COP || 0, 'COP')}</strong></small>
                    ${Number(ing.VES || 0) ? `<small>VES: <strong>${money(ing.VES, 'VES')}</strong></small>` : ''}
                  </td>
                  <td data-label="Arqueo">
                    <span class="${c.estado === 'cuadrada' ? 'badge-ok' : 'badge-warn'}">${c.estado === 'cuadrada' ? 'Cuadrada' : 'Con diferencia'}</span>
                  </td>
                  <td data-label="Cerrado por">
                    ${esc(c.usuario_login)}
                    <small>${date(c.creado_en)}</small>
                  </td>
                  <td data-label="Acciones" class="row-actions">
                    <div class="icon-action-group">
                      <button type="button" class="icon-action-btn" data-hc-ver="${idx}" title="Ver detalle" aria-label="Ver detalle">${ErpIcon('eye', 16)}</button>
                      <button type="button" class="icon-action-btn" data-hc-print="${idx}" title="Imprimir" aria-label="Imprimir">${ErpIcon('printer', 16)}</button>
                      <button type="button" class="icon-action-btn" data-hc-pdf="${idx}" title="PDF" aria-label="PDF">${ErpIcon('share', 16)}</button>
                      <button type="button" class="icon-action-btn wa" data-hc-wa="${idx}" title="WhatsApp" aria-label="WhatsApp">${ErpIcon('whatsapp', 16)}</button>
                    </div>
                  </td>
                </tr>`;
            })
            .join('') || '<tr><td colspan="7" class="empty">Todavía no hay cierres diarios guardados.</td></tr>';

        tb.querySelectorAll('[data-hc-ver]').forEach((b) => {
          b.onclick = () => abrirDetalleCierreGuardado(state.cierresHist[Number(b.dataset.hcVer)]);
        });
        tb.querySelectorAll('[data-hc-print]').forEach((b) => {
          b.onclick = () => ErpComprobantes.imprimirCierreDia(state.cierresHist[Number(b.dataset.hcPrint)]);
        });
        tb.querySelectorAll('[data-hc-pdf]').forEach((b) => {
          b.onclick = () => ErpComprobantes.compartirPdfCierreDia(state.cierresHist[Number(b.dataset.hcPdf)]);
        });
        tb.querySelectorAll('[data-hc-wa]').forEach((b) => {
          b.onclick = () => ErpComprobantes.whatsappCierreDia(state.cierresHist[Number(b.dataset.hcWa)]);
        });

        ErpPaginacion.render($('#cierres-pag', main), res.paginacion, ({ page, limit }) => {
          state.cierresPag.page = page;
          state.cierresPag.limit = limit;
          cargarHistorialCierres();
        });
      } catch (err) {
        toast(err.message, true);
      }
    }

    function bindEventos() {
      if (btnCierrePrint) btnCierrePrint.innerHTML = ErpIcon('printer', 16);
      if (btnCierrePdf) btnCierrePdf.innerHTML = ErpIcon('share', 16);
      if (btnCierreWa) btnCierreWa.innerHTML = ErpIcon('whatsapp', 16);
      if (inpFechaCierre) inpFechaCierre.value = state.cierreFecha;

      const arqBox = $('#cierre-arqueo-box', main);
      if (arqBox && !puedeOperar) arqBox.hidden = true;

      if (btnArqOtras && wrapArqOtras) {
        btnArqOtras.onclick = () => {
          const vaAbrir = wrapArqOtras.hidden;
          wrapArqOtras.hidden = !vaAbrir;
          btnArqOtras.textContent = vaAbrir ? '− Ocultar VES y USDT' : '+ Mostrar VES y USDT';
        };
      }

      ['#arq-usd', '#arq-cop', '#arq-ves', '#arq-usdt'].forEach((sel) => {
        const el = $(sel, main);
        vincularInputNumerico(el);
        if (el) el.addEventListener('input', actualizarPreviewDiferencias);
      });

      if (inpFechaCierre) {
        inpFechaCierre.onchange = () => {
          state.cierreFecha = inpFechaCierre.value || state.cierreFecha;
          cargarCierreDia();
        };
      }

      const formCierre = $('#form-guardar-cierre', main);
      if (formCierre) {
        formCierre.onsubmit = async (e) => {
          e.preventDefault();
          const errBox = $('#arq-err', main);
          errBox.style.display = 'none';
          const esp = state.cierreData?.esperado_por_moneda || {};
          const obs = ($('#arq-obs', main).value || '').trim();

          const campos = [
            ['USD', '#arq-usd'],
            ['COP', '#arq-cop'],
            ['VES', '#arq-ves'],
            ['USDT', '#arq-usdt']
          ];
          const contadoPayload = {};
          let hayDif = false;

          for (const [m, sel] of campos) {
            const txt = ($(sel, main)?.value || '').trim();
            const esperadoVal = Number(esp[m] || 0);
            if (txt === '') {
              if (esperadoVal > 0) {
                errBox.textContent = `Ingresa el efectivo contado en ${m} (escribe 0 si la gaveta quedó vacía).`;
                errBox.style.display = 'block';
                $(sel, main)?.focus();
                return;
              }
              contadoPayload[m] = 0;
            } else {
              contadoPayload[m] = parseNumero(txt);
            }
            if (Math.abs(contadoPayload[m] - esperadoVal) > 0.01) {
              hayDif = true;
            }
          }

          if (hayDif && obs.length < 5) {
            errBox.textContent = 'Hay una diferencia (faltante o sobrante). Explica el motivo en Observaciones (mínimo 5 caracteres).';
            errBox.style.display = 'block';
            $('#arq-obs', main)?.focus();
            return;
          }

          const btn = $('#btn-guardar-cierre', main);
          btn.disabled = true;
          try {
            const res = await ErpApi.post('/caja/cierres', {
              fecha: state.cierreFecha,
              ubicacion: state.ubicacion || null,
              contado_por_moneda: contadoPayload,
              observaciones: obs || null
            });
            $('#arq-obs', main).value = '';
            toast(`Cierre ${res.data?.numero_cierre || ''} guardado correctamente.`);
            await cargarCierreDia();
          } catch (err) {
            errBox.textContent = err.message;
            errBox.style.display = 'block';
          } finally {
            btn.disabled = false;
          }
        };
      }

      if (btnCierrePrint) {
        btnCierrePrint.onclick = () => {
          if (state.cierreData) ErpComprobantes.imprimirCierreDia(state.cierreData);
        };
      }
      if (btnCierrePdf) {
        btnCierrePdf.onclick = () => {
          if (state.cierreData) ErpComprobantes.compartirPdfCierreDia(state.cierreData);
        };
      }
      if (btnCierreWa) {
        btnCierreWa.onclick = () => {
          if (state.cierreData) ErpComprobantes.whatsappCierreDia(state.cierreData);
        };
      }
    }

    return {
      cargarCierreDia,
      cargarHistorialCierres,
      bindEventos
    };
  }

  return { crearControlador };
})();
