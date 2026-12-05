/* Vista modular: Cuentas por Pagar (CxP) */
globalThis.VistaCxP = (function () {
  let debounceTimer = null;

  async function render(main) {
    const html = await loadView('/views/finanzas/cxp.html');
    main.innerHTML = html;

    const puedePagar = tienePermiso('cxp.cobrar');
    const res = await ErpApi.get('/cxp?estado=pendiente');
    let filas = res.data || [];

    const pintar = (lista, totalFiltrado = lista) => {
      const sumSaldo = totalFiltrado.reduce((a, c) => a + Number(c.saldo_base || 0), 0);
      const sumAbonado = totalFiltrado.reduce((a, c) => a + Number(c.abonado_base || 0), 0);
      const sumTotal = totalFiltrado.reduce((a, c) => a + Number(c.total_base || 0), 0);

      $('#cxp-kpi-saldo', main).textContent = money(sumSaldo);
      $('#cxp-kpi-count', main).textContent = `${num(totalFiltrado.length)} compra(s) en vista`;
      $('#cxp-kpi-abonado', main).textContent = money(sumAbonado);
      $('#cxp-kpi-total', main).textContent = `Sobre ${money(sumTotal)} en compras`;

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
            <td data-label="Total">${money(c.total_base)}</td>
            <td data-label="Abonado">${money(c.abonado_base)}</td>
            <td data-label="Saldo"><strong>${money(c.saldo_base)}</strong></td>
            <td data-label="Estado"><span class="${c.estado_cuenta === 'pagada' ? 'badge-ok' : c.estado_cuenta === 'pendiente' ? 'badge-warn' : 'badge-err'}">${esc(c.estado_cuenta)}</span></td>
            <td data-label="Acciones" class="row-actions">
              ${puedePagar && c.estado_cuenta === 'pendiente' ? `<button type="button" class="button small" data-pagar="${c.id_compra}" data-num="${esc(c.numero_compra)}" data-saldo="${c.saldo_base}">Registrar pago</button>` : ''}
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
            saldoBase: Number(b.dataset.saldo)
          });
      });

      tb.querySelectorAll('[data-ec-prov]').forEach((b) => {
        b.onclick = () => abrirEstadoCuentaProveedor(b.dataset.ecProv);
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

  async function abrirEstadoCuentaProveedor(idProveedor) {
    try {
      const r = await ErpApi.get(`/cxp/proveedores/${idProveedor}`);
      const d = r.data;
      openModal(
        `
        <h2>Estado de cuenta · Proveedor</h2>
        <p><strong>${esc(d.proveedor.nombre_o_empresa)}</strong> · ${esc(ErpUI.formatTipoDoc(d.proveedor.tipo_documento))}: ${esc(d.proveedor.numero_documento || '')}</p>

        <div class="detail-meta" style="margin-top:0;margin-bottom:16px">
          <div><small>Total comprado</small><strong>${money(d.resumen.total_comprado)}</strong></div>
          <div><small>Total abonado</small><strong>${money(d.resumen.total_abonado)}</strong></div>
          <div><small>Saldo pendiente</small><strong style="color:var(--green)">${money(d.resumen.saldo_total)}</strong></div>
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
