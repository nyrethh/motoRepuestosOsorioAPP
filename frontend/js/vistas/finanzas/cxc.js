/* Vista modular: Cuentas por Cobrar (CxC) */
globalThis.VistaCxC = (function () {
  let debounceTimer = null;

  async function render(main) {
    const html = await loadView('/views/finanzas/cxc.html');
    main.innerHTML = html;

    const puedeCobrar = tienePermiso('cxc.cobrar');
    const [res, tasasRes] = await Promise.all([
      ErpApi.get('/cxc?estado=pendiente'),
      ErpApi.get('/cxc/ultima-tasa', { silent403: true }).catch(() => ({ data: {} }))
    ]);
    let filas = res.data || [];
    let tasaCopRef = Number(ErpMoneda.tasaSugerida('COP', tasasRes.data) || 0);
    const inpTasaCop = $('#cxc-tasa-cop', main);
    if (inpTasaCop) {
      inpTasaCop.value = tasaCopRef > 0 ? formatearNumeroInput(tasaCopRef) : '';
      vincularInputNumerico(inpTasaCop);
    }

    const subCop = (montoUsd) => {
      if (!(tasaCopRef > 0) || !(Number(montoUsd) > 0)) return '';
      return `<small>≈ ${money(ErpMoneda.desdeBase(montoUsd, 'COP', tasaCopRef), 'COP')}</small>`;
    };

    const subMonedaFactura = (f, montoUsd) => {
      if (!(Number(montoUsd) > 0)) return '';
      const monP = f.moneda_pactada || 'USD';
      const tasaP = Number(f.tasa_pactada || 0);
      if (monP !== 'USD' && tasaP > 0) {
        return `<small>${money(ErpMoneda.desdeBase(montoUsd, monP, tasaP), monP)} · Tasa ${formatearNumeroInput(tasaP)}</small>`;
      }
      return subCop(montoUsd);
    };

    const pintar = (lista, totalFiltrado = lista) => {
      const sumSaldo = totalFiltrado.reduce((a, f) => a + Number(f.saldo_base || 0), 0);
      const sumAbonado = totalFiltrado.reduce((a, f) => a + Number(f.abonado_base || 0), 0);
      const sumTotal = totalFiltrado.reduce((a, f) => a + Number(f.total_base || 0), 0);

      const equivSaldoTxt =
        tasaCopRef > 0 && sumSaldo > 0
          ? ` · ≈ ${money(ErpMoneda.desdeBase(sumSaldo, 'COP', tasaCopRef), 'COP')}`
          : '';
      const equivAbonadoTxt =
        tasaCopRef > 0 && sumAbonado > 0
          ? ` · ≈ ${money(ErpMoneda.desdeBase(sumAbonado, 'COP', tasaCopRef), 'COP')}`
          : '';

      $('#cxc-kpi-saldo', main).textContent = money(sumSaldo);
      $('#cxc-kpi-count', main).textContent = `${num(totalFiltrado.length)} factura(s) en vista${equivSaldoTxt}`;
      $('#cxc-kpi-abonado', main).textContent = money(sumAbonado);
      $('#cxc-kpi-total', main).textContent = `Sobre ${money(sumTotal)} facturados${equivAbonadoTxt}`;

      const vencidas = totalFiltrado.filter((f) => f.estado_fact === 'pendiente' && Number(f.antiguedad_dias || 0) >= 30);
      if (vencidas.length) {
        const montoVencido = vencidas.reduce((a, f) => a + Number(f.saldo_base || 0), 0);
        ErpAlert.renderLista($('#cxc-alerts', main), [
          {
            tipo: 'error',
            titulo: `${num(vencidas.length)} factura(s) con más de 30 días vencidas`,
            mensaje: `Saldo vencido acumulado: ${money(montoVencido)}. Puedes enviar el estado de cuenta por WhatsApp desde cada cliente.`
          }
        ]);
      } else {
        ErpAlert.renderLista($('#cxc-alerts', main), []);
      }

      const tb = $('#tbody-cxc', main);
      if (!tb) return;
      tb.innerHTML =
        lista
          .map(
            (f) => `
          <tr>
            <td data-label="Factura"><strong>${esc(f.numero_factura)}</strong><small>${esc(f.numero_venta)}</small></td>
            <td data-label="Cliente">${esc(f.cliente_nombre || 'General')}</td>
            <td data-label="Emisión">${date(f.fecha_emision)}</td>
            <td data-label="Antig.">${num(f.antiguedad_dias)} d</td>
            <td data-label="Total">${money(f.total_base)}${subMonedaFactura(f, f.total_base)}</td>
            <td data-label="Abonado">${money(f.abonado_base)}</td>
            <td data-label="Saldo"><strong>${money(f.saldo_base)}</strong>${subMonedaFactura(f, f.saldo_base)}</td>
            <td data-label="Estado"><span class="${f.estado_fact === 'pagada' ? 'badge-ok' : f.estado_fact === 'pendiente' ? 'badge-warn' : 'badge-err'}">${esc(f.estado_fact)}</span></td>
            <td data-label="Acciones" class="row-actions">
              ${puedeCobrar && f.estado_fact === 'pendiente' ? `<button type="button" class="button small" data-cobrar="${f.id_factura}" data-num="${esc(f.numero_factura)}" data-saldo="${f.saldo_base}" data-moneda-pactada="${esc(f.moneda_pactada || 'USD')}" data-tasa-pactada="${Number(f.tasa_pactada || 1)}">Cobrar</button>` : ''}
              ${f.fk_cliente ? `<button type="button" class="button secondary small" data-ec-cli="${f.fk_cliente}">Estado cuenta</button>` : ''}
            </td>
          </tr>`
          )
          .join('') || '<tr><td colspan="9" class="empty">No hay facturas en esta vista.</td></tr>';

      tb.querySelectorAll('[data-cobrar]').forEach((b) => {
        b.onclick = () =>
          ModalPagoMulti.abrir({
            tipo: 'cxc',
            idObjetivo: b.dataset.cobrar,
            titulo: `Cobrar factura ${b.dataset.num}`,
            saldoBase: Number(b.dataset.saldo),
            monedaPactada: b.dataset.monedaPactada || 'USD',
            tasaPactada: Number(b.dataset.tasaPactada || 1)
          });
      });

      tb.querySelectorAll('[data-ec-cli]').forEach((b) => {
        b.onclick = () => abrirEstadoCuentaCliente(b.dataset.ecCli, tasaCopRef);
      });
    };

    const pagCxc = ErpPaginacion.crearPaginadorLocal($('#cxc-pag', main), pintar, { limit: 10 });

    const cargarFiltrado = async () => {
      const qs = new URLSearchParams({ estado: $('#cxc-estado', main).value });
      const q = $('#cxc-q', main).value.trim();
      if (q) qs.set('busqueda', q);
      try {
        const r = await ErpApi.get('/cxc?' + qs.toString());
        filas = r.data || [];
        pagCxc.setLista(filas);
      } catch (err) {
        toast(err.message, true);
      }
    };

    pagCxc.setLista(filas);

    $('#cxc-q', main).addEventListener('input', () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(cargarFiltrado, 220);
    });
    $('#cxc-estado', main).addEventListener('change', cargarFiltrado);
    if (inpTasaCop) {
      inpTasaCop.addEventListener('input', () => {
        const val = parseNumero(inpTasaCop.value);
        tasaCopRef = Number.isFinite(val) && val > 0 ? val : 0;
        pagCxc.setLista(filas);
      });
    }

    $('#cxc-csv', main).onclick = () => {
      exportCSV(
        'cxc.csv',
        ['Factura', 'Venta', 'Cliente', 'Emisión', 'Total', 'Abonado', 'Saldo', 'Estado'],
        filas.map((f) => [
          f.numero_factura,
          f.numero_venta,
          f.cliente_nombre || 'General',
          f.fecha_emision,
          f.total_base,
          f.abonado_base,
          f.saldo_base,
          f.estado_fact
        ])
      );
    };
  }

  async function abrirEstadoCuentaCliente(idCliente, tasaCopRef = 0) {
    const r = await ErpApi.get(`/cxc/clientes/${idCliente}`);
    const d = r.data;
    const subCop = (montoUsd) => {
      if (!(tasaCopRef > 0) || !(Number(montoUsd) > 0)) return '';
      return `<small style="display:block;color:var(--muted);font-weight:500">≈ ${money(ErpMoneda.desdeBase(montoUsd, 'COP', tasaCopRef), 'COP')}</small>`;
    };
    openModal(
      `
      <h2>Estado de cuenta</h2>
      <p><strong>${esc(d.cliente.nombre + ' ' + d.cliente.apellidos)}</strong> · ${esc(d.cliente.numero_documento || '')}</p>

      <div class="detail-meta" style="margin-top:0;margin-bottom:16px">
        <div><small>Total facturado</small><strong>${money(d.resumen.total_facturado)}</strong>${subCop(d.resumen.total_facturado)}</div>
        <div><small>Total abonado</small><strong>${money(d.resumen.total_abonado)}</strong>${subCop(d.resumen.total_abonado)}</div>
        <div><small>Saldo pendiente</small><strong style="color:var(--green)">${money(d.resumen.saldo_total)}</strong>${subCop(d.resumen.saldo_total)}</div>
      </div>

      <h3 style="font-size:14px;margin:0 0 8px">Pagos realizados</h3>
      <div class="payment-list">
        ${
          (d.pagos || [])
            .map(
              (p) => `
            <div class="payment-item">
              <strong>${money(p.monto_recibido, p.moneda)}</strong> (${esc(p.metodo_pago)}) · Base: <strong>${money(p.monto_base)}</strong>
              <div class="caption">${date(p.fecha_pago)} · Factura ${esc(p.numero_factura || '—')} · Tasa: ${Number(p.tasa_cambio).toFixed(2)}</div>
            </div>`
            )
            .join('') || '<div class="pos-empty">Sin pagos registrados aún.</div>'
        }
      </div>

      <div class="form-footer" style="flex-wrap:wrap;gap:8px;justify-content:space-between">
        <div class="icon-action-group">
          <button type="button" class="icon-action-btn" id="btn-cxc-print" title="Imprimir estado de cuenta">${ErpIcon('printer', 17)}<span>Imprimir</span></button>
          <button type="button" class="icon-action-btn" id="btn-cxc-pdf" title="Compartir o descargar PDF">${ErpIcon('share', 17)}<span>PDF</span></button>
          <button type="button" class="icon-action-btn wa" id="btn-cxc-wa" title="Enviar por WhatsApp">${ErpIcon('whatsapp', 17)}<span>WhatsApp</span></button>
        </div>
        <button type="button" class="button secondary" onclick="closeModal()">Cerrar</button>
      </div>
    `,
      { maxWidth: '620px' }
    );

    $('#btn-cxc-print').onclick = () => ErpComprobantes.imprimirEstadoCuenta(d);
    $('#btn-cxc-pdf').onclick = () => ErpComprobantes.compartirPdfEstadoCuenta(d);
    $('#btn-cxc-wa').onclick = () => ErpComprobantes.whatsappEstadoCuenta(d);
  }

  return { render };
})();
