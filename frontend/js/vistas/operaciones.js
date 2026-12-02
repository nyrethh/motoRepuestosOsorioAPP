/* Vistas de Operaciones: Dashboard, Ventas/POS, Compras y Traslados */
globalThis.VistasOperaciones = (function () {
  // ====================== DASHBOARD ======================
  async function renderDashboard(main) {
    const res = await ErpApi.get('/dashboard/resumen');
    const d = res.data;
    const moneda = d.moneda_base || 'USD';
    const totalMotos = (d.stock_por_ubicacion || []).reduce((a, u) => a + Number(u.motos_disponibles || 0), 0);

    main.innerHTML = `
      <div class="stats">
        <div class="stat">
          <div class="label">Ventas del mes</div>
          <div class="value">${money(d.ventas.ventas_mes_monto, moneda)}</div>
          <div class="caption">${num(d.ventas.ventas_mes_cantidad)} ventas · Hoy: ${money(d.ventas.ventas_dia_monto, moneda)}</div>
        </div>
        <div class="stat">
          <div class="label">Cuentas por cobrar</div>
          <div class="value">${money(d.cxc.saldo_pendiente, moneda)}</div>
          <div class="caption">${num(d.cxc.facturas_pendientes)} factura(s) pendiente(s)</div>
        </div>
        <div class="stat">
          <div class="label">Cuentas por pagar</div>
          <div class="value">${money(d.cxp.saldo_pendiente, moneda)}</div>
          <div class="caption">${num(d.cxp.compras_pendientes)} compra(s) pendiente(s)</div>
        </div>
        <div class="stat">
          <div class="label">Motos disponibles</div>
          <div class="value">${num(totalMotos)}</div>
          <div class="caption">Pendientes sin serial: <strong>${num(d.unidades_pendientes_identificar)}</strong> · Stock bajo: <strong>${num(d.cantidad_stock_bajo)}</strong></div>
        </div>
      </div>

      <div class="grid-2" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px;margin-top:16px">
        <section class="panel">
          <h3>Motos en stock por ubicación</h3>
          <table data-mobile-ready>
            <thead><tr><th>Ubicación</th><th>Motos disp.</th><th>Sin serial</th><th>Stock total</th></tr></thead>
            <tbody>
              ${(d.stock_por_ubicacion || []).map(u => `
                <tr>
                  <td data-label="Ubicación"><strong>${esc(u.nombre)}</strong></td>
                  <td data-label="Motos disp.">${num(u.motos_disponibles)}</td>
                  <td data-label="Sin serial">${u.motos_pendientes_serial > 0 ? `<span class="badge-warn">${num(u.motos_pendientes_serial)}</span>` : '0'}</td>
                  <td data-label="Stock total">${num(u.stock_total_unidades)}</td>
                </tr>`).join('') || '<tr><td colspan="4" class="empty">Sin ubicaciones registradas.</td></tr>'}
            </tbody>
          </table>
        </section>

        <section class="panel">
          <h3>Top 5 más vendidos del mes</h3>
          <table data-mobile-ready>
            <thead><tr><th>Producto</th><th>Tipo</th><th>Unidades</th><th>Monto</th></tr></thead>
            <tbody>
              ${(d.top_productos_mes || []).map(p => `
                <tr>
                  <td data-label="Producto"><strong>${esc(p.producto_nombre)}</strong><br><small>${esc(p.codigo)}</small></td>
                  <td data-label="Tipo">${p.requiere_serial ? 'Moto' : 'Accesorio'}</td>
                  <td data-label="Unidades">${num(p.unidades_vendidas)}</td>
                  <td data-label="Monto">${money(p.monto_total_base, moneda)}</td>
                </tr>`).join('') || '<tr><td colspan="4" class="empty">Sin ventas en el mes actual.</td></tr>'}
            </tbody>
          </table>
        </section>
      </div>

      <div class="grid-2" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px;margin-top:16px">
        <section class="panel">
          <h3>Últimas 5 ventas</h3>
          <table data-mobile-ready>
            <thead><tr><th>N° Venta</th><th>Cliente</th><th>Ubicación</th><th>Total</th><th>Estado</th></tr></thead>
            <tbody>
              ${(d.ultimas_ventas || []).map(v => `
                <tr>
                  <td data-label="N° Venta"><strong>${esc(v.numero_venta)}</strong><br><small>${date(v.fecha)}</small></td>
                  <td data-label="Cliente">${esc(v.cliente_nombre)}</td>
                  <td data-label="Ubicación">${esc(v.ubicacion_nombre)}</td>
                  <td data-label="Total">${money(v.total_base, moneda)}</td>
                  <td data-label="Estado"><span class="${v.estado_venta === 'completada' ? 'badge-ok' : 'badge-err'}">${esc(v.estado_venta)}</span></td>
                </tr>`).join('') || '<tr><td colspan="5" class="empty">Sin ventas registradas.</td></tr>'}
            </tbody>
          </table>
        </section>

        <section class="panel">
          <h3>Alertas de stock bajo</h3>
          <table data-mobile-ready>
            <thead><tr><th>Producto / Variante</th><th>Stock</th><th>Mínimo</th></tr></thead>
            <tbody>
              ${(d.variantes_stock_bajo || []).slice(0, 8).map(v => `
                <tr>
                  <td data-label="Variante"><strong>${esc(v.producto_nombre)}</strong><br><small>${esc([v.cilindrada, v.color, v.anio_modelo].filter(Boolean).join(' · '))}</small></td>
                  <td data-label="Stock"><span class="badge-warn">${num(v.stock_total)}</span></td>
                  <td data-label="Mínimo">${num(v.stock_minimo)}</td>
                </tr>`).join('') || '<tr><td colspan="3" class="empty">Sin variantes con stock bajo.</td></tr>'}
            </tbody>
          </table>
        </section>
      </div>
    `;
  }

  // ====================== VENTAS / POS ======================
  async function renderVentas(main) {
    const [ventasRes, ubicRes] = await Promise.all([
      ErpApi.get('/ventas'),
      ErpApi.get('/ubicaciones')
    ]);
    const ventas = ventasRes.data || [];
    const ubicaciones = ubicRes.data || [];
    const puedeCrear = tienePermiso('ventas.crear');
    const puedeAnular = tienePermiso('ventas.anular');

    main.innerHTML = `
      <section class="panel">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px">
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <input type="search" id="filtro-ventas-q" placeholder="Buscar N° venta, factura o cliente…" style="width:240px">
            <select id="filtro-ventas-ubi" style="width:180px">
              <option value="">Todas las sedes</option>
              ${ubicaciones.map(u => `<option value="${esc(u.id_ubicacion)}">${esc(u.nombre)}</option>`).join('')}
            </select>
            <button type="button" class="secondary" id="btn-filtrar-ventas">Filtrar</button>
            <button type="button" class="secondary" id="btn-csv-ventas">Exportar CSV</button>
          </div>
          ${puedeCrear ? `<button type="button" class="button" id="btn-nueva-venta">+ Nueva venta (POS)</button>` : ''}
        </div>
        <table data-mobile-ready>
          <thead>
            <tr><th>N° Venta / Factura</th><th>Fecha</th><th>Cliente</th><th>Ubicación</th><th>Pago</th><th>Total</th><th>Saldo</th><th>Estado</th><th>Acciones</th></tr>
          </thead>
          <tbody id="tbody-ventas"></tbody>
        </table>
      </section>
    `;

    const pintar = (lista) => {
      const tb = $('#tbody-ventas');
      tb.innerHTML = lista.map(v => `
        <tr>
          <td data-label="Venta"><strong>${esc(v.numero_venta)}</strong><br><small>${esc(v.numero_factura || '—')}</small></td>
          <td data-label="Fecha">${date(v.fecha)}</td>
          <td data-label="Cliente">${esc(v.cliente_nombre || 'Cliente general')}</td>
          <td data-label="Ubicación">${esc(v.ubicacion_nombre)}</td>
          <td data-label="Pago">${esc(v.tipo_pago)}</td>
          <td data-label="Total">${money(v.total_base, v.moneda_base)}</td>
          <td data-label="Saldo">${money(v.saldo_base, v.moneda_base)}</td>
          <td data-label="Estado"><span class="${v.estado_venta === 'completada' ? 'badge-ok' : 'badge-err'}">${esc(v.estado_venta)}</span></td>
          <td data-label="Acciones" style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="secondary" data-ver-venta="${v.id_venta}">Ver</button>
            ${puedeAnular && v.estado_venta === 'completada' ? `<button type="button" class="secondary" data-anular-venta="${v.id_venta}" data-num="${esc(v.numero_venta)}">Anular</button>` : ''}
          </td>
        </tr>`).join('') || '<tr><td colspan="9" class="empty">No hay ventas registradas.</td></tr>';

      tb.querySelectorAll('[data-ver-venta]').forEach(b => {
        b.onclick = () => abrirDetalleVenta(b.dataset.verVenta);
      });
      tb.querySelectorAll('[data-anular-venta]').forEach(b => {
        b.onclick = async () => {
          const okConf = confirm(
            `¿Deseas anular comercialmente la venta ${b.dataset.num}?\n\nIMPORTANTE: La anulación no repone inventario; gestione la reposición mediante compra o ajuste operativo.`
          );
          if (!okConf) return;
          try {
            await ErpApi.post(`/ventas/${b.dataset.anularVenta}/anular`, {});
            toast('Venta anulada comercialmente.');
            await renderCurrentPage();
          } catch (e) { toast(e.message, true); }
        };
      });
    };

    pintar(ventas);

    $('#btn-filtrar-ventas').onclick = async () => {
      const q = $('#filtro-ventas-q').value.trim();
      const ubi = $('#filtro-ventas-ubi').value;
      const qs = new URLSearchParams();
      if (q) qs.set('busqueda', q);
      if (ubi) qs.set('ubicacion', ubi);
      const r = await ErpApi.get('/ventas?' + qs.toString());
      pintar(r.data || []);
    };
    $('#btn-csv-ventas').onclick = () => exportCSV('ventas.csv', ['N° Venta', 'Factura', 'Fecha', 'Cliente', 'Ubicación', 'Tipo Pago', 'Total', 'Estado'], ventas.map(v => [v.numero_venta, v.numero_factura, v.fecha, v.cliente_nombre || 'General', v.ubicacion_nombre, v.tipo_pago, v.total_base, v.estado_venta]));

    if (puedeCrear) {
      $('#btn-nueva-venta').onclick = () => abrirModalNuevaVenta(ubicaciones);
    }
  }

  async function abrirDetalleVenta(idVenta) {
    const res = await ErpApi.get(`/ventas/${idVenta}`);
    const v = res.data;
    openModal(`
      <h2>Venta ${esc(v.numero_venta)} · Factura ${esc(v.numero_factura || '—')}</h2>
      <p class="caption">${date(v.fecha)} · Sede: <strong>${esc(v.ubicacion_nombre)}</strong> · Cliente: <strong>${esc(v.cliente_nombre || 'General')}</strong> · Tipo: <strong>${esc(v.tipo_pago)}</strong></p>
      <h4>Líneas vendidas</h4>
      <table>
        <thead><tr><th>Producto / Variante</th><th>Serial</th><th>Cant.</th><th>P. Unit.</th><th>Subtotal</th></tr></thead>
        <tbody>
          ${(v.detalles || []).map(d => `
            <tr>
              <td>${esc(d.producto_nombre)} <small>${esc([d.cilindrada, d.color, d.anio_modelo].filter(Boolean).join(' · '))}</small></td>
              <td class="codigo">${esc(d.serial || '—')}</td>
              <td>${num(d.cantidad)}</td>
              <td>${money(d.precio_unitario_base, v.moneda_base)}</td>
              <td>${money(d.subtotal_base, v.moneda_base)}</td>
            </tr>`).join('')}
        </tbody>
      </table>
      <p style="margin-top:10px"><strong>Subtotal:</strong> ${money(v.subtotal, v.moneda_base)} · <strong>Descuento:</strong> ${money(v.descuento, v.moneda_base)} · <strong>Impuesto:</strong> ${money(v.impuesto, v.moneda_base)} · <strong>Total:</strong> ${money(v.total_base, v.moneda_base)} · <strong>Saldo:</strong> ${money(v.saldo_base, v.moneda_base)}</p>
      <h4>Pagos aplicados</h4>
      <table>
        <thead><tr><th>Fecha</th><th>Moneda</th><th>Método</th><th>Recibido</th><th>Tasa</th><th>Base</th><th>Ref.</th></tr></thead>
        <tbody>
          ${(v.pagos || []).map(p => `
            <tr>
              <td>${date(p.fecha_pago)}</td>
              <td>${esc(p.moneda)}</td>
              <td>${esc(p.metodo_pago)}</td>
              <td>${money(p.monto_recibido, p.moneda)}</td>
              <td>${Number(p.tasa_cambio).toFixed(4)}</td>
              <td>${money(p.monto_base, v.moneda_base)}</td>
              <td>${esc(p.referencia || '—')}</td>
            </tr>`).join('') || '<tr><td colspan="7" class="empty">Sin pagos registrados aún.</td></tr>'}
        </tbody>
      </table>
    `);
  }

  async function abrirModalNuevaVenta(ubicaciones) {
    const [varRes, cliRes] = await Promise.all([
      ErpApi.get('/variantes?estado=A'),
      ErpApi.get('/clientes?estado=A').catch(() => ({ data: [] }))
    ]);
    const variantes = varRes.data || [];
    const clientes = cliRes.data || [];
    const ubicFija = S.user.fk_ubicacion;
    const ubicInicial = ubicFija || ubicaciones[0]?.id_ubicacion || '';
    const carrito = [];
    let pickerActual = null;

    openModal(`
      <h2>Nueva Venta (POS)</h2>
      <form id="form-venta" style="display:grid;gap:12px">
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px">
          <label>Ubicación de origen
            <select name="fk_ubicacion_origen" id="v-origen" ${ubicFija ? 'disabled' : ''}>
              ${ubicaciones.map(u => `<option value="${esc(u.id_ubicacion)}" ${u.id_ubicacion === ubicInicial ? 'selected' : ''}>${esc(u.nombre)}</option>`).join('')}
            </select>
          </label>
          <label>Cliente
            <select name="fk_cliente" id="v-cliente">
              <option value="">-- Cliente general (solo contado) --</option>
              ${clientes.map(c => `<option value="${c.id_cliente}">${esc(c.nombre + ' ' + c.apellidos)} (${esc(c.numero_documento)})</option>`).join('')}
            </select>
          </label>
          <label>Tipo de pago
            <select name="tipo_pago" id="v-tipo-pago">
              <option value="contado">Contado</option>
              <option value="credito">Crédito (CxC)</option>
            </select>
          </label>
        </div>

        <fieldset style="border:1px solid var(--line);border-radius:10px;padding:12px">
          <legend><strong>Agregar producto / moto</strong></legend>
          <div style="display:grid;grid-template-columns:2fr 1fr;gap:10px">
            <label>Variante
              <select id="v-variante">
                <option value="">Seleccione…</option>
                ${variantes.map(v => `<option value="${v.id_variante}" data-serial="${v.requiere_serial}" data-precio="${v.precio_venta_base}">${esc(v.producto_nombre)} · ${esc([v.cilindrada, v.color, v.anio_modelo].filter(Boolean).join(' / ') || 'Única')} (${v.requiere_serial ? 'Moto' : 'Accesorio'})</option>`).join('')}
              </select>
            </label>
            <label>Precio unitario (USD)
              <input type="number" step="0.01" min="0" id="v-precio" value="0">
            </label>
          </div>
          <div id="v-selector-linea" style="margin-top:10px"></div>
          <button type="button" class="secondary" id="btn-agregar-linea-venta" style="margin-top:10px">+ Añadir al carrito</button>
        </fieldset>

        <div>
          <h4>Carrito de venta</h4>
          <table>
            <thead><tr><th>Variante</th><th>Serial</th><th>Cant.</th><th>Precio</th><th>Subtotal</th><th></th></tr></thead>
            <tbody id="v-carrito-body"><tr><td colspan="6" class="empty">Agrega al menos un producto.</td></tr></tbody>
          </table>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px">
          <label>Descuento (USD)<input type="number" step="0.01" min="0" name="descuento" id="v-desc" value="0"></label>
          <label>Impuesto (USD)<input type="number" step="0.01" min="0" name="impuesto" id="v-imp" value="0"></label>
          <div style="align-self:end;font-size:16px"><strong>Total: <span id="v-total-lbl">USD 0,00</span></strong></div>
        </div>

        <div id="v-pago-box" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;padding:10px;background:#fafbf8;border:1px solid var(--line);border-radius:8px">
          <label>Moneda pago
            <select id="vp-moneda">
              <option value="USD">USD</option><option value="VES">VES</option><option value="COP">COP</option><option value="USDT">USDT</option>
            </select>
          </label>
          <label>Método de pago
            <select id="vp-metodo">
              <option value="efectivo">Efectivo</option><option value="zelle">Zelle</option><option value="pago_movil">Pago móvil</option>
              <option value="transferencia_ves">Transferencia VES</option><option value="bancolombia">Bancolombia</option>
              <option value="nequi">Nequi</option><option value="binance_usdt">Binance USDT</option><option value="tarjeta">Tarjeta</option>
            </select>
          </label>
          <label>Tasa de cambio<input type="number" step="0.0001" min="0.0001" id="vp-tasa" value="1"></label>
          <label>Referencia<input type="text" id="vp-ref" placeholder="Obligatoria en electrónicos"></label>
        </div>

        <div class="error" id="v-error" style="display:none"></div>
        <button type="submit" class="button">Confirmar venta y facturar</button>
      </form>
    `);

    const selVariante = $('#v-variante');
    const selOrigen = $('#v-origen');
    const inpPrecio = $('#v-precio');
    const contSelector = $('#v-selector-linea');
    let serialesElegidos = [];

    const recalcular = () => {
      const sub = carrito.reduce((a, l) => a + l.subtotal_base, 0);
      const desc = Number($('#v-desc').value || 0);
      const imp = Number($('#v-imp').value || 0);
      const total = Math.max(0, sub + imp - desc);
      $('#v-total-lbl').textContent = money(total);
      $('#v-pago-box').style.display = $('#v-tipo-pago').value === 'contado' ? 'grid' : 'none';
      const tb = $('#v-carrito-body');
      tb.innerHTML = carrito.map((l, idx) => `
        <tr>
          <td>${esc(l.etiqueta)}</td>
          <td class="codigo">${esc(l.serial || '—')}</td>
          <td>${num(l.cantidad)}</td>
          <td>${money(l.precio_unitario_base)}</td>
          <td>${money(l.subtotal_base)}</td>
          <td><button type="button" class="secondary" data-rm="${idx}">Quitar</button></td>
        </tr>`).join('') || '<tr><td colspan="6" class="empty">Agrega al menos un producto.</td></tr>';
      tb.querySelectorAll('[data-rm]').forEach(b => {
        b.onclick = () => { carrito.splice(Number(b.dataset.rm), 1); recalcular(); };
      });
    };

    const cargarSelectorVariante = async () => {
      pickerActual?.destroy();
      pickerActual = null;
      serialesElegidos = [];
      contSelector.innerHTML = '';
      const idVar = Number(selVariante.value);
      if (!idVar) return;
      const v = variantes.find(x => x.id_variante === idVar);
      inpPrecio.value = Number(v.precio_venta_base || 0);
      const origen = ubicFija || selOrigen.value;
      if (v.requiere_serial) {
        const uRes = await ErpApi.get(`/inventario/unidades?ubicacion=${encodeURIComponent(origen)}&fk_variante=${idVar}&vendida=false`);
        const disponibles = (uRes.data || []).filter(u => u.serial);
        pickerActual = NexoSerialPicker.mount(contSelector, {
          units: disponibles.map(u => ({ serial: u.serial, code: v.fk_producto })),
          productName: () => v.producto_nombre,
          onChange: (list) => { serialesElegidos = list; }
        });
      } else {
        const stockDisp = Number(v.stock_por_ubicacion?.[origen] || 0);
        contSelector.innerHTML = `<label>Cantidad (disponible en sede: <strong>${num(stockDisp)}</strong>)<input type="number" id="v-cant-acc" min="1" value="1"></label>`;
      }
    };

    selVariante.onchange = cargarSelectorVariante;
    selOrigen.onchange = () => { carrito.length = 0; recalcular(); cargarSelectorVariante(); };
    $('#v-desc').oninput = recalcular;
    $('#v-imp').oninput = recalcular;
    $('#v-tipo-pago').onchange = recalcular;

    $('#btn-agregar-linea-venta').onclick = () => {
      const idVar = Number(selVariante.value);
      if (!idVar) return toast('Seleccione una variante.', true);
      const v = variantes.find(x => x.id_variante === idVar);
      const precio = Number(inpPrecio.value || 0);
      const etiqueta = `${v.producto_nombre} (${[v.cilindrada, v.color, v.anio_modelo].filter(Boolean).join('/') || 'Única'})`;
      if (v.requiere_serial) {
        if (!serialesElegidos.length) return toast('Seleccione al menos un serial disponible.', true);
        for (const s of serialesElegidos) {
          if (carrito.some(c => c.serial === s)) continue;
          carrito.push({ fk_variante: idVar, cantidad: 1, precio_unitario_base: precio, subtotal_base: precio, serial: s, etiqueta });
        }
        pickerActual?.reset?.();
        serialesElegidos = [];
      } else {
        const cant = parseInt($('#v-cant-acc')?.value || '1', 10);
        if (!cant || cant <= 0) return toast('Cantidad inválida.', true);
        carrito.push({ fk_variante: idVar, cantidad: cant, precio_unitario_base: precio, subtotal_base: cant * precio, serial: null, etiqueta });
      }
      recalcular();
    };

    $('#form-venta').onsubmit = async (e) => {
      e.preventDefault();
      const errBox = $('#v-error');
      errBox.style.display = 'none';
      const btn = e.target.querySelector('button[type="submit"]');
      if (!carrito.length) { errBox.textContent = 'Agregue al menos una línea.'; errBox.style.display = 'block'; return; }

      const tipo_pago = $('#v-tipo-pago').value;
      const sub = carrito.reduce((a, l) => a + l.subtotal_base, 0);
      const desc = Number($('#v-desc').value || 0);
      const imp = Number($('#v-imp').value || 0);
      const total = Math.max(0, sub + imp - desc);

      const payload = {
        fk_ubicacion_origen: ubicFija || selOrigen.value,
        fk_cliente: $('#v-cliente').value ? Number($('#v-cliente').value) : null,
        tipo_pago,
        descuento: desc,
        impuesto: imp,
        detalles: carrito.map(({ fk_variante, cantidad, precio_unitario_base, serial }) => ({ fk_variante, cantidad, precio_unitario_base, serial }))
      };

      if (tipo_pago === 'contado') {
        const moneda = $('#vp-moneda').value;
        const tasa = moneda === 'USD' ? 1 : Number($('#vp-tasa').value || 1);
        payload.pago = {
          moneda,
          metodo_pago: $('#vp-metodo').value,
          tasa_cambio: tasa,
          monto_recibido: Number((total * tasa).toFixed(2)),
          referencia: $('#vp-ref').value.trim() || null
        };
      }

      btn.disabled = true;
      try {
        await ErpApi.post('/ventas', payload);
        pickerActual?.destroy();
        closeModal();
        toast('Venta registrada y facturada correctamente.');
        await renderCurrentPage();
      } catch (err) {
        errBox.textContent = err.message;
        errBox.style.display = 'block';
      } finally {
        btn.disabled = false;
      }
    };
  }

  // ====================== COMPRAS ======================
  async function renderCompras(main) {
    const [comprasRes, ubicRes] = await Promise.all([
      ErpApi.get('/compras'),
      ErpApi.get('/ubicaciones')
    ]);
    const compras = comprasRes.data || [];
    const ubicaciones = ubicRes.data || [];
    const puedeCrear = tienePermiso('compras.crear');
    const puedeAnular = tienePermiso('compras.anular');

    main.innerHTML = `
      <section class="panel">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px">
          <button type="button" class="secondary" id="btn-csv-compras">Exportar CSV</button>
          ${puedeCrear ? `<button type="button" class="button" id="btn-nueva-compra">+ Registrar compra</button>` : ''}
        </div>
        <table data-mobile-ready>
          <thead><tr><th>N° Compra</th><th>Fecha</th><th>Proveedor</th><th>Destino</th><th>Pago</th><th>Total</th><th>Saldo</th><th>Estado</th><th>Acciones</th></tr></thead>
          <tbody id="tbody-compras">
            ${compras.map(c => `
              <tr>
                <td data-label="Compra"><strong>${esc(c.numero_compra)}</strong></td>
                <td data-label="Fecha">${date(c.fecha)}</td>
                <td data-label="Proveedor">${esc(c.proveedor_nombre)}</td>
                <td data-label="Destino">${esc(c.ubicacion_nombre)}</td>
                <td data-label="Pago">${esc(c.tipo_pago)}</td>
                <td data-label="Total">${money(c.total_base)}</td>
                <td data-label="Saldo">${money(c.saldo_base)}</td>
                <td data-label="Estado"><span class="${c.estado_compra === 'completada' ? 'badge-ok' : 'badge-err'}">${esc(c.estado_compra)}</span></td>
                <td data-label="Acciones" style="display:flex;gap:6px">
                  <button type="button" class="secondary" data-ver-compra="${c.id_compra}">Ver</button>
                  ${puedeAnular && c.estado_compra === 'completada' ? `<button type="button" class="secondary" data-anular-compra="${c.id_compra}" data-num="${esc(c.numero_compra)}">Anular</button>` : ''}
                </td>
              </tr>`).join('') || '<tr><td colspan="9" class="empty">No hay compras registradas.</td></tr>'}
          </tbody>
        </table>
      </section>
    `;

    $('#btn-csv-compras').onclick = () => exportCSV('compras.csv', ['N° Compra', 'Fecha', 'Proveedor', 'Destino', 'Pago', 'Total', 'Estado'], compras.map(c => [c.numero_compra, c.fecha, c.proveedor_nombre, c.ubicacion_nombre, c.tipo_pago, c.total_base, c.estado_compra]));

    main.querySelectorAll('[data-ver-compra]').forEach(b => {
      b.onclick = async () => {
        const r = await ErpApi.get(`/compras/${b.dataset.verCompra}`);
        const c = r.data;
        openModal(`
          <h2>Compra ${esc(c.numero_compra)}</h2>
          <p class="caption">${date(c.fecha)} · Proveedor: <strong>${esc(c.proveedor_nombre)}</strong> · Destino: <strong>${esc(c.ubicacion_nombre)}</strong></p>
          <table>
            <thead><tr><th>Variante</th><th>Cant.</th><th>Costo</th><th>Subtotal</th><th>Seriales</th></tr></thead>
            <tbody>
              ${(c.detalles || []).map(d => `
                <tr>
                  <td>${esc(d.producto_nombre)} <small>${esc([d.cilindrada, d.color, d.anio_modelo].filter(Boolean).join('/'))}</small></td>
                  <td>${num(d.cantidad)}</td>
                  <td>${money(d.costo_unitario_base)}</td>
                  <td>${money(d.subtotal_base)}</td>
                  <td class="codigo">${esc((d.seriales || []).join(', ') || '—')}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        `);
      };
    });

    main.querySelectorAll('[data-anular-compra]').forEach(b => {
      b.onclick = async () => {
        if (!confirm(`¿Anular comercialmente la compra ${b.dataset.num}?\n\nLa anulación no descuenta stock (kardex inmutable).`)) return;
        try {
          await ErpApi.post(`/compras/${b.dataset.anularCompra}/anular`, {});
          toast('Compra anulada comercialmente.');
          await renderCurrentPage();
        } catch (e) { toast(e.message, true); }
      };
    });

    if (puedeCrear) {
      $('#btn-nueva-compra').onclick = () => abrirModalNuevaCompra(ubicaciones);
    }
  }

  async function abrirModalNuevaCompra(ubicaciones) {
    const [provRes, varRes] = await Promise.all([
      ErpApi.get('/proveedores?estado=A'),
      ErpApi.get('/variantes?estado=A')
    ]);
    const proveedores = provRes.data || [];
    const variantes = varRes.data || [];

    openModal(`
      <h2>Registrar Compra</h2>
      <form id="form-compra" style="display:grid;gap:12px">
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px">
          <label>Proveedor
            <select name="fk_proveedor" required>
              <option value="">Seleccione…</option>
              ${proveedores.map(p => `<option value="${p.id_proveedor}">${esc(p.nombre_o_empresa)}</option>`).join('')}
            </select>
          </label>
          <label>Ubicación destino
            <select name="fk_ubicacion_destino" required>
              ${ubicaciones.map(u => `<option value="${esc(u.id_ubicacion)}">${esc(u.nombre)}</option>`).join('')}
            </select>
          </label>
          <label>Tipo de pago
            <select name="tipo_pago">
              <option value="credito">Crédito (CxP)</option>
              <option value="contado">Contado</option>
            </select>
          </label>
        </div>

        <div style="display:grid;grid-template-columns:2fr 1fr 1fr;gap:10px">
          <label>Variante
            <select id="c-variante" required>
              <option value="">Seleccione…</option>
              ${variantes.map(v => `<option value="${v.id_variante}" data-serial="${v.requiere_serial}" data-costo="${v.precio_compra_base}">${esc(v.producto_nombre)} · ${esc([v.cilindrada, v.color, v.anio_modelo].filter(Boolean).join('/') || 'Única')}</option>`).join('')}
            </select>
          </label>
          <label>Cantidad<input type="number" id="c-cantidad" min="1" max="100" value="1" required></label>
          <label>Costo unit. (USD)<input type="number" id="c-costo" step="0.01" min="0" value="0" required></label>
        </div>

        <div id="c-seriales-box"></div>
        <div class="error" id="c-error" style="display:none"></div>
        <button type="submit" class="button">Guardar compra e ingresar inventario</button>
      </form>
    `);

    const updateSerialFields = () => {
      const opt = $('#c-variante').selectedOptions[0];
      const reqSerial = opt?.dataset.serial === 'true';
      const cant = Math.max(1, Math.min(100, parseInt($('#c-cantidad').value || '1', 10)));
      const box = $('#c-seriales-box');
      if (!reqSerial) { box.innerHTML = ''; return; }
      box.innerHTML = `<p class="caption"><strong>Seriales de las motos recibidas (${cant}):</strong></p>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:8px">
          ${Array.from({ length: cant }, (_, i) => `<input type="text" class="codigo c-serial-inp" placeholder="SERIAL #${i + 1}" required maxlength="80">`).join('')}
        </div>`;
    };

    $('#c-variante').onchange = () => {
      const opt = $('#c-variante').selectedOptions[0];
      if (opt?.dataset.costo) $('#c-costo').value = opt.dataset.costo;
      updateSerialFields();
    };
    $('#c-cantidad').oninput = updateSerialFields;

    $('#form-compra').onsubmit = async (e) => {
      e.preventDefault();
      const errBox = $('#c-error');
      errBox.style.display = 'none';
      const fd = new FormData(e.target);
      const idVar = Number($('#c-variante').value);
      const cantidad = parseInt($('#c-cantidad').value, 10);
      const costo_unitario_base = Number($('#c-costo').value);
      const opt = $('#c-variante').selectedOptions[0];
      const reqSerial = opt?.dataset.serial === 'true';
      const seriales = reqSerial
        ? Array.from(document.querySelectorAll('.c-serial-inp')).map(i => i.value.trim().toUpperCase().replace(/\s+/g, ''))
        : null;

      const btn = e.target.querySelector('button[type="submit"]');
      btn.disabled = true;
      try {
        await ErpApi.post('/compras', {
          fk_proveedor: Number(fd.get('fk_proveedor')),
          fk_ubicacion_destino: fd.get('fk_ubicacion_destino'),
          tipo_pago: fd.get('tipo_pago'),
          detalles: [{ fk_variante: idVar, cantidad, costo_unitario_base, seriales }]
        });
        closeModal();
        toast('Compra registrada. Stock y unidades actualizados automáticamente.');
        await renderCurrentPage();
      } catch (err) {
        errBox.textContent = err.message;
        errBox.style.display = 'block';
      } finally { btn.disabled = false; }
    };
  }

  // ====================== TRASLADOS ======================
  async function renderTraslados(main) {
    const [trasRes, ubicRes] = await Promise.all([
      ErpApi.get('/traslados'),
      ErpApi.get('/ubicaciones')
    ]);
    const traslados = trasRes.data || [];
    const ubicaciones = ubicRes.data || [];
    const puedeCrear = tienePermiso('traslados.crear');

    main.innerHTML = `
      <section class="panel">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px">
          <button type="button" class="secondary" id="btn-csv-traslados">Exportar CSV</button>
          ${puedeCrear ? `<button type="button" class="button" id="btn-nuevo-traslado">+ Registrar traslado</button>` : ''}
        </div>
        <table data-mobile-ready>
          <thead><tr><th>Fecha</th><th>Producto / Variante</th><th>Origen → Destino</th><th>Cant.</th><th>Seriales</th><th>Nota</th><th>Actor</th></tr></thead>
          <tbody>
            ${traslados.map(t => `
              <tr>
                <td data-label="Fecha">${date(t.fecha)}</td>
                <td data-label="Producto"><strong>${esc(t.producto_nombre)}</strong><br><small>${esc([t.cilindrada, t.color, t.anio_modelo].filter(Boolean).join(' · '))}</small></td>
                <td data-label="Ruta">${esc(t.origen_nombre || t.origen)} → <strong>${esc(t.destino_nombre || t.destino)}</strong></td>
                <td data-label="Cant.">${num(t.cantidad)}</td>
                <td data-label="Seriales" class="codigo">${esc((t.seriales || []).join(', ') || '—')}</td>
                <td data-label="Nota">${esc(t.nota)}</td>
                <td data-label="Actor">${esc(t.actor)}</td>
              </tr>`).join('') || '<tr><td colspan="7" class="empty">No hay traslados registrados.</td></tr>'}
          </tbody>
        </table>
      </section>
    `;

    $('#btn-csv-traslados').onclick = () => exportCSV('traslados.csv', ['Fecha', 'Producto', 'Origen', 'Destino', 'Cantidad', 'Seriales', 'Nota', 'Actor'], traslados.map(t => [t.fecha, t.producto_nombre, t.origen, t.destino, t.cantidad, (t.seriales || []).join(' '), t.nota, t.actor]));
    if (puedeCrear) {
      $('#btn-nuevo-traslado').onclick = () => abrirModalNuevoTraslado(ubicaciones);
    }
  }

  async function abrirModalNuevoTraslado(ubicaciones) {
    const varRes = await ErpApi.get('/variantes?estado=A');
    const variantes = varRes.data || [];
    let picker = null;
    let serialesElegidos = [];

    openModal(`
      <h2>Registrar Traslado entre Ubicaciones</h2>
      <form id="form-traslado" style="display:grid;gap:12px">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          <label>Origen
            <select id="t-origen" required>
              ${ubicaciones.map(u => `<option value="${esc(u.id_ubicacion)}" ${u.id_ubicacion === (S.user.fk_ubicacion || 'Deposito Principal') ? 'selected' : ''}>${esc(u.nombre)}</option>`).join('')}
            </select>
          </label>
          <label>Destino
            <select id="t-destino" required>
              ${ubicaciones.map((u, idx) => `<option value="${esc(u.id_ubicacion)}" ${idx === 1 ? 'selected' : ''}>${esc(u.nombre)}</option>`).join('')}
            </select>
          </label>
        </div>
        <label>Producto / Variante
          <select id="t-variante" required>
            <option value="">Seleccione…</option>
            ${variantes.map(v => `<option value="${v.id_variante}" data-serial="${v.requiere_serial}">${esc(v.producto_nombre)} · ${esc([v.cilindrada, v.color, v.anio_modelo].filter(Boolean).join('/') || 'Única')}</option>`).join('')}
          </select>
        </label>
        <div id="t-selector-box"></div>
        <label>Motivo / Nota (obligatoria)<input type="text" id="t-nota" required maxlength="255" placeholder="Ej: Reposición de inventario a sucursal"></label>
        <div class="error" id="t-error" style="display:none"></div>
        <button type="submit" class="button">Confirmar traslado</button>
      </form>
    `);

    const cargarDisponibles = async () => {
      picker?.destroy();
      picker = null;
      serialesElegidos = [];
      const box = $('#t-selector-box');
      box.innerHTML = '';
      const idVar = Number($('#t-variante').value);
      if (!idVar) return;
      const v = variantes.find(x => x.id_variante === idVar);
      const origen = $('#t-origen').value;
      if (v.requiere_serial) {
        const uRes = await ErpApi.get(`/inventario/unidades?ubicacion=${encodeURIComponent(origen)}&fk_variante=${idVar}&vendida=false`);
        const unidades = (uRes.data || []).filter(u => u.serial);
        picker = NexoSerialPicker.mount(box, {
          units: unidades.map(u => ({ serial: u.serial, code: v.fk_producto })),
          productName: () => v.producto_nombre,
          onChange: (l) => { serialesElegidos = l; }
        });
      } else {
        const disp = Number(v.stock_por_ubicacion?.[origen] || 0);
        box.innerHTML = `<label>Cantidad a trasladar (disponible en origen: <strong>${num(disp)}</strong>)<input type="number" id="t-cant" min="1" value="1" required></label>`;
      }
    };

    $('#t-variante').onchange = cargarDisponibles;
    $('#t-origen').onchange = cargarDisponibles;

    $('#form-traslado').onsubmit = async (e) => {
      e.preventDefault();
      const errBox = $('#t-error');
      errBox.style.display = 'none';
      const idVar = Number($('#t-variante').value);
      const v = variantes.find(x => x.id_variante === idVar);
      const payload = {
        origen: $('#t-origen').value,
        destino: $('#t-destino').value,
        fk_variante: idVar,
        nota: $('#t-nota').value.trim(),
        seriales: v.requiere_serial ? serialesElegidos : null,
        cantidad: v.requiere_serial ? serialesElegidos.length : parseInt($('#t-cant')?.value || '1', 10)
      };

      const btn = e.target.querySelector('button[type="submit"]');
      btn.disabled = true;
      try {
        await ErpApi.post('/traslados', payload);
        picker?.destroy();
        closeModal();
        toast('Traslado registrado. Stock y ubicación de unidades actualizados.');
        await renderCurrentPage();
      } catch (err) {
        errBox.textContent = err.message;
        errBox.style.display = 'block';
      } finally { btn.disabled = false; }
    };
  }

  return {
    renderDashboard,
    renderVentas,
    renderCompras,
    renderTraslados
  };
})();
