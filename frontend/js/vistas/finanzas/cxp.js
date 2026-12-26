/* Vista modular: Cuentas por Pagar (CxP) */
globalThis.VistaCxP = (function () {
  let debounceTimer = null;

  async function render(main) {
    const html = await loadView('/views/finanzas/cxp.html');
    main.innerHTML = html;

    const puedePagar = tienePermiso('cxp.cobrar');
    const [res, tasasRes] = await Promise.all([
      ErpApi.get('/cxp?estado=pendiente'),
      ErpApi.get('/cxp/ultima-tasa', { silent403: true }).catch(() => ({ data: {} }))
    ]);
    let filas = res.data || [];
    let tasaCopRef = Number(ErpMoneda.tasaSugerida('COP', tasasRes.data) || 0);
    const inpTasaCop = $('#cxp-tasa-cop', main);
    if (inpTasaCop) {
      inpTasaCop.value = tasaCopRef > 0 ? formatearNumeroInput(tasaCopRef) : '';
      vincularInputNumerico(inpTasaCop);
    }

    const subCop = (montoUsd) => {
      if (!(tasaCopRef > 0) || !(Number(montoUsd) > 0)) return '';
      return `<small>≈ ${money(ErpMoneda.desdeBase(montoUsd, 'COP', tasaCopRef), 'COP')}</small>`;
    };

    const subMonedaCompra = (c, montoUsd) => {
      if (!(Number(montoUsd) > 0)) return '';
      const monP = c.moneda_pactada || 'USD';
      const tasaP = Number(c.tasa_pactada || 0);
      if (monP !== 'USD' && tasaP > 0) {
        return `<small>${money(ErpMoneda.desdeBase(montoUsd, monP, tasaP), monP)} · Tasa ${formatearNumeroInput(tasaP)}</small>`;
      }
      return subCop(montoUsd);
    };

    const pintar = (lista, totalFiltrado = lista) => {
      const sumSaldo = totalFiltrado.reduce((a, c) => a + Number(c.saldo_base || 0), 0);
      const sumAbonado = totalFiltrado.reduce((a, c) => a + Number(c.abonado_base || 0), 0);
      const sumTotal = totalFiltrado.reduce((a, c) => a + Number(c.total_base || 0), 0);

      const equivSaldoTxt =
        tasaCopRef > 0 && sumSaldo > 0
          ? ` · ≈ ${money(ErpMoneda.desdeBase(sumSaldo, 'COP', tasaCopRef), 'COP')}`
          : '';
      const equivAbonadoTxt =
        tasaCopRef > 0 && sumAbonado > 0
          ? ` · ≈ ${money(ErpMoneda.desdeBase(sumAbonado, 'COP', tasaCopRef), 'COP')}`
          : '';

      $('#cxp-kpi-saldo', main).textContent = money(sumSaldo);
      $('#cxp-kpi-count', main).textContent = `${num(totalFiltrado.length)} compra(s) en vista${equivSaldoTxt}`;
      $('#cxp-kpi-abonado', main).textContent = money(sumAbonado);
      $('#cxp-kpi-total', main).textContent = `Sobre ${money(sumTotal)} en compras${equivAbonadoTxt}`;

      const vencidas = totalFiltrado.filter((c) => c.estado_cuenta === 'pendiente' && Number(c.antiguedad_dias || 0) >= 30);
      if (vencidas.length) {
        const montoVencido = vencidas.reduce((a, c) => a + Number(c.saldo_base || 0), 0);
        ErpAlert.renderLista($('#cxp-alerts', main), [
          {
            tipo: 'warning',
            titulo: `${num(vencidas.length)} compra(s) por pagar con más de 30 días`,
            mensaje: `Saldo pendiente vencido con proveedores: ${money(montoVencido)}.`
          }
        ]);
      } else {
        ErpAlert.renderLista($('#cxp-alerts', main), []);
      }

      const tb = $('#tbody-cxp', main);
      if (!tb) return;
      tb.innerHTML =
        lista
          .map(
            (c) => `
          <tr>
            <td data-label="Compra"><strong>${esc(c.numero_compra)}</strong></td>
            <td data-label="Proveedor">${esc(c.proveedor_nombre)}</td>
            <td data-label="Fecha">${date(c.fecha)}</td>
            <td data-label="Antig.">${num(c.antiguedad_dias)} d</td>
            <td data-label="Total">${money(c.total_base)}${subMonedaCompra(c, c.total_base)}</td>
            <td data-label="Abonado">${money(c.abonado_base)}</td>
            <td data-label="Saldo"><strong>${money(c.saldo_base)}</strong>${subMonedaCompra(c, c.saldo_base)}</td>
            <td data-label="Estado"><span class="${c.estado_cuenta === 'pagada' ? 'badge-ok' : c.estado_cuenta === 'pendiente' ? 'badge-warn' : 'badge-err'}">${esc(c.estado_cuenta)}</span></td>
            <td data-label="Acciones" class="row-actions">
              ${puedePagar && c.estado_cuenta === 'pendiente' ? `<button type="button" class="button small" data-pagar="${c.id_compra}" data-num="${esc(c.numero_compra)}" data-saldo="${c.saldo_base}" data-moneda-pactada="${esc(c.moneda_pactada || 'USD')}" data-tasa-pactada="${Number(c.tasa_pactada || 1)}">Registrar pago</button>` : ''}
              ${c.fk_proveedor ? `<button type="button" class="button secondary small" data-ec-prov="${c.fk_proveedor}">Estado cuenta</button>` : ''}
            </td>
          </tr>`
          )
          .join('') || '<tr><td colspan="9" class="empty">No hay cuentas por pagar en esta vista.</td></tr>';

      tb.querySelectorAll('[data-pagar]').forEach((b) => {
        b.onclick = () =>
          ModalPagoMulti.abrir({
            tipo: 'cxp',
            idObjetivo: b.dataset.pagar,
            titulo: `Pagar compra ${b.dataset.num}`,
            saldoBase: Number(b.dataset.saldo),
            monedaPactada: b.dataset.monedaPactada || 'USD',
            tasaPactada: Number(b.dataset.tasaPactada || 1)
          });
      });

      tb.querySelectorAll('[data-ec-prov]').forEach((b) => {
        b.onclick = () => abrirEstadoCuentaProveedor(b.dataset.ecProv, tasaCopRef);
      });
    };

    const pagCxp = ErpPaginacion.crearPaginadorLocal($('#cxp-pag', main), pintar, { limit: 10 });

    const cargarFiltrado = async () => {
      const qs = new URLSearchParams({ estado: $('#cxp-estado', main).value });
      const q = $('#cxp-q', main).value.trim();
      if (q) qs.set('busqueda', q);
      try {
        const r = await ErpApi.get('/cxp?' + qs.toString());
        filas = r.data || [];
        pagCxp.setLista(filas);
      } catch (err) {
        toast(err.message, true);
      }
    };

    pagCxp.setLista(filas);

    $('#cxp-q', main).addEventListener('input', () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(cargarFiltrado, 220);
    });
    $('#cxp-estado', main).addEventListener('change', cargarFiltrado);
    if (inpTasaCop) {
      inpTasaCop.addEventListener('input', () => {
        const val = parseNumero(inpTasaCop.value);
        tasaCopRef = Number.isFinite(val) && val > 0 ? val : 0;
        pagCxp.setLista(filas);
      });
    }

    $('#cxp-csv', main).onclick = () => {
      exportCSV(
        'cxp.csv',
        ['Compra', 'Proveedor', 'Fecha', 'Total', 'Abonado', 'Saldo', 'Estado'],
        filas.map((c) => [
          c.numero_compra,
          c.proveedor_nombre,
          c.fecha,
          c.total_base,
          c.abonado_base,
          c.saldo_base,
          c.estado_cuenta
        ])
      );
    };
  }

  async function abrirEstadoCuentaProveedor(idProveedor, tasaCopRef = 0) {
    try {
      const r = await ErpApi.get(`/cxp/proveedores/${idProveedor}`);
      const d = r.data;
      const subCop = (montoUsd) => {
        if (!(tasaCopRef > 0) || !(Number(montoUsd) > 0)) return '';
        return `<small style="display:block;color:var(--muted);font-weight:500">≈ ${money(ErpMoneda.desdeBase(montoUsd, 'COP', tasaCopRef), 'COP')}</small>`;
      };
      openModal(
        `
        <h2>Estado de cuenta · Proveedor</h2>
        <p><strong>${esc(d.proveedor.nombre_o_empresa)}</strong> · ${esc(ErpUI.formatTipoDoc(d.proveedor.tipo_documento))}: ${esc(d.proveedor.numero_documento || '')}</p>

        <div class="detail-meta" style="margin-top:0;margin-bottom:16px">
          <div><small>Total comprado</small><strong>${money(d.resumen.total_comprado)}</strong>${subCop(d.resumen.total_comprado)}</div>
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
                <div class="caption">${date(p.fecha_pago)} · Compra ${esc(p.numero_compra || '—')} · Tasa: ${Number(p.tasa_cambio).toFixed(2)}</div>
              </div>`
              )
              .join('') || '<div class="pos-empty">Sin pagos registrados aún.</div>'
          }
        </div>

        <div class="form-footer">
          <button type="button" class="button secondary" onclick="closeModal()">Cerrar</button>
        </div>
      `,
        { maxWidth: '620px' }
      );
    } catch (err) {
      toast(err.message, true);
    }
  }

  return { render, abrirEstadoCuentaProveedor };
})();
