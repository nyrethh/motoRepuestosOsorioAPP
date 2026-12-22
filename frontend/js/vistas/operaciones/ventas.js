/* Vista modular: Ventas / POS (mobile-first, selección directa y creación rápida de clientes) */
globalThis.VistaVentas = (function () {
  let debounceTimer = null;

  async function render(main) {
    const html = await loadView('/views/operaciones/ventas.html');
    main.innerHTML = html;

    const puedeCrear = tienePermiso('ventas.crear');
    const puedeAnular = tienePermiso('ventas.anular');

    const btnRapida = $('#btn-venta-rapida', main);
    const btnNueva = $('#btn-nueva-venta', main);
    if (btnRapida && puedeCrear) {
      btnRapida.innerHTML = `${ErpIcon('bolt', 16)}<span>Venta rápida (Repuestos)</span>`;
      btnRapida.hidden = false;
    }
    if (btnNueva && puedeCrear) btnNueva.hidden = false;

    const pagState = { page: 1, limit: 25 };
    const pagWrap = $('#ventas-pag', main);

    const [ventasRes, ubicRes, tasasRes] = await Promise.all([
      ErpApi.get(`/ventas?page=1&limit=${pagState.limit}`),
      ErpApi.get('/ubicaciones'),
      ErpApi.get('/cxc/ultima-tasa', { silent403: true }).catch(() => ({ data: {} }))
    ]);

    const ubicaciones = ubicRes.data || [];
    const ubicFijaFiltro = S?.user?.fk_ubicacion || null;
    let ventasActuales = ventasRes.data || [];
    let tasaCopRef = Number(ErpMoneda.tasaSugerida('COP', tasasRes.data) || 0);

    const inpTasaCop = $('#filtro-ventas-tasa-cop', main);
    if (inpTasaCop) {
      inpTasaCop.value = tasaCopRef > 0 ? formatearNumeroInput(tasaCopRef) : '';
      vincularInputNumerico(inpTasaCop);
    }

    const subCop = (montoUsd) => {
      if (!(tasaCopRef > 0) || !(Number(montoUsd) > 0)) return '';
      return `<small>≈ ${money(ErpMoneda.desdeBase(montoUsd, 'COP', tasaCopRef), 'COP')}</small>`;
    };

    const selUbi = $('#filtro-ventas-ubi', main);
    if (selUbi) {
      if (ubicFijaFiltro) {
        const mia = ubicaciones.find((u) => u.id_ubicacion === ubicFijaFiltro);
        selUbi.innerHTML = `<option value="${esc(ubicFijaFiltro)}" selected>${esc(mia?.nombre || ubicFijaFiltro)}</option>`;
        selUbi.disabled = true;
      } else {
        selUbi.innerHTML = `
          <option value="">Todas las sedes</option>
          ${ubicaciones.map((u) => `<option value="${esc(u.id_ubicacion)}">${esc(u.nombre)}</option>`).join('')}
        `;
      }
    }

    const pintar = (lista) => {
      ventasActuales = lista;
      const tb = $('#tbody-ventas', main);
      if (!tb) return;
      tb.innerHTML =
        lista
          .map(
            (v) => `
          <tr>
            <td data-label="Venta">
              <strong>${esc(v.numero_venta)}</strong>
              <small>${esc(v.numero_factura || '—')}</small>
            </td>
            <td data-label="Fecha">${date(v.fecha)}</td>
            <td data-label="Cliente">${esc(v.cliente_nombre || 'Cliente general')}</td>
            <td data-label="Ubicación">${esc(v.ubicacion_nombre)}</td>
            <td data-label="Pago">
              <span class="${v.tipo_pago === 'credito' ? 'badge warn' : 'badge'}">${v.tipo_pago === 'credito' ? 'Crédito' : 'Contado'}</span>
            </td>
            <td data-label="Total"><strong>${money(v.total_base, v.moneda_base)}</strong>${subCop(v.total_base)}</td>
            <td data-label="Saldo">${Number(v.saldo_base) > 0 ? `<span class="badge-warn">${money(v.saldo_base, v.moneda_base)}</span>${subCop(v.saldo_base)}` : money(v.saldo_base, v.moneda_base)}</td>
            <td data-label="Estado"><span class="${v.estado_venta === 'completada' ? 'badge-ok' : 'badge-err'}">${esc(v.estado_venta)}</span></td>
            <td data-label="Acciones" class="row-actions">
              <div class="icon-action-group">
                <button type="button" class="icon-action-btn" data-ver-venta="${v.id_venta}" title="Ver detalle" aria-label="Ver detalle">${ErpIcon('eye', 16)}</button>
                ${puedeAnular && v.estado_venta === 'completada' ? `<button type="button" class="icon-action-btn danger" data-anular-venta="${v.id_venta}" data-num="${esc(v.numero_venta)}" title="Anular venta" aria-label="Anular venta">${ErpIcon('ban', 16)}</button>` : ''}
              </div>
            </td>
          </tr>`
          )
          .join('') || '<tr><td colspan="9" class="empty">No hay ventas registradas.</td></tr>';

      tb.querySelectorAll('[data-ver-venta]').forEach((b) => {
        b.onclick = () => abrirDetalleVenta(b.dataset.verVenta, tasaCopRef);
      });
      tb.querySelectorAll('[data-anular-venta]').forEach((b) => {
        b.onclick = async () => {
          const okConf = await ErpAlert.confirmar({
            titulo: `¿Anular venta ${b.dataset.num}?`,
            mensaje: 'Esta acción marcará la venta y su factura como anuladas.',
            detalle: 'La anulación comercial no repone inventario físico (kardex inmutable).',
            textoConfirmar: 'Sí, anular venta',
            peligro: true
          });
          if (!okConf) return;
          try {
            await ErpApi.post(`/ventas/${b.dataset.anularVenta}/anular`, {});
            toast('Venta anulada comercialmente.');
            await renderCurrentPage();
          } catch (err) {
            toast(err.message, true);
          }
        };
      });
    };

    pintar(ventasActuales);

    const cargarFiltrado = async () => {
      const qs = new URLSearchParams({
        page: String(pagState.page),
        limit: String(pagState.limit)
      });
      const q = $('#filtro-ventas-q', main)?.value.trim();
      const ubi = $('#filtro-ventas-ubi', main)?.value;
      if (q) qs.set('busqueda', q);
      if (ubi) qs.set('ubicacion', ubi);
      try {
        const r = await ErpApi.get('/ventas?' + qs.toString());
        pintar(r.data || []);
        ErpPaginacion.render(pagWrap, r.paginacion, ({ page, limit }) => {
          pagState.page = page;
          pagState.limit = limit;
          cargarFiltrado();
        });
      } catch (err) {
        toast(err.message, true);
      }
    };

    ErpPaginacion.render(pagWrap, ventasRes.paginacion, ({ page, limit }) => {
      pagState.page = page;
      pagState.limit = limit;
      cargarFiltrado();
    });

    $('#filtro-ventas-q', main).addEventListener('input', () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        pagState.page = 1;
        cargarFiltrado();
      }, 220);
    });
    $('#filtro-ventas-ubi', main).addEventListener('change', () => {
      pagState.page = 1;
      cargarFiltrado();
    });
    if (inpTasaCop) {
      inpTasaCop.addEventListener('input', () => {
        const val = parseNumero(inpTasaCop.value);
        tasaCopRef = Number.isFinite(val) && val > 0 ? val : 0;
        pintar(ventasActuales);
      });
    }

    $('#btn-csv-ventas', main).onclick = () => {
      exportCSV(
        'ventas.csv',
        ['N° Venta', 'Factura', 'Fecha', 'Cliente', 'Ubicación', 'Tipo Pago', 'Total', 'Saldo', 'Estado'],
        ventasActuales.map((v) => [
          v.numero_venta,
          v.numero_factura,
          v.fecha,
          v.cliente_nombre || 'General',
          v.ubicacion_nombre,
          v.tipo_pago,
          v.total_base,
          v.saldo_base,
          v.estado_venta
        ])
      );
    };

    if (btnRapida && puedeCrear) {
      btnRapida.onclick = () => abrirModalVentaRapida(ubicaciones);
    }
    if (btnNueva && puedeCrear) {
      btnNueva.onclick = () => abrirModalNuevaVenta(ubicaciones);
    }
  }

  async function abrirModalVentaRapida(ubicacionesParam = null) {
    const [ubicRes, tasasRes] = await Promise.all([
      ubicacionesParam ? Promise.resolve({ data: ubicacionesParam }) : ErpApi.get('/ubicaciones'),
      ErpApi.get('/cxc/ultima-tasa', { silent403: true }).catch(() => ({ data: {} }))
    ]);

    const ubicaciones = ubicRes.data || [];
    const ultimasTasas = tasasRes.data || {};
    const ubicFija = S?.user?.fk_ubicacion || null;
    const ubicInicial = ubicFija || ubicaciones[0]?.id_ubicacion || '';

    openModal(
      `
      <h2>Venta rápida (Repuestos / Servicio)</h2>
      <p>Registra el cobro en 1 paso sin tocar inventario. El monto suma al instante en Caja y Reportes.</p>

      <form id="form-venta-rapida" class="modal-form">
        <label>Sucursal
          <select id="vr-ubicacion" ${ubicFija ? 'disabled' : 'required'}>
            ${ubicaciones
              .map(
                (u) =>
                  `<option value="${esc(u.id_ubicacion)}" ${u.id_ubicacion === ubicInicial ? 'selected' : ''}>${esc(u.nombre)}</option>`
              )
              .join('')}
          </select>
        </label>

        <div class="form-grid" style="gap:10px">
          <label>Moneda de cobro
            <select id="vr-moneda">
              ${ErpMoneda.opcionesMonedaHtml('USD')}
            </select>
          </label>
          <label id="vr-tasa-wrap" hidden>Unidades por 1 USD
            <input type="text" id="vr-tasa" value="1" inputmode="decimal" autocomplete="off">
          </label>
        </div>

        <div class="form-grid" style="gap:10px">
          <label>Método de pago
            <select id="vr-metodo">
              ${ErpMoneda.opcionesMetodoHtml('efectivo')}
            </select>
          </label>
          <label><span id="vr-monto-lbl">Monto cobrado (USD)</span>
            <input type="text" id="vr-monto" required inputmode="decimal" autocomplete="off">
          </label>
        </div>

        <div class="conversion-box" id="vr-equiv-box" hidden></div>
        <div id="vr-tasa-alert" hidden></div>

        <label id="vr-ref-wrap" hidden>Referencia bancaria (obligatoria en electrónicos)
          <input type="text" id="vr-ref" maxlength="80">
        </label>

        <label>Detalle / Nota (opcional)
          <input type="text" id="vr-concepto" maxlength="200">
        </label>

        <div class="error" id="vr-err" role="alert"></div>

        <div class="form-footer">
          <button type="button" class="button secondary" onclick="closeModal()">Cancelar</button>
          <button type="submit" class="button" id="btn-save-vr">Registrar cobro</button>
        </div>
      </form>
    `,
      { maxWidth: '480px' }
    );

    const selUbi = $('#vr-ubicacion');
    const selMon = $('#vr-moneda');
    const tasaWrap = $('#vr-tasa-wrap');
    const inpTasa = $('#vr-tasa');
    const selMet = $('#vr-metodo');
    const lblMonto = $('#vr-monto-lbl');
    const inpMonto = $('#vr-monto');
    const equivBox = $('#vr-equiv-box');
    const refWrap = $('#vr-ref-wrap');
    const inpRef = $('#vr-ref');
    const inpConcepto = $('#vr-concepto');
    const errBox = $('#vr-err');

    vincularInputNumerico(inpTasa);
    vincularInputNumerico(inpMonto);

    const refrescar = () => {
      const m = selMon.value;
      const esUsd = m === 'USD';
      tasaWrap.hidden = esUsd;
      lblMonto.textContent = `Monto cobrado (${m})`;

      const metodo = selMet.value;
      const esElectronico = metodo !== 'efectivo' && metodo !== 'otro';
      refWrap.hidden = !esElectronico;
      inpRef.required = esElectronico;

      const tasa = esUsd ? 1 : parseNumero(inpTasa.value);
      const monto = parseNumero(inpMonto.value);
      ErpAlert.mostrarAlertaTasa($('#vr-tasa-alert'), m, tasa, ErpMoneda.tasaSugerida(m, ultimasTasas));

      if (!esUsd && monto > 0 && tasa > 0) {
        const usd = ErpMoneda.aBase(monto, m, tasa);
        equivBox.innerHTML = `<span>Equivalente registrado en USD</span><strong>${money(usd, 'USD')}</strong>`;
        equivBox.hidden = false;
      } else {
        equivBox.hidden = true;
      }
    };

    selMon.onchange = () => {
      const m = selMon.value;
      if (m === 'USD') {
        inpTasa.value = '1';
      } else {
        const sug = ErpMoneda.tasaSugerida(m, ultimasTasas);
        inpTasa.value = sug ? formatearNumeroInput(sug) : '';
      }
      refrescar();
    };
    selMet.onchange = refrescar;
    inpTasa.oninput = refrescar;
    inpMonto.oninput = refrescar;
    refrescar();
    setTimeout(() => inpMonto.focus(), 60);

    $('#form-venta-rapida').onsubmit = async (e) => {
      e.preventDefault();
      errBox.style.display = 'none';
      const m = selMon.value;
      const tasa = m === 'USD' ? 1 : parseNumero(inpTasa.value);
      const monto = parseNumero(inpMonto.value);

      if (!Number.isFinite(monto) || monto <= 0) {
        errBox.textContent = 'Ingresa un monto válido mayor a 0.';
        errBox.style.display = 'block';
        return;
      }
      if (m !== 'USD' && (!Number.isFinite(tasa) || tasa <= 0)) {
        errBox.textContent = `Ingresa la tasa de cambio (${m} por 1 USD).`;
        errBox.style.display = 'block';
        return;
      }

      const btn = $('#btn-save-vr');
      btn.disabled = true;
      try {
        const res = await ErpApi.post('/ventas/rapida', {
          fk_ubicacion_origen: ubicFija || selUbi.value,
          moneda: m,
          metodo_pago: selMet.value,
          monto_recibido: monto,
          tasa_cambio: tasa,
          referencia: inpRef.value.trim() || null,
          concepto: inpConcepto.value.trim() || null
        });
        closeModal();
        toast(`Venta ${res.data?.numero_venta || ''} registrada en Caja.`);
        await renderCurrentPage();
      } catch (err) {
        errBox.textContent = err.message;
        errBox.style.display = 'block';
      } finally {
        btn.disabled = false;
      }
    };
  }

  async function abrirDetalleVenta(idVenta, tasaCopRef = 0) {
    const res = await ErpApi.get(`/ventas/${idVenta}`);
    const v = res.data;
    const equivCop = (usd) => {
      if (!(tasaCopRef > 0) || !(Number(usd) > 0)) return '';
      return ` <small style="color:var(--muted);font-weight:500">(≈ ${money(ErpMoneda.desdeBase(usd, 'COP', tasaCopRef), 'COP')})</small>`;
    };
    openModal(
      `
      <h2>Venta ${esc(v.numero_venta)}</h2>
      <p>Factura <strong>${esc(v.numero_factura || '—')}</strong> · ${date(v.fecha)}</p>

      <div class="detail-meta" style="margin-top:0;margin-bottom:16px">
        <div><small>Sede</small><strong>${esc(v.ubicacion_nombre)}</strong></div>
        <div><small>Cliente</small><strong>${esc(v.cliente_nombre || 'Cliente general')}</strong></div>
        <div><small>Tipo de pago</small><strong>${v.tipo_pago === 'credito' ? 'Crédito (CxC)' : 'Contado'}</strong></div>
      </div>

      <h3 style="font-size:14px;margin:0 0 8px">Productos vendidos</h3>
      <div class="table-wrap">
        <table data-mobile-ready>
          <thead><tr><th>Producto</th><th>Serial</th><th>Cant.</th><th>P. Unit.</th><th>Subtotal</th></tr></thead>
          <tbody>
            ${(v.detalles || [])
              .map(
                (d) => `
              <tr>
                <td data-label="Producto"><strong>${esc(d.producto_nombre)}</strong><small>${esc([d.cilindrada, d.color, d.anio_modelo].filter(Boolean).join(' · '))}</small></td>
                <td data-label="Serial" class="codigo">${esc(d.serial || '—')}</td>
                <td data-label="Cant.">${num(d.cantidad)}</td>
                <td data-label="P. Unit.">${money(d.precio_unitario_base, v.moneda_base)}</td>
                <td data-label="Subtotal"><strong>${money(d.subtotal_base, v.moneda_base)}</strong></td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>

      <div class="detail-totals" style="margin-top:14px">
        <div><span>Subtotal</span><strong>${money(v.subtotal, v.moneda_base)}</strong></div>
        <div><span>Descuento</span><span>− ${money(v.descuento, v.moneda_base)}</span></div>
        <div><span>Impuesto</span><span>+ ${money(v.impuesto, v.moneda_base)}</span></div>
        <div class="detail-balance"><strong>Total</strong><strong>${money(v.total_base, v.moneda_base)}${equivCop(v.total_base)}</strong></div>
        <div><span>Saldo pendiente</span><strong>${money(v.saldo_base, v.moneda_base)}${equivCop(v.saldo_base)}</strong></div>
      </div>

      ${
        (v.pagos || []).length
          ? `
        <h3 style="font-size:14px;margin:18px 0 8px">Pagos aplicados</h3>
        <div class="payment-list">
          ${v.pagos
            .map(
              (p) => `
            <div class="payment-item">
              <strong>${money(p.monto_recibido, p.moneda)}</strong> (${esc(p.metodo_pago)}) · Base: <strong>${money(p.monto_base, v.moneda_base)}</strong>
              <div class="caption">${date(p.fecha_pago)} · Tasa: ${Number(p.tasa_cambio).toFixed(2)}${p.referencia ? ' · Ref: ' + esc(p.referencia) : ''}</div>
            </div>`
            )
            .join('')}
        </div>`
          : ''
      }

      <div class="form-footer" style="flex-wrap:wrap;gap:8px;justify-content:space-between">
        <div class="icon-action-group">
          <button type="button" class="icon-action-btn" id="btn-venta-print" title="Imprimir comprobante">${ErpIcon('printer', 17)}<span>Imprimir</span></button>
          <button type="button" class="icon-action-btn" id="btn-venta-pdf" title="Compartir o descargar PDF">${ErpIcon('share', 17)}<span>PDF</span></button>
          <button type="button" class="icon-action-btn wa" id="btn-venta-wa" title="Enviar por WhatsApp">${ErpIcon('whatsapp', 17)}<span>WhatsApp</span></button>
        </div>
        <button type="button" class="button secondary" onclick="closeModal()">Cerrar</button>
      </div>
    `,
      { maxWidth: '680px' }
    );

    $('#btn-venta-print').onclick = () => ErpComprobantes.imprimirVenta(v);
    $('#btn-venta-pdf').onclick = () => ErpComprobantes.compartirPdfVenta(v);
    $('#btn-venta-wa').onclick = () => ErpComprobantes.whatsappVenta(v);
  }

  async function abrirModalNuevaVenta(ubicacionesParam = null) {
    const [ubicRes, varRes, cliRes, tasasRes] = await Promise.all([
      ubicacionesParam ? Promise.resolve({ data: ubicacionesParam }) : ErpApi.get('/ubicaciones'),
      ErpApi.get('/variantes?estado=A'),
      ErpApi.get('/clientes?estado=A', { silent403: true }).catch(() => ({ data: [] })),
      ErpApi.get('/cxc/ultima-tasa', { silent403: true }).catch(() => ({ data: {} }))
    ]);

    const ubicaciones = ubicRes.data || [];
    const variantes = varRes.data || [];
    const clientes = cliRes.data || [];
    const ultimasTasas = tasasRes.data || {};
    const monedaBase = ErpMoneda.getBase();
    const puedeCrearCliente = tienePermiso('clientes.crear');

    const ubicFija = S?.user?.fk_ubicacion || null;
    const ubicInicial = ubicFija || ubicaciones[0]?.id_ubicacion || '';

    const items = [];
    let currentStep = 1; // 1: Cliente, 2: Productos, 3: Cobro
    let montoManual = false;
    let clienteSeleccionado = null;
    let clienteMatches = [];
    let clienteActiveIdx = -1;
    let liveSearch = null;
    let motoPendiente = null;
    let serialesDispMoto = [];
    let serialMatches = [];
    let serialActiveIdx = -1;

    const ADD_CLIENT_SVG =
      '<svg width="18" height="18" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><path stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 12h4m-2 2v-4M4 18v-1a3 3 0 0 1 3-3h4a3 3 0 0 1 3 3v1a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1Zm8-10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"/></svg>';

    openModal(
      `
      <h2>Nueva venta (POS)</h2>
      <p id="pos-step-subtitle">Paso 1 de 3 · Selecciona la sede, tipo de pago y cliente.</p>

      <!-- Stepper de 3 pasos -->
      <ol class="pos-stepper" id="pos-stepper" aria-label="Progreso de venta">
        <li class="pos-step active" data-step="1">
          <button type="button" class="pos-step-btn" data-goto="1">
            <span class="pos-step-circle" aria-hidden="true">
              <svg width="18" height="18" fill="none" viewBox="0 0 24 24"><path stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm-4 7a7 7 0 0 0-7 7h14a7 7 0 0 0-7-7Z"/></svg>
            </span>
            <span class="pos-step-label">Cliente</span>
          </button>
        </li>
        <li class="pos-step" data-step="2">
          <button type="button" class="pos-step-btn" data-goto="2">
            <span class="pos-step-circle" aria-hidden="true">
              <svg width="18" height="18" fill="none" viewBox="0 0 24 24"><path stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm11 4h3m-3 3h3m-3 3h3M9 14c-.306-.613-.933-1-1.618-1H7.618c-.685 0-1.312.387-1.618 1m5-4a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z"/></svg>
            </span>
            <span class="pos-step-label">Productos</span>
          </button>
        </li>
        <li class="pos-step" data-step="3">
          <button type="button" class="pos-step-btn" data-goto="3">
            <span class="pos-step-circle" aria-hidden="true">
              <svg width="18" height="18" fill="none" viewBox="0 0 24 24"><path stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 4h3a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h3m0 3h6m-6 7 2 2 4-4m-5-9v4h4V3h-4Z"/></svg>
            </span>
            <span class="pos-step-label">Cobro</span>
          </button>
        </li>
      </ol>

      <form id="form-venta-pos" class="modal-form pos-form" novalidate>
        <!-- ===== PASO 1: SEDE, TIPO DE PAGO Y CLIENTE ===== -->
        <div class="pos-step-pane" id="pos-pane-1">
          <div class="form-grid">
            <label>Ubicación de venta
              <select id="v-origen" ${ubicFija ? 'disabled' : ''}>
                ${ubicaciones
                  .map(
                    (u) =>
                      `<option value="${esc(u.id_ubicacion)}" ${u.id_ubicacion === ubicInicial ? 'selected' : ''}>${esc(u.nombre)}</option>`
                  )
                  .join('')}
              </select>
            </label>
            <label>Tipo de pago
              <select id="v-tipo-pago">
                <option value="contado">Contado</option>
                <option value="credito">Crédito (CxC)</option>
              </select>
            </label>
          </div>

          <div class="provider-step">
            <div class="field-header-row">
              <label for="v-cliente-search">
                Cliente <span id="v-cliente-req" class="badge warn" hidden>Requerido para crédito</span>
              </label>
              <div class="field-header-actions">
                ${
                  puedeCrearCliente
                    ? `<button type="button" class="pos-add-client-btn" id="btn-toggle-quick-cli">${ADD_CLIENT_SVG}<span>Añadir cliente nuevo</span></button>`
                    : ''
                }
              </div>
            </div>

            <div class="live-search" id="v-cliente-live">
              <div class="live-search-control">
                <input
                  type="search"
                  id="v-cliente-search"
                  class="live-search-input"
                  placeholder="Escribe nombre, apellido o cédula…"
                  autocomplete="off"
                  aria-autocomplete="list"
                  aria-expanded="false"
                  aria-controls="v-cliente-dropdown"
                >
                <div id="v-cliente-dropdown" class="live-search-results" role="listbox" hidden></div>
              </div>
              <div id="v-cliente-hint" class="live-search-hint">Opcional en contado (se registrará como Cliente general).</div>
              <div id="v-cliente-chip" class="selected-product-chip" hidden></div>
            </div>

            <div id="quick-cli-box" class="quick-provider-box" hidden>
              <div class="quick-provider-title">Registrar cliente nuevo</div>
              <div class="form-grid" style="gap:10px">
                <label>Nombre
                  <input type="text" id="qc-nombre" maxlength="80">
                </label>
                <label>Apellidos
                  <input type="text" id="qc-apellidos" maxlength="80">
                </label>
              </div>
              <div class="form-grid" style="gap:10px;margin-top:8px">
                <label>Tipo documento
                  <select id="qc-tipo-doc">
                    ${ErpUI.opcionesTipoDocHtml('Cedula')}
                  </select>
                </label>
                <label>N° Documento
                  <input type="text" id="qc-doc" maxlength="30">
                </label>
              </div>
              <div class="form-grid" style="gap:10px;margin-top:8px">
                <label>Teléfono (opcional)
                  <input type="tel" id="qc-tel" maxlength="30">
                </label>
                <label>Dirección (opcional)
                  <input type="text" id="qc-dir" maxlength="160">
                </label>
              </div>
              <div class="error" id="qc-err" role="alert"></div>
              <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:10px">
                <button type="button" class="button secondary small" id="btn-cancel-quick-cli">Cancelar</button>
                <button type="button" class="button small" id="btn-save-quick-cli">Guardar cliente</button>
              </div>
            </div>
          </div>
        </div>

        <!-- ===== PASO 2: PRODUCTOS Y BUSCADOR EN VIVO DE SERIAL ===== -->
        <div class="pos-step-pane" id="pos-pane-2" hidden>
          <div class="pos-search-section">
            <div id="v-live-search"></div>

            <!-- Buscador en vivo de serial (solo cuando el producto elegido es Moto) -->
            <div id="v-moto-serial-panel" class="pos-serial-panel" hidden></div>
          </div>

          <div class="pos-items-section">
            <div class="pos-section-head">
              <strong>Productos seleccionados</strong>
              <span class="badge" id="v-items-count-badge"><span id="v-items-count">0</span> u.</span>
            </div>
            <div id="v-items-list" class="pos-items-list">
              <div class="pos-empty">Escribe arriba y selecciona una moto o accesorio para agregarlo al instante.</div>
            </div>
          </div>

          <!-- Total destacado en USD (UI/UX jerarquía clara) -->
          <div class="pos-step2-total" aria-live="polite">
            <div class="pos-step2-total-meta">
              <span class="pos-step2-total-label">Total parcial</span>
              <small id="v-items-units-label">0 productos en la venta</small>
            </div>
            <strong class="pos-step2-total-amount" id="v-items-sub">USD 0,00</strong>
          </div>
        </div>

        <!-- ===== PASO 3: RESUMEN, DESCUENTO/IMPUESTO Y COBRO ===== -->
        <div class="pos-step-pane" id="pos-pane-3" hidden>
          <div class="pos-review-meta" id="v-review-meta"></div>

          <div class="pos-summary-card">
            <div class="pos-summary-line">
              <span>Subtotal (<span id="v-sum-count">0</span> u.)</span>
              <strong id="v-sum-sub">USD 0,00</strong>
            </div>

            <!-- Disclosure limpio para descuento e impuesto -->
            <div class="pos-adjust-wrap">
              <button type="button" class="pos-adjust-toggle" id="btn-toggle-adjust" aria-expanded="false">
                <span id="lbl-toggle-adjust">+ Añadir descuento o impuesto</span>
                <span class="pos-adjust-chevron" aria-hidden="true">▾</span>
              </button>
              <div id="v-adjust-summary" class="pos-adjust-pills" hidden></div>
              <div id="v-adjust-fields" class="form-grid" style="gap:10px;margin-top:10px" hidden>
                <label>Descuento (USD)
                  <input type="number" step="0.01" min="0" id="v-desc" value="0" inputmode="decimal">
                </label>
                <label>Impuesto (USD)
                  <input type="number" step="0.01" min="0" id="v-imp" value="0" inputmode="decimal">
                </label>
              </div>
            </div>

            <div class="pos-total-row">
              <div>
                <span>Total en USD</span>
                <small id="v-total-alt" hidden></small>
              </div>
              <strong id="v-total-lbl">USD 0,00</strong>
            </div>
          </div>

          <!-- Datos de pago (Contado) -->
          <div id="v-pago-box" class="pos-pago-box">
            <div class="pos-pago-title">Datos del cobro (contado)</div>
            <div class="form-grid" style="gap:10px">
              <label>Moneda de pago
                <select id="vp-moneda">
                  ${ErpMoneda.opcionesMonedaHtml('USD')}
                </select>
              </label>
              <label id="vp-tasa-wrap" hidden>Unidades por 1 USD
                <input type="text" id="vp-tasa" value="1" inputmode="decimal" autocomplete="off">
              </label>
            </div>
            <div class="form-grid" style="gap:10px;margin-top:10px">
              <label>Método de pago
                <select id="vp-metodo">
                  ${ErpMoneda.opcionesMetodoHtml('efectivo')}
                </select>
              </label>
              <label><span id="vp-monto-lbl">Monto entregado (USD)</span>
                <input type="text" id="vp-monto" value="0" inputmode="decimal" autocomplete="off">
              </label>
            </div>
            <div class="conversion-box" id="vp-cambio-box" style="margin-top:10px" hidden></div>
            <div id="vp-tasa-alert" style="margin-top:10px" hidden></div>
            <div style="margin-top:10px">
              <label id="vp-ref-wrap">Referencia (obligatoria en electrónicos)
                <input type="text" id="vp-ref" maxlength="80">
              </label>
            </div>
          </div>

          <!-- Crédito + Moneda de deuda + Abono inicial opcional -->
          <div id="v-credito-box" class="pos-pago-box" hidden>
            <div class="field-header-row" style="margin-bottom:8px">
              <div class="pos-pago-title" style="margin:0">Venta a crédito (CxC)</div>
              <label class="filter-check-pill" style="min-height:32px;padding:0 10px;font-size:12px">
                <input type="checkbox" id="v-cred-abono-chk">
                <span>Registrar abono inicial</span>
              </label>
            </div>

            <div class="form-grid" style="gap:10px;margin-top:8px">
              <label>Moneda de la deuda / pago
                <select id="vc-moneda">
                  ${ErpMoneda.opcionesMonedaHtml('USD')}
                </select>
              </label>
              <label id="vc-tasa-wrap" hidden>Unidades por 1 USD
                <input type="text" id="vc-tasa" value="1" inputmode="decimal" autocomplete="off">
              </label>
            </div>

            <div class="conversion-box" id="vc-deuda-box" style="margin-top:10px"></div>
            <div id="vc-tasa-alert" style="margin-top:10px" hidden></div>
            <p class="caption" id="v-cred-note" style="margin:8px 0 0">El total quedará cargado como saldo pendiente del cliente en Cuentas por cobrar.</p>

            <div id="v-cred-abono-fields" style="margin-top:12px" hidden>
              <div class="form-grid" style="gap:10px">
                <label>Método de pago
                  <select id="vc-metodo">
                    ${ErpMoneda.opcionesMetodoHtml('efectivo')}
                  </select>
                </label>
                <label><span id="vc-monto-lbl">Monto del abono (USD)</span>
                  <input type="text" id="vc-monto" inputmode="decimal" autocomplete="off">
                </label>
              </div>
              <div style="margin-top:10px">
                <label>Referencia (obligatoria en electrónicos)
                  <input type="text" id="vc-ref" maxlength="80">
                </label>
              </div>
              <div class="conversion-box" id="vc-saldo-box" style="margin-top:10px"></div>
            </div>
          </div>
        </div>

        <div class="error" id="v-error" role="alert"></div>

        <!-- Footer dinámico por paso -->
        <div class="form-footer pos-footer">
          <button type="button" class="button secondary" id="btn-pos-back">Cancelar</button>
          <button type="button" class="button" id="btn-pos-next">Siguiente →</button>
          <button type="submit" class="button" id="btn-confirmar-venta" hidden>Confirmar venta</button>
        </div>
      </form>
    `,
      { maxWidth: '580px' }
    );

    const selOrigen = $('#v-origen');
    const selTipoPago = $('#v-tipo-pago');
    const cliSearchInput = $('#v-cliente-search');
    const cliDropdown = $('#v-cliente-dropdown');
    const cliHint = $('#v-cliente-hint');
    const cliChip = $('#v-cliente-chip');
    const cliReqBadge = $('#v-cliente-req');
    const serialPanel = $('#v-moto-serial-panel');
    const itemsList = $('#v-items-list');
    const itemsCount = $('#v-items-count');
    const itemsSub = $('#v-items-sub');
    const itemsUnitsLabel = $('#v-items-units-label');
    const inpDesc = $('#v-desc');
    const inpImp = $('#v-imp');
    const lblTotal = $('#v-total-lbl');
    const lblTotalAlt = $('#v-total-alt');
    const pagoBox = $('#v-pago-box');
    const creditoBox = $('#v-credito-box');
    const chkCredAbono = $('#v-cred-abono-chk');
    const credAbonoFields = $('#v-cred-abono-fields');
    const credNote = $('#v-cred-note');
    const selCredMoneda = $('#vc-moneda');
    const inpCredTasa = $('#vc-tasa');
    const credTasaWrap = $('#vc-tasa-wrap');
    const selCredMetodo = $('#vc-metodo');
    const inpCredMonto = $('#vc-monto');
    const lblCredMonto = $('#vc-monto-lbl');
    const credSaldoBox = $('#vc-saldo-box');
    const selMoneda = $('#vp-moneda');
    const selMetodo = $('#vp-metodo');
    const inpTasa = $('#vp-tasa');
    const inpMonto = $('#vp-monto');
    const lblMonto = $('#vp-monto-lbl');
    const cambioBox = $('#vp-cambio-box');
    const tasaWrap = $('#vp-tasa-wrap');
    const refWrap = $('#vp-ref-wrap');
    const errBox = $('#v-error');
    const btnBack = $('#btn-pos-back');
    const btnNext = $('#btn-pos-next');
    const btnConfirm = $('#btn-confirmar-venta');
    const stepSubtitle = $('#pos-step-subtitle');

    vincularInputNumerico(inpTasa);
    vincularInputNumerico(inpMonto);
    vincularInputNumerico(inpCredTasa);
    vincularInputNumerico(inpCredMonto);

    const SUBTITLES = {
      1: 'Paso 1 de 3 · Selecciona la sede, tipo de pago y cliente.',
      2: 'Paso 2 de 3 · Busca y selecciona los productos o seriales de moto.',
      3: 'Paso 3 de 3 · Verifica el total y confirma el cobro.'
    };

    const CHECK_SVG =
      '<svg width="18" height="18" fill="none" viewBox="0 0 24 24"><path stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 11.917 9.724 16.5 19 7.5"/></svg>';

    const STEP_ICONS = {
      1: '<svg width="18" height="18" fill="none" viewBox="0 0 24 24"><path stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm-4 7a7 7 0 0 0-7 7h14a7 7 0 0 0-7-7Z"/></svg>',
      2: '<svg width="18" height="18" fill="none" viewBox="0 0 24 24"><path stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm11 4h3m-3 3h3m-3 3h3M9 14c-.306-.613-.933-1-1.618-1H7.618c-.685 0-1.312.387-1.618 1m5-4a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z"/></svg>',
      3: '<svg width="18" height="18" fill="none" viewBox="0 0 24 24"><path stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 4h3a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h3m0 3h6m-6 7 2 2 4-4m-5-9v4h4V3h-4Z"/></svg>'
    };

    const mostrarError = (msg) => {
      errBox.textContent = msg || '';
      errBox.style.display = msg ? 'block' : 'none';
    };

    const calcularTotal = () => {
      const sub = items.reduce((acc, l) => acc + l.subtotal_base, 0);
      const desc = Math.max(0, Number(inpDesc.value || 0) || 0);
      const imp = Math.max(0, Number(inpImp.value || 0) || 0);
      return { sub, desc, imp, total: Math.max(0, sub + imp - desc) };
    };

    const actualizarTotales = () => {
      const { sub, desc, imp, total } = calcularTotal();
      const totalUnidades = items.reduce((acc, l) => acc + l.cantidad, 0);

      itemsCount.textContent = num(totalUnidades);
      itemsSub.textContent = money(sub, 'USD');
      if (itemsUnitsLabel) {
        itemsUnitsLabel.textContent = `${num(totalUnidades)} ${totalUnidades === 1 ? 'producto' : 'productos'} en la venta`;
      }
      $('#v-sum-count').textContent = num(totalUnidades);
      $('#v-sum-sub').textContent = money(sub, 'USD');
      lblTotal.textContent = money(total, 'USD');

      const esCredito = selTipoPago.value === 'credito';
      pagoBox.hidden = esCredito;
      creditoBox.hidden = !esCredito;
      cliReqBadge.hidden = !esCredito;
      if (!clienteSeleccionado && cliHint) {
        cliHint.textContent = esCredito
          ? 'Escribe el nombre o cédula del cliente, o presiona "Añadir cliente nuevo".'
          : 'Opcional en contado (se registrará como Cliente general).';
      }

      // Mostrar resumen compacto de descuento/impuesto si el usuario ya aplicó valores
      const pills = $('#v-adjust-summary');
      const parts = [];
      if (desc > 0) parts.push(`<span class="badge">Descuento: −${money(desc, 'USD')}</span>`);
      if (imp > 0) parts.push(`<span class="badge warn">Impuesto: +${money(imp, 'USD')}</span>`);
      pills.innerHTML = parts.join('');
      pills.hidden = parts.length === 0;
      $('#lbl-toggle-adjust').textContent =
        parts.length > 0 ? 'Editar descuento o impuesto' : '+ Añadir descuento o impuesto';

      // Moneda / Tasa de cambio en Paso 3 (siempre Unidades por 1 USD)
      const monedaCobro = selMoneda.value;
      const esUsd = monedaCobro === 'USD';
      tasaWrap.hidden = esUsd;
      lblMonto.textContent = `Monto entregado (${monedaCobro})`;

      const tasaCobro = esUsd ? 1 : parseNumero(inpTasa.value);
      const tasaValida = Number.isFinite(tasaCobro) && tasaCobro > 0;
      if (!esCredito) {
        ErpAlert.mostrarAlertaTasa($('#vp-tasa-alert'), monedaCobro, tasaCobro, ErpMoneda.tasaSugerida(monedaCobro, ultimasTasas));
      }
      const convertido = tasaValida ? ErpMoneda.desdeBase(total, monedaCobro, tasaCobro) : 0;

      if (!esCredito && !esUsd && total > 0) {
        lblTotalAlt.textContent = tasaValida
          ? `Total en ${monedaCobro}: ${money(convertido, monedaCobro)}`
          : `Ingresa la tasa (unidades de ${monedaCobro} por 1 USD)`;
        lblTotalAlt.hidden = false;
      } else if (!esCredito) {
        lblTotalAlt.hidden = true;
      }

      if (!montoManual && tasaValida) {
        inpMonto.value = formatearNumeroInput(convertido, { siempreDecimales: true });
      }

      // Cálculo de Cambio / Falta en efectivo (como ERPtienda)
      if (!esCredito && tasaValida && total > 0) {
        const entregado = parseNumero(inpMonto.value);
        const diff = Math.round((entregado - convertido) * 100) / 100;
        if (selMetodo.value === 'efectivo') {
          cambioBox.innerHTML =
            diff >= 0
              ? `<span>Cambio a devolver</span><strong>${money(diff, monedaCobro)}</strong>`
              : `<span>Falta por completar</span><strong style="color:#b14736">${money(-diff, monedaCobro)}</strong>`;
          cambioBox.hidden = false;
        } else {
          cambioBox.innerHTML = `<span>Cobro electrónico exacto</span><strong>${money(convertido, monedaCobro)}</strong>`;
          cambioBox.hidden = false;
        }
      } else {
        cambioBox.hidden = true;
      }

      // Moneda de la deuda y abono inicial opcional en crédito
      if (esCredito) {
        const m = selCredMoneda.value;
        const esUsdC = m === 'USD';
        credTasaWrap.hidden = esUsdC;
        lblCredMonto.textContent = `Monto del abono (${m})`;
        const tasaC = esUsdC ? 1 : parseNumero(inpCredTasa.value);
        const tasaOk = Number.isFinite(tasaC) && tasaC > 0;
        ErpAlert.mostrarAlertaTasa($('#vc-tasa-alert'), m, tasaC, ErpMoneda.tasaSugerida(m, ultimasTasas));

        const totalConvC = tasaOk ? ErpMoneda.desdeBase(total, m, tasaC) : 0;
        if (!esUsdC && total > 0) {
          lblTotalAlt.textContent = tasaOk
            ? `Total deuda en ${m}: ${money(totalConvC, m)}`
            : `Ingresa la tasa (unidades de ${m} por 1 USD)`;
          lblTotalAlt.hidden = false;
        } else {
          lblTotalAlt.hidden = true;
        }

        const deudaBox = $('#vc-deuda-box');
        if (deudaBox) {
          if (esUsdC) {
            deudaBox.innerHTML = `<span>Deuda registrada en CxC</span><strong>${money(total, 'USD')}</strong>`;
          } else if (!tasaOk) {
            deudaBox.innerHTML = `<span>Ingresa unidades de ${esc(m)} por 1 USD para ver la deuda en ${esc(m)}</span><strong>—</strong>`;
          } else {
            deudaBox.innerHTML = `<span>Deuda en ${esc(m)}: <strong>${money(totalConvC, m)}</strong></span><span>Base: <strong>${money(total, 'USD')}</strong></span>`;
          }
        }

        const conAbono = !!chkCredAbono.checked;
        credAbonoFields.hidden = !conAbono;
        credNote.hidden = conAbono;
        if (conAbono) {
          const montoC = parseNumero(inpCredMonto.value);
          if (!esUsdC && !tasaOk) {
            credSaldoBox.innerHTML = `<span>Ingresa unidades de ${esc(m)} por 1 USD</span><strong>—</strong>`;
          } else {
            const abonoUsd = ErpMoneda.aBase(montoC, m, tasaC);
            const restante = Math.max(0, Math.round((total - abonoUsd) * 100) / 100);
            const excede = abonoUsd > total + 0.01 ? ' <span class="badge-err">Supera el total</span>' : '';
            const restanteConvTxt =
              !esUsdC && tasaOk
                ? ` (${money(ErpMoneda.desdeBase(restante, m, tasaC), m)})`
                : '';
            credSaldoBox.innerHTML = `<span>Abono: <strong>${money(abonoUsd, 'USD')}</strong>${excede}</span><span>Saldo CxC: <strong>${money(restante, 'USD')}</strong>${esc(restanteConvTxt)}</span>`;
          }
        }
      }
    };

    const validarPaso = (step) => {
      mostrarError('');
      if (step === 1) {
        if (selTipoPago.value === 'credito' && !clienteSeleccionado) {
          mostrarError('Las ventas a crédito requieren seleccionar o crear un cliente.');
          return false;
        }
      }
      if (step === 2) {
        if (!items.length) {
          mostrarError('Agrega al menos un producto antes de continuar al cobro.');
          return false;
        }
      }
      return true;
    };

    const actualizarReviewMeta = () => {
      const sedeNombre = selOrigen.selectedOptions[0]?.textContent || selOrigen.value;
      const cliNombre = clienteSeleccionado
        ? `${clienteSeleccionado.nombre} ${clienteSeleccionado.apellidos} · ${clienteSeleccionado.numero_documento}`
        : 'Cliente general';
      const pagoTxt = selTipoPago.value === 'credito' ? 'Crédito (CxC)' : 'Contado';
      $('#v-review-meta').innerHTML = `
        <div><small>Sede</small><strong>${esc(sedeNombre)}</strong></div>
        <div><small>Cliente</small><strong>${esc(cliNombre)}</strong></div>
        <div><small>Modalidad</small><strong>${esc(pagoTxt)}</strong></div>
      `;
    };

    const irAPaso = (targetStep) => {
      if (targetStep > currentStep) {
        for (let s = currentStep; s < targetStep; s++) {
          if (!validarPaso(s)) return;
        }
      }
      mostrarError('');
      currentStep = targetStep;
      stepSubtitle.textContent = SUBTITLES[currentStep];

      [1, 2, 3].forEach((s) => {
        const pane = $(`#pos-pane-${s}`);
        if (pane) pane.hidden = s !== currentStep;
        const li = $(`#pos-stepper li[data-step="${s}"]`);
        if (li) {
          li.classList.toggle('active', s === currentStep);
          li.classList.toggle('done', s < currentStep);
          const circle = li.querySelector('.pos-step-circle');
          if (circle) circle.innerHTML = s < currentStep ? CHECK_SVG : STEP_ICONS[s];
        }
      });

      btnBack.textContent = currentStep === 1 ? 'Cancelar' : '← Atrás';
      btnNext.hidden = currentStep === 3;
      btnConfirm.hidden = currentStep !== 3;

      if (currentStep === 2) {
        setTimeout(() => liveSearch?.focus(), 60);
      }
      if (currentStep === 3) {
        montoManual = false;
        actualizarReviewMeta();
        actualizarTotales();
      }
    };

    // Click en los círculos del stepper
    document.querySelectorAll('#pos-stepper [data-goto]').forEach((btn) => {
      btn.onclick = () => irAPaso(Number(btn.dataset.goto));
    });

    btnBack.onclick = () => {
      if (currentStep === 1) closeModal();
      else irAPaso(currentStep - 1);
    };

    btnNext.onclick = () => irAPaso(currentStep + 1);

    // Toggle disclosure de descuento e impuesto
    const btnToggleAdjust = $('#btn-toggle-adjust');
    const adjustFields = $('#v-adjust-fields');
    btnToggleAdjust.onclick = () => {
      const open = adjustFields.hidden;
      adjustFields.hidden = !open;
      btnToggleAdjust.setAttribute('aria-expanded', String(open));
      btnToggleAdjust.classList.toggle('open', open);
    };

    const renderItems = () => {
      if (!items.length) {
        itemsList.innerHTML =
          '<div class="pos-empty">Escribe arriba y selecciona una moto o accesorio para agregarlo al instante.</div>';
        actualizarTotales();
        return;
      }

      itemsList.innerHTML = items
        .map((item, idx) => {
          const controlCant = item.requiere_serial
            ? `<span class="badge">1 moto</span>`
            : `
              <div class="qty-stepper" aria-label="Cantidad">
                <button type="button" data-dec="${idx}" aria-label="Disminuir">−</button>
                <input type="number" min="1" max="${Math.max(1, item.stock_max || 999)}" value="${item.cantidad}" data-qty="${idx}" inputmode="numeric">
                <button type="button" data-inc="${idx}" aria-label="Aumentar">+</button>
              </div>`;

          return `
            <div class="pos-item-card">
              <div class="pos-item-top">
                <div class="pos-item-title">
                  <strong>${esc(item.etiqueta)}</strong>
                  <div class="pos-item-meta">
                    <span class="codigo">${esc(item.codigo)}</span>
                    ${item.serial ? `<span class="badge-ok codigo">Serial: ${esc(item.serial)}</span>` : ''}
                    ${item.es_servicio ? `<span class="badge-ok">Sin inventario</span>` : ''}
                  </div>
                </div>
                <button type="button" class="pos-item-rm" data-rm="${idx}" aria-label="Quitar producto">×</button>
              </div>
              <div class="pos-item-bottom">
                ${controlCant}
                <label class="pos-price-field">
                  <span>Precio (USD)</span>
                  <input type="number" step="0.01" min="0" value="${Number(item.precio_unitario_base).toFixed(2)}" data-price="${idx}" inputmode="decimal">
                </label>
                <div class="pos-item-subtotal">
                  <small>Subtotal</small>
                  <strong>${money(item.subtotal_base, 'USD')}</strong>
                </div>
              </div>
            </div>`;
        })
        .join('');

      itemsList.querySelectorAll('[data-rm]').forEach((b) => {
        b.onclick = () => {
          items.splice(Number(b.dataset.rm), 1);
          renderItems();
          if (motoPendiente) renderSerialSearchBox();
        };
      });

      itemsList.querySelectorAll('[data-dec]').forEach((b) => {
        b.onclick = () => {
          const it = items[Number(b.dataset.dec)];
          if (!it) return;
          if (it.cantidad <= 1) items.splice(Number(b.dataset.dec), 1);
          else {
            it.cantidad -= 1;
            it.subtotal_base = Number((it.cantidad * it.precio_unitario_base).toFixed(2));
          }
          renderItems();
        };
      });

      itemsList.querySelectorAll('[data-inc]').forEach((b) => {
        b.onclick = () => {
          const it = items[Number(b.dataset.inc)];
          if (!it) return;
          if (it.stock_max && it.cantidad >= it.stock_max) {
            toast(`Solo hay ${it.stock_max} unidad(es) disponible(s) en esta sede.`, true);
            return;
          }
          it.cantidad += 1;
          it.subtotal_base = Number((it.cantidad * it.precio_unitario_base).toFixed(2));
          renderItems();
        };
      });

      itemsList.querySelectorAll('[data-qty]').forEach((inp) => {
        inp.onchange = () => {
          const it = items[Number(inp.dataset.qty)];
          if (!it) return;
          let val = parseInt(inp.value || '1', 10);
          if (!Number.isFinite(val) || val < 1) val = 1;
          if (it.stock_max && val > it.stock_max) {
            val = it.stock_max;
            toast(`Stock máximo disponible en sede: ${it.stock_max}.`, true);
          }
          it.cantidad = val;
          it.subtotal_base = Number((it.cantidad * it.precio_unitario_base).toFixed(2));
          renderItems();
        };
      });

      itemsList.querySelectorAll('[data-price]').forEach((inp) => {
        inp.oninput = () => {
          const it = items[Number(inp.dataset.price)];
          if (!it) return;
          const p = Math.max(0, Number(inp.value || 0) || 0);
          it.precio_unitario_base = p;
          it.subtotal_base = Number((it.cantidad * p).toFixed(2));
          const card = inp.closest('.pos-item-card');
          const subEl = card?.querySelector('.pos-item-subtotal strong');
          if (subEl) subEl.textContent = money(it.subtotal_base, 'USD');
          actualizarTotales();
        };
      });

      actualizarTotales();
    };

    const cerrarSerialPanel = () => {
      motoPendiente = null;
      serialesDispMoto = [];
      serialMatches = [];
      serialActiveIdx = -1;
      serialPanel.hidden = true;
      serialPanel.innerHTML = '';
    };

    const agregarMotoPorSerial = (serial) => {
      if (!motoPendiente) return;
      const desc = LiveProductSearch.describirVariante(motoPendiente);
      const etiqueta = desc ? `${motoPendiente.producto_nombre} (${desc})` : motoPendiente.producto_nombre;
      const precio = Number(motoPendiente.precio_venta_base || 0);

      items.push({
        fk_variante: motoPendiente.id_variante,
        cantidad: 1,
        precio_unitario_base: precio,
        subtotal_base: precio,
        serial,
        etiqueta,
        codigo: motoPendiente.fk_producto,
        requiere_serial: true,
        stock_max: 1
      });
      mostrarError('');
      renderItems();
      toast(`Moto ${serial} agregada a la venta.`);

      // Si quedan más seriales disponibles, limpiar el input para seguir buscando; si no, cerrar panel
      const yaUsados = new Set(items.map((i) => i.serial).filter(Boolean));
      const restantes = serialesDispMoto.filter((u) => !yaUsados.has(u.serial));
      if (!restantes.length) {
        cerrarSerialPanel();
      } else {
        renderSerialSearchBox();
      }
    };

    // Buscador en vivo de serial (tipo dropdown select, sin chips invasivos)
    const renderSerialSearchBox = () => {
      if (!motoPendiente) return;
      const yaUsados = new Set(items.map((i) => i.serial).filter(Boolean));
      const disponibles = serialesDispMoto.filter((u) => !yaUsados.has(u.serial));
      const desc = LiveProductSearch.describirVariante(motoPendiente);
      const etiqueta = desc ? `${motoPendiente.producto_nombre} (${desc})` : motoPendiente.producto_nombre;

      serialPanel.innerHTML = `
        <div class="pos-serial-panel-head">
          <div>
            <strong>${esc(etiqueta)} · ${esc(motoPendiente.fk_producto)}</strong>
            <small>${num(disponibles.length)} serial${disponibles.length === 1 ? '' : 'es'} disponible${disponibles.length === 1 ? '' : 's'} en esta sede</small>
          </div>
          <button type="button" class="selected-product-remove" id="btn-close-serial-panel">Quitar ×</button>
        </div>
        ${
          disponibles.length
            ? `
          <div class="live-search-control" style="margin-top:4px">
            <input
              type="search"
              id="pos-serial-input"
              class="live-search-input codigo"
              placeholder="Escribe el serial de la moto…"
              autocomplete="off"
              aria-autocomplete="list"
              aria-expanded="false"
            >
            <div id="pos-serial-dropdown" class="live-search-results" role="listbox" hidden></div>
          </div>
          <div class="live-search-hint">Escribe el serial y selecciona de la lista para añadirlo al instante.</div>
        `
            : `<div class="caption" style="padding:4px 0">No hay seriales disponibles de este modelo en la sede seleccionada.</div>`
        }
      `;
      serialPanel.hidden = false;

      $('#btn-close-serial-panel', serialPanel).onclick = cerrarSerialPanel;

      const inp = $('#pos-serial-input', serialPanel);
      const dropdown = $('#pos-serial-dropdown', serialPanel);
      if (!inp || !dropdown) return;

      const pintarOpcionesSerial = ({ allowEmpty = false } = {}) => {
        const q = inp.value.trim().toUpperCase().replace(/\s+/g, '');
        if (!q && !allowEmpty) {
          dropdown.hidden = true;
          inp.setAttribute('aria-expanded', 'false');
          serialMatches = [];
          serialActiveIdx = -1;
          return;
        }
        serialMatches = (
          q
            ? disponibles.filter((u) => String(u.serial).toUpperCase().includes(q))
            : disponibles
        ).slice(0, 10);
        serialActiveIdx = serialMatches.length ? 0 : -1;

        if (!serialMatches.length) {
          dropdown.innerHTML = '<div class="live-search-empty">No se encontró ningún serial disponible con ese texto.</div>';
          dropdown.hidden = false;
          inp.setAttribute('aria-expanded', 'true');
          return;
        }

        dropdown.innerHTML = serialMatches
          .map(
            (u, idx) => `
            <button
              type="button"
              role="option"
              class="live-search-item"
              data-sidx="${idx}"
              aria-selected="${idx === serialActiveIdx ? 'true' : 'false'}"
            >
              <div class="live-search-item-main">
                <strong class="codigo">${esc(u.serial)}</strong>
                <span>${esc(etiqueta)}</span>
              </div>
              <span class="badge">Añadir +</span>
            </button>`
          )
          .join('');
        dropdown.hidden = false;
        inp.setAttribute('aria-expanded', 'true');

        dropdown.querySelectorAll('[data-sidx]').forEach((btn) => {
          btn.onmousedown = (e) => {
            e.preventDefault();
            const chosen = serialMatches[Number(btn.dataset.sidx)];
            if (chosen) agregarMotoPorSerial(chosen.serial);
          };
        });
      };

      const updateSerialHighlight = () => {
        dropdown.querySelectorAll('[data-sidx]').forEach((btn, idx) => {
          const sel = idx === serialActiveIdx;
          btn.setAttribute('aria-selected', sel ? 'true' : 'false');
          if (sel) btn.scrollIntoView({ block: 'nearest' });
        });
      };

      inp.addEventListener('input', () => pintarOpcionesSerial({ allowEmpty: false }));
      inp.addEventListener('focus', () => {
        if (inp.value.trim()) pintarOpcionesSerial({ allowEmpty: false });
      });
      inp.addEventListener('blur', () => {
        setTimeout(() => {
          dropdown.hidden = true;
          inp.setAttribute('aria-expanded', 'false');
        }, 140);
      });
      inp.addEventListener('keydown', (e) => {
        if (dropdown.hidden && e.key === 'ArrowDown') {
          e.preventDefault();
          pintarOpcionesSerial({ allowEmpty: true });
          return;
        }
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          if (serialMatches.length) {
            serialActiveIdx = (serialActiveIdx + 1) % serialMatches.length;
            updateSerialHighlight();
          }
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          if (serialMatches.length) {
            serialActiveIdx = (serialActiveIdx - 1 + serialMatches.length) % serialMatches.length;
            updateSerialHighlight();
          }
        } else if (e.key === 'Enter') {
          if (serialActiveIdx >= 0 && serialMatches[serialActiveIdx]) {
            e.preventDefault();
            agregarMotoPorSerial(serialMatches[serialActiveIdx].serial);
          }
        } else if (e.key === 'Escape') {
          e.preventDefault();
          dropdown.hidden = true;
        }
      });

      setTimeout(() => inp.focus(), 40);
    };

    const agregarVarianteSeleccionada = async (v) => {
      mostrarError('');
      const origen = ubicFija || selOrigen.value;
      const desc = LiveProductSearch.describirVariante(v);
      const etiqueta = desc ? `${v.producto_nombre} (${desc})` : v.producto_nombre;

      liveSearch.clear({ silent: true });

      if (!v.requiere_serial) {
        cerrarSerialPanel();
        const esServicio = Boolean(v.es_servicio);
        const stockDisp = esServicio ? 999999 : Number(v.stock_por_ubicacion?.[origen] || 0);
        if (!esServicio && stockDisp <= 0) {
          toast(`Sin stock disponible de "${etiqueta}" en esta ubicación.`, true);
          return;
        }
        const existente = items.find((i) => !i.requiere_serial && i.fk_variante === v.id_variante);
        if (existente) {
          if (!esServicio && existente.cantidad >= stockDisp) {
            toast(`Ya agregaste todo el stock disponible (${stockDisp}) de "${etiqueta}".`, true);
            return;
          }
          existente.cantidad += 1;
          existente.subtotal_base = Number((existente.cantidad * existente.precio_unitario_base).toFixed(2));
        } else {
          const precio = Number(v.precio_venta_base || 0);
          items.push({
            fk_variante: v.id_variante,
            cantidad: 1,
            precio_unitario_base: precio,
            subtotal_base: precio,
            serial: null,
            etiqueta,
            codigo: v.fk_producto,
            requiere_serial: false,
            es_servicio: esServicio,
            stock_max: stockDisp
          });
        }
        renderItems();
        return;
      }

      motoPendiente = v;
      serialPanel.innerHTML = '<div class="caption">Cargando seriales disponibles…</div>';
      serialPanel.hidden = false;
      try {
        const uRes = await ErpApi.get(
          `/inventario/unidades?ubicacion=${encodeURIComponent(origen)}&fk_variante=${v.id_variante}&vendida=false`
        );
        serialesDispMoto = (uRes.data || []).filter((u) => u.serial);
        renderSerialSearchBox();
      } catch (err) {
        cerrarSerialPanel();
        mostrarError(err.message);
      }
    };

    // Montar buscador en vivo de producto (solo productos con stock disponible en la sede activa)
    const montarBuscadorSede = () => {
      liveSearch?.destroy();
      const origenActual = ubicFija || selOrigen.value;
      const disponiblesEnSede = variantes
        .map((v) => ({
          ...v,
          stock_total: v.es_servicio ? 999999 : Number(v.stock_por_ubicacion?.[origenActual] || 0)
        }))
        .filter((v) => v.es_servicio || v.stock_total > 0);

      liveSearch = LiveProductSearch.mount($('#v-live-search'), {
        items: disponiblesEnSede,
        label: 'Buscar moto, accesorio o servicio disponible',
        placeholder: 'Escribe nombre, modelo, color o código…',
        emptyHint: disponiblesEnSede.length
          ? 'Selecciona un producto o servicio de la lista para agregarlo.'
          : 'No hay productos con stock ni servicios activos en esta sede.',
        onSelect: agregarVarianteSeleccionada
      });
    };
    montarBuscadorSede();

    // ===== Buscador en vivo de Cliente + Registro rápido inline =====
    const quickCliBox = $('#quick-cli-box');
    const btnToggleQuickCli = $('#btn-toggle-quick-cli');

    const abrirFormClienteRapido = (textoInicial = '') => {
      if (!quickCliBox) return;
      quickCliBox.hidden = false;
      cliDropdown.hidden = true;
      if (textoInicial && !$('#qc-nombre').value.trim()) {
        const partes = textoInicial.trim().split(/\s+/);
        $('#qc-nombre').value = partes[0] || '';
        if (partes.length > 1) $('#qc-apellidos').value = partes.slice(1).join(' ');
      }
      $('#qc-nombre').focus();
    };

    const seleccionarCliente = (cli) => {
      clienteSeleccionado = cli;
      cliSearchInput.value = '';
      cliDropdown.hidden = true;
      cliSearchInput.setAttribute('aria-expanded', 'false');
      if (cli) {
        cliHint.textContent = 'Cliente seleccionado.';
        cliChip.innerHTML = `
          <div class="selected-product-info">
            <strong>${esc(cli.nombre)} ${esc(cli.apellidos)}</strong>
            <small>${esc(ErpUI.formatTipoDoc(cli.tipo_documento))}: ${esc(cli.numero_documento)}${cli.telefono ? ' · ' + esc(cli.telefono) : ''}</small>
          </div>
          <button type="button" class="selected-product-remove" id="btn-rm-cliente" aria-label="Quitar cliente">
            Quitar <span aria-hidden="true">×</span>
          </button>
        `;
        cliChip.hidden = false;
        $('#btn-rm-cliente', cliChip).onclick = () => {
          seleccionarCliente(null);
          cliSearchInput.focus();
        };
      } else {
        cliChip.hidden = true;
        cliChip.innerHTML = '';
        actualizarTotales();
      }
      mostrarError('');
    };

    const normalizarTxt = (t) =>
      String(t || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();

    const renderOpcionesCliente = ({ allowEmpty = false } = {}) => {
      const q = normalizarTxt(cliSearchInput.value);
      if (!q && !allowEmpty) {
        cliDropdown.hidden = true;
        cliSearchInput.setAttribute('aria-expanded', 'false');
        clienteMatches = [];
        clienteActiveIdx = -1;
        return;
      }

      const terms = q ? q.split(/\s+/).filter(Boolean) : [];
      clienteMatches = clientes
        .filter((c) => {
          if (!terms.length) return true;
          const hay = normalizarTxt(`${c.nombre} ${c.apellidos} ${c.numero_documento} ${c.telefono || ''}`);
          return terms.every((t) => hay.includes(t));
        })
        .slice(0, 10);
      clienteActiveIdx = clienteMatches.length ? 0 : -1;

      const itemsHtml = clienteMatches.length
        ? clienteMatches
            .map(
              (c, idx) => `
            <button
              type="button"
              role="option"
              class="live-search-item"
              data-cidx="${idx}"
              aria-selected="${idx === clienteActiveIdx ? 'true' : 'false'}"
            >
              <div class="live-search-item-main">
                <strong>${esc(c.nombre)} ${esc(c.apellidos)}</strong>
                <span>${esc(c.numero_documento)}${c.telefono ? ' · ' + esc(c.telefono) : ''}</span>
              </div>
              <span class="badge">Seleccionar</span>
            </button>`
            )
            .join('')
        : '<div class="live-search-empty">No se encontró un cliente registrado con ese dato.</div>';

      const btnAddInline = puedeCrearCliente
        ? `<button type="button" class="pos-add-client-inline" id="btn-dropdown-add-cli">${ADD_CLIENT_SVG}<span>Añadir cliente nuevo</span></button>`
        : '';

      cliDropdown.innerHTML = itemsHtml + btnAddInline;
      cliDropdown.hidden = false;
      cliSearchInput.setAttribute('aria-expanded', 'true');

      cliDropdown.querySelectorAll('[data-cidx]').forEach((btn) => {
        btn.onmousedown = (e) => {
          e.preventDefault();
          const chosen = clienteMatches[Number(btn.dataset.cidx)];
          if (chosen) seleccionarCliente(chosen);
        };
      });

      const addInline = $('#btn-dropdown-add-cli', cliDropdown);
      if (addInline) {
        addInline.onmousedown = (e) => {
          e.preventDefault();
          abrirFormClienteRapido(cliSearchInput.value);
        };
      }
    };

    const updateClienteHighlight = () => {
      cliDropdown.querySelectorAll('[data-cidx]').forEach((btn, idx) => {
        const sel = idx === clienteActiveIdx;
        btn.setAttribute('aria-selected', sel ? 'true' : 'false');
        if (sel) btn.scrollIntoView({ block: 'nearest' });
      });
    };

    cliSearchInput.addEventListener('input', () => renderOpcionesCliente({ allowEmpty: false }));
    cliSearchInput.addEventListener('focus', () => {
      if (cliSearchInput.value.trim()) renderOpcionesCliente({ allowEmpty: false });
    });
    cliSearchInput.addEventListener('blur', () => {
      setTimeout(() => {
        cliDropdown.hidden = true;
        cliSearchInput.setAttribute('aria-expanded', 'false');
      }, 150);
    });
    cliSearchInput.addEventListener('keydown', (e) => {
      if (cliDropdown.hidden && e.key === 'ArrowDown') {
        e.preventDefault();
        renderOpcionesCliente({ allowEmpty: true });
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (clienteMatches.length) {
          clienteActiveIdx = (clienteActiveIdx + 1) % clienteMatches.length;
          updateClienteHighlight();
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (clienteMatches.length) {
          clienteActiveIdx = (clienteActiveIdx - 1 + clienteMatches.length) % clienteMatches.length;
          updateClienteHighlight();
        }
      } else if (e.key === 'Enter') {
        if (clienteActiveIdx >= 0 && clienteMatches[clienteActiveIdx]) {
          e.preventDefault();
          seleccionarCliente(clienteMatches[clienteActiveIdx]);
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        cliDropdown.hidden = true;
      }
    });

    if (btnToggleQuickCli && quickCliBox) {
      btnToggleQuickCli.onclick = () => {
        if (quickCliBox.hidden) abrirFormClienteRapido(cliSearchInput.value);
        else quickCliBox.hidden = true;
      };
      $('#btn-cancel-quick-cli').onclick = () => {
        quickCliBox.hidden = true;
      };
      $('#btn-save-quick-cli').onclick = async () => {
        const qcErr = $('#qc-err');
        qcErr.style.display = 'none';
        const nombre = $('#qc-nombre').value.trim();
        const apellidos = $('#qc-apellidos').value.trim();
        const tipo_documento = $('#qc-tipo-doc').value;
        const numero_documento = $('#qc-doc').value.trim();
        const telefono = $('#qc-tel').value.trim() || null;
        const direccion = $('#qc-dir').value.trim() || null;

        if (!nombre || !apellidos || !numero_documento) {
          qcErr.textContent = 'Nombre, apellidos y número de documento son obligatorios.';
          qcErr.style.display = 'block';
          return;
        }

        const btnSave = $('#btn-save-quick-cli');
        btnSave.disabled = true;
        try {
          const res = await ErpApi.post('/clientes', {
            nombre,
            apellidos,
            tipo_documento,
            numero_documento,
            telefono,
            direccion
          });
          const nuevo = res.data;
          clientes.push(nuevo);
          seleccionarCliente(nuevo);
          $('#qc-nombre').value = '';
          $('#qc-apellidos').value = '';
          $('#qc-doc').value = '';
          $('#qc-tel').value = '';
          $('#qc-dir').value = '';
          quickCliBox.hidden = true;
          toast(`Cliente "${nuevo.nombre} ${nuevo.apellidos}" creado y seleccionado.`);
        } catch (err) {
          qcErr.textContent = err.message;
          qcErr.style.display = 'block';
        } finally {
          btnSave.disabled = false;
        }
      };
    }

    selOrigen.onchange = () => {
      if (items.length) {
        items.length = 0;
        toast('Se limpiaron los productos al cambiar de sede.');
      }
      cerrarSerialPanel();
      montarBuscadorSede();
      renderItems();
    };

    selTipoPago.onchange = () => {
      actualizarTotales();
      if (selTipoPago.value === 'credito' && !clienteSeleccionado) {
        if (!clientes.length && quickCliBox) quickCliBox.hidden = false;
        else cliSearchInput.focus();
      }
    };

    inpDesc.oninput = () => {
      montoManual = false;
      actualizarTotales();
    };
    inpImp.oninput = () => {
      montoManual = false;
      actualizarTotales();
    };
    selMoneda.onchange = () => {
      const m = selMoneda.value;
      const sug = ErpMoneda.tasaSugerida(m, ultimasTasas);
      inpTasa.value = sug ? formatearNumeroInput(sug) : '';
      montoManual = false;
      actualizarTotales();
      if (m !== 'USD' && !sug) inpTasa.focus();
    };
    inpTasa.oninput = () => {
      montoManual = false;
      actualizarTotales();
    };
    selMetodo.onchange = () => {
      if (selMetodo.value !== 'efectivo') montoManual = false;
      actualizarTotales();
    };
    inpMonto.oninput = () => {
      montoManual = true;
      actualizarTotales();
    };
    chkCredAbono.onchange = () => {
      actualizarTotales();
      if (chkCredAbono.checked) inpCredMonto.focus();
    };
    selCredMoneda.onchange = () => {
      const m = selCredMoneda.value;
      const sug = ErpMoneda.tasaSugerida(m, ultimasTasas);
      inpCredTasa.value = m === 'USD' ? '1' : sug ? formatearNumeroInput(sug) : '';
      actualizarTotales();
      if (m !== 'USD' && !sug) inpCredTasa.focus();
    };
    inpCredTasa.oninput = actualizarTotales;
    inpCredMonto.oninput = actualizarTotales;

    actualizarTotales();

    // Envío final (solo desde paso 3)
    $('#form-venta-pos').onsubmit = async (e) => {
      e.preventDefault();
      if (currentStep < 3) {
        irAPaso(currentStep + 1);
        return;
      }
      mostrarError('');

      if (!items.length) return mostrarError('Selecciona al menos un producto.');

      const tipo_pago = selTipoPago.value;
      const fk_cliente = clienteSeleccionado ? Number(clienteSeleccionado.id_cliente) : null;
      if (tipo_pago === 'credito' && !fk_cliente) {
        return mostrarError('Las ventas a crédito requieren seleccionar o crear un cliente.');
      }

      const { desc, imp, total } = calcularTotal();
      const payload = {
        fk_ubicacion_origen: ubicFija || selOrigen.value,
        fk_cliente,
        tipo_pago,
        moneda_base: 'USD',
        descuento: desc,
        impuesto: imp,
        detalles: items.map(({ fk_variante, cantidad, precio_unitario_base, serial }) => ({
          fk_variante,
          cantidad,
          precio_unitario_base,
          serial
        }))
      };

      if (tipo_pago === 'contado') {
        const moneda = selMoneda.value;
        const tasa = moneda === 'USD' ? 1 : parseNumero(inpTasa.value);
        if (!Number.isFinite(tasa) || tasa <= 0) {
          return mostrarError(`Ingresa la tasa de cambio (unidades de ${moneda} por 1 USD).`);
        }
        const totalConvertido = ErpMoneda.desdeBase(total, moneda, tasa);
        const entregado = parseNumero(inpMonto.value);
        if (selMetodo.value === 'efectivo' && entregado + 0.01 < totalConvertido) {
          return mostrarError(`El monto entregado no cubre el total de ${money(totalConvertido, moneda)}.`);
        }
        payload.pago = {
          moneda,
          metodo_pago: selMetodo.value,
          tasa_cambio: tasa,
          monto_recibido: totalConvertido,
          referencia: $('#vp-ref').value.trim() || null
        };
      } else if (chkCredAbono.checked) {
        const moneda = selCredMoneda.value;
        const tasa = moneda === 'USD' ? 1 : parseNumero(inpCredTasa.value);
        const montoAbono = parseNumero(inpCredMonto.value);
        if (!Number.isFinite(tasa) || tasa <= 0) {
          return mostrarError(`Ingresa la tasa de cambio (unidades de ${moneda} por 1 USD) para el abono inicial.`);
        }
        if (!Number.isFinite(montoAbono) || montoAbono <= 0) {
          return mostrarError('Ingresa el monto del abono inicial (o desmarca la opción si no hay inicial).');
        }
        const abonoUsd = ErpMoneda.aBase(montoAbono, moneda, tasa);
        if (abonoUsd > total + 0.01) {
          return mostrarError(`El abono inicial (${money(abonoUsd, 'USD')}) no puede superar el total de la venta.`);
        }
        payload.pago = {
          moneda,
          metodo_pago: selCredMetodo.value,
          tasa_cambio: tasa,
          monto_recibido: montoAbono,
          referencia: $('#vc-ref').value.trim() || null,
          notas: 'Abono inicial de venta a crédito'
        };
      }

      btnConfirm.disabled = true;
      try {
        await ErpApi.post('/ventas', payload);
        liveSearch?.destroy();
        closeModal();
        toast('Venta registrada y facturada correctamente.');
        await renderCurrentPage();
      } catch (err) {
        mostrarError(err.message);
      } finally {
        btnConfirm.disabled = false;
      }
    };

    const modalEl = $('#modal');
    const onClose = () => {
      liveSearch?.destroy();
      modalEl.removeEventListener('close', onClose);
    };
    modalEl.addEventListener('close', onClose);
  }

  return {
    render,
    abrirModalNuevaVenta
  };
})();
