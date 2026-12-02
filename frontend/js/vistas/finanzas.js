/* Vistas Financieras: Cuentas por Cobrar (CxC) y Cuentas por Pagar (CxP) multimoneda */
globalThis.VistasFinanzas = (function () {
  const METODOS = [
    ['efectivo', 'Efectivo'],
    ['zelle', 'Zelle'],
    ['pago_movil', 'Pago móvil'],
    ['transferencia_ves', 'Transferencia VES'],
    ['bancolombia', 'Bancolombia'],
    ['nequi', 'Nequi'],
    ['binance_usdt', 'Binance / USDT'],
    ['tarjeta', 'Tarjeta']
  ];
  const MONEDAS = ['USD', 'VES', 'COP', 'USDT'];

  async function abrirModalPago({ tipo, idObjetivo, titulo, saldoBase }) {
    const tasasRes = await ErpApi.get(tipo === 'cxc' ? '/cxc/ultima-tasa' : '/cxp/ultima-tasa');
    const tasas = tasasRes.data || { USD: 1 };

    openModal(`
      <h2>${esc(titulo)}</h2>
      <p class="caption">Saldo pendiente actual: <strong>${money(saldoBase)}</strong></p>
      <form id="form-pago-multi" style="display:grid;gap:12px">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          <label>Moneda
            <select name="moneda" id="pm-moneda">
              ${MONEDAS.map(m => `<option value="${m}">${m}</option>`).join('')}
            </select>
          </label>
          <label>Método de pago
            <select name="metodo_pago" id="pm-metodo">
              ${METODOS.map(([v, lbl]) => `<option value="${v}">${lbl}</option>`).join('')}
            </select>
          </label>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          <label>Monto recibido
            <input type="number" step="0.01" min="0.01" name="monto_recibido" id="pm-monto" value="${Number(saldoBase).toFixed(2)}" required>
          </label>
          <label>Tasa de cambio (por 1 USD)
            <input type="number" step="0.0001" min="0.0001" name="tasa_cambio" id="pm-tasa" value="1.0000" required>
          </label>
        </div>
        <div class="caption" id="pm-equiv">Equivalente en moneda base: <strong>${money(saldoBase)}</strong></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          <label>Referencia (obligatoria en electrónicos)
            <input type="text" name="referencia" id="pm-ref" maxlength="100">
          </label>
          <label>Titular origen
            <input type="text" name="titular_origen" maxlength="100">
          </label>
        </div>
        <label>Notas
          <input type="text" name="notas" maxlength="255">
        </label>
        <div class="error" id="pm-error" style="display:none"></div>
        <button type="submit" class="button">Registrar pago</button>
      </form>
    `);

    const actualizarEquiv = () => {
      const m = $('#pm-moneda').value;
      const tasa = m === 'USD' ? 1 : Number($('#pm-tasa').value || 0);
      const rec = Number($('#pm-monto').value || 0);
      const base = tasa > 0 ? Math.round((rec / tasa) * 100) / 100 : 0;
      $('#pm-equiv').innerHTML = `Equivalente en moneda base: <strong>${money(base)}</strong> ${base > saldoBase ? '<span class="badge-err">Supera el saldo</span>' : ''}`;
    };

    $('#pm-moneda').onchange = () => {
      const m = $('#pm-moneda').value;
      const tasaSugerida = m === 'USD' ? 1 : Number(tasas[m] || 1);
      $('#pm-tasa').value = tasaSugerida.toFixed(4);
      $('#pm-tasa').readOnly = m === 'USD';
      actualizarEquiv();
    };
    $('#pm-monto').oninput = actualizarEquiv;
    $('#pm-tasa').oninput = actualizarEquiv;
    $('#pm-tasa').readOnly = true;

    $('#form-pago-multi').onsubmit = async (e) => {
      e.preventDefault();
      const errBox = $('#pm-error');
      errBox.style.display = 'none';
      const fd = new FormData(e.target);
      const body = {
        moneda: fd.get('moneda'),
        metodo_pago: fd.get('metodo_pago'),
        monto_recibido: Number(fd.get('monto_recibido')),
        tasa_cambio: Number(fd.get('tasa_cambio')),
        referencia: String(fd.get('referencia') || '').trim() || null,
        titular_origen: String(fd.get('titular_origen') || '').trim() || null,
        notas: String(fd.get('notas') || '').trim() || null
      };

      const btn = e.target.querySelector('button[type="submit"]');
      btn.disabled = true;
      try {
        const url = tipo === 'cxc' ? `/cxc/${idObjetivo}/pagos` : `/cxp/${idObjetivo}/pagos`;
        await ErpApi.post(url, body);
        closeModal();
        toast('Pago registrado correctamente.');
        await renderCurrentPage();
      } catch (err) {
        errBox.textContent = err.message;
        errBox.style.display = 'block';
      } finally { btn.disabled = false; }
    };
  }

  async function renderCxC(main) {
    const res = await ErpApi.get('/cxc?estado=pendiente');
    let filas = res.data || [];
    const puedeCobrar = tienePermiso('cxc.cobrar');

    main.innerHTML = `
      <section class="panel">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px">
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <select id="cxc-estado" style="width:160px">
              <option value="pendiente">Pendientes</option>
              <option value="pagada">Pagadas</option>
              <option value="anulada">Anuladas</option>
              <option value="todas">Todas</option>
            </select>
            <input type="search" id="cxc-q" placeholder="Buscar factura o cliente…" style="width:220px">
            <button type="button" class="secondary" id="cxc-filtrar">Filtrar</button>
          </div>
          <button type="button" class="secondary" id="cxc-csv">Exportar CSV</button>
        </div>
        <table data-mobile-ready>
          <thead><tr><th>Factura</th><th>Cliente</th><th>Emisión</th><th>Antig.</th><th>Total</th><th>Abonado</th><th>Saldo</th><th>Estado</th><th>Acciones</th></tr></thead>
          <tbody id="tbody-cxc"></tbody>
        </table>
      </section>
    `;

    const pintar = (lista) => {
      filas = lista;
      const tb = $('#tbody-cxc');
      tb.innerHTML = lista.map(f => `
        <tr>
          <td data-label="Factura"><strong>${esc(f.numero_factura)}</strong><br><small>${esc(f.numero_venta)}</small></td>
          <td data-label="Cliente">${esc(f.cliente_nombre || 'General')}</td>
          <td data-label="Emisión">${date(f.fecha_emision)}</td>
          <td data-label="Antig.">${num(f.antiguedad_dias)} d</td>
          <td data-label="Total">${money(f.total_base)}</td>
          <td data-label="Abonado">${money(f.abonado_base)}</td>
          <td data-label="Saldo"><strong>${money(f.saldo_base)}</strong></td>
          <td data-label="Estado"><span class="${f.estado_fact === 'pagada' ? 'badge-ok' : f.estado_fact === 'pendiente' ? 'badge-warn' : 'badge-err'}">${esc(f.estado_fact)}</span></td>
          <td data-label="Acciones" style="display:flex;gap:6px;flex-wrap:wrap">
            ${puedeCobrar && f.estado_fact === 'pendiente' ? `<button type="button" class="button" style="padding:6px 10px" data-cobrar="${f.id_factura}" data-num="${esc(f.numero_factura)}" data-saldo="${f.saldo_base}">Cobrar</button>` : ''}
            ${f.fk_cliente ? `<button type="button" class="secondary" data-ec-cli="${f.fk_cliente}">Estado cuenta</button>` : ''}
          </td>
        </tr>`).join('') || '<tr><td colspan="9" class="empty">No hay facturas en esta vista.</td></tr>';

      tb.querySelectorAll('[data-cobrar]').forEach(b => {
        b.onclick = () => abrirModalPago({
          tipo: 'cxc',
          idObjetivo: b.dataset.cobrar,
          titulo: `Cobrar factura ${b.dataset.num}`,
          saldoBase: Number(b.dataset.saldo)
        });
      });

      tb.querySelectorAll('[data-ec-cli]').forEach(b => {
        b.onclick = async () => {
          const r = await ErpApi.get(`/cxc/clientes/${b.dataset.ecCli}`);
          const d = r.data;
          openModal(`
            <h2>Estado de cuenta · ${esc(d.cliente.nombre + ' ' + d.cliente.apellidos)}</h2>
            <p><strong>Facturado:</strong> ${money(d.resumen.total_facturado)} · <strong>Abonado:</strong> ${money(d.resumen.total_abonado)} · <strong>Saldo:</strong> ${money(d.resumen.saldo_total)}</p>
            <h4>Pagos realizados</h4>
            <table>
              <thead><tr><th>Fecha</th><th>Factura</th><th>Moneda</th><th>Método</th><th>Recibido</th><th>Tasa</th><th>Base</th></tr></thead>
              <tbody>
                ${(d.pagos || []).map(p => `<tr><td>${date(p.fecha_pago)}</td><td>${esc(p.numero_factura || '—')}</td><td>${esc(p.moneda)}</td><td>${esc(p.metodo_pago)}</td><td>${money(p.monto_recibido, p.moneda)}</td><td>${Number(p.tasa_cambio).toFixed(4)}</td><td>${money(p.monto_base)}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">Sin pagos.</td></tr>'}
              </tbody>
            </table>
          `);
        };
      });
    };

    pintar(filas);

    $('#cxc-filtrar').onclick = async () => {
      const qs = new URLSearchParams({ estado: $('#cxc-estado').value });
      if ($('#cxc-q').value.trim()) qs.set('busqueda', $('#cxc-q').value.trim());
      const r = await ErpApi.get('/cxc?' + qs.toString());
      pintar(r.data || []);
    };
    $('#cxc-csv').onclick = () => exportCSV('cxc.csv', ['Factura', 'Cliente', 'Emisión', 'Total', 'Abonado', 'Saldo', 'Estado'], filas.map(f => [f.numero_factura, f.cliente_nombre || 'General', f.fecha_emision, f.total_base, f.abonado_base, f.saldo_base, f.estado_fact]));
  }

  async function renderCxP(main) {
    const res = await ErpApi.get('/cxp?estado=pendiente');
    let filas = res.data || [];
    const puedePagar = tienePermiso('cxp.cobrar');

    main.innerHTML = `
      <section class="panel">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px">
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <select id="cxp-estado" style="width:160px">
              <option value="pendiente">Pendientes</option>
              <option value="pagada">Pagadas</option>
              <option value="anulada">Anuladas</option>
              <option value="todas">Todas</option>
            </select>
            <input type="search" id="cxp-q" placeholder="Buscar compra o proveedor…" style="width:220px">
            <button type="button" class="secondary" id="cxp-filtrar">Filtrar</button>
          </div>
          <button type="button" class="secondary" id="cxp-csv">Exportar CSV</button>
        </div>
        <table data-mobile-ready>
          <thead><tr><th>Compra</th><th>Proveedor</th><th>Fecha</th><th>Antig.</th><th>Total</th><th>Abonado</th><th>Saldo</th><th>Estado</th><th>Acciones</th></tr></thead>
          <tbody id="tbody-cxp"></tbody>
        </table>
      </section>
    `;

    const pintar = (lista) => {
      filas = lista;
      const tb = $('#tbody-cxp');
      tb.innerHTML = lista.map(c => `
        <tr>
          <td data-label="Compra"><strong>${esc(c.numero_compra)}</strong></td>
          <td data-label="Proveedor">${esc(c.proveedor_nombre)}</td>
          <td data-label="Fecha">${date(c.fecha)}</td>
          <td data-label="Antig.">${num(c.antiguedad_dias)} d</td>
          <td data-label="Total">${money(c.total_base)}</td>
          <td data-label="Abonado">${money(c.abonado_base)}</td>
          <td data-label="Saldo"><strong>${money(c.saldo_base)}</strong></td>
          <td data-label="Estado"><span class="${c.estado_cuenta === 'pagada' ? 'badge-ok' : c.estado_cuenta === 'pendiente' ? 'badge-warn' : 'badge-err'}">${esc(c.estado_cuenta)}</span></td>
          <td data-label="Acciones">
            ${puedePagar && c.estado_cuenta === 'pendiente' ? `<button type="button" class="button" style="padding:6px 10px" data-pagar="${c.id_compra}" data-num="${esc(c.numero_compra)}" data-saldo="${c.saldo_base}">Registrar pago</button>` : '—'}
          </td>
        </tr>`).join('') || '<tr><td colspan="9" class="empty">No hay cuentas por pagar en esta vista.</td></tr>';

      tb.querySelectorAll('[data-pagar]').forEach(b => {
        b.onclick = () => abrirModalPago({
          tipo: 'cxp',
          idObjetivo: b.dataset.pagar,
          titulo: `Pagar compra ${b.dataset.num}`,
          saldoBase: Number(b.dataset.saldo)
        });
      });
    };

    pintar(filas);

    $('#cxp-filtrar').onclick = async () => {
      const qs = new URLSearchParams({ estado: $('#cxp-estado').value });
      if ($('#cxp-q').value.trim()) qs.set('busqueda', $('#cxp-q').value.trim());
      const r = await ErpApi.get('/cxp?' + qs.toString());
      pintar(r.data || []);
    };
    $('#cxp-csv').onclick = () => exportCSV('cxp.csv', ['Compra', 'Proveedor', 'Fecha', 'Total', 'Abonado', 'Saldo', 'Estado'], filas.map(c => [c.numero_compra, c.proveedor_nombre, c.fecha, c.total_base, c.abonado_base, c.saldo_base, c.estado_cuenta]));
  }

  return {
    renderCxC,
    renderCxP
  };
})();
