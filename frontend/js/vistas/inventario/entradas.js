/* Vista modular: Entradas y compras (módulo Inventario / Compras) */
globalThis.VistaEntradas = (function () {
  let debounceTimer = null;

  async function render(main) {
    const html = await loadView('/views/inventario/entradas.html');
    main.innerHTML = html;

    const puedeCrear = tienePermiso('compras.crear');
    const puedeAnular = tienePermiso('compras.anular');
    const puedeVerMovs = tienePermiso('inventario.ver');

    const btnNueva = $('#btn-nueva-entrada', main);
    if (btnNueva && puedeCrear) {
      btnNueva.hidden = false;
    }

    const movPag = { page: 1, limit: 25 };
    const ordPag = { page: 1, limit: 25 };
    let ordDebounce = null;
    const movPagWrap = $('#ent-mov-pag', main);
    const ordPagWrap = $('#ent-ord-pag', main);

    const [ubicRes, movRes, comprasRes] = await Promise.all([
      ErpApi.get('/ubicaciones'),
      puedeVerMovs
        ? ErpApi.get(`/inventario/movimientos?tipo=compra&page=1&limit=${movPag.limit}`, { silent403: true }).catch(() => ({ data: [] }))
        : Promise.resolve({ data: [] }),
      ErpApi.get(`/compras?page=1&limit=${ordPag.limit}`).catch(() => ({ data: [] }))
    ]);

    const ubicaciones = ubicRes.data || [];
    const ubicFija = S?.user?.fk_ubicacion || null;
    let movimientosActuales = movRes.data || [];
    let ordenesActuales = comprasRes.data || [];

    // Poblar filtro de ubicaciones
    const selUbic = $('#ent-ubicacion', main);
    if (selUbic) {
      if (ubicFija) {
        const mia = ubicaciones.find((u) => u.id_ubicacion === ubicFija);
        selUbic.innerHTML = `<option value="${esc(ubicFija)}" selected>${esc(mia?.nombre || ubicFija)}</option>`;
        selUbic.disabled = true;
      } else {
        selUbic.innerHTML = `
          <option value="">Todas las ubicaciones</option>
          ${ubicaciones.map((u) => `<option value="${esc(u.id_ubicacion)}">${esc(u.nombre)}</option>`).join('')}
        `;
      }
    }

    // Tabs: Entradas recibidas (por defecto, igual a referencia) | Órdenes de compra
    const tabs = main.querySelectorAll('#entradas-tabs [data-tab]');
    const panelMov = $('#panel-entradas-movimientos', main);
    const panelOrd = $('#panel-entradas-ordenes', main);

    tabs.forEach((btn) => {
      if (!puedeVerMovs && btn.dataset.tab === 'movimientos') {
        btn.hidden = true;
      }
      btn.onclick = () => {
        tabs.forEach((t) => t.classList.toggle('active', t === btn));
        const tab = btn.dataset.tab;
        panelMov.hidden = tab !== 'movimientos';
        panelOrd.hidden = tab !== 'ordenes';
      };
    });

    if (!puedeVerMovs) {
      panelMov.hidden = true;
      panelOrd.hidden = false;
      tabs.forEach((t) => t.classList.toggle('active', t.dataset.tab === 'ordenes'));
    }

    const pintarMovimientos = (lista) => {
      movimientosActuales = lista;
      const tb = $('#tbody-entradas', main);
      if (!tb) return;
      tb.innerHTML =
        lista
          .map((m) => {
            const varDesc = [m.cilindrada, m.color, m.anio_modelo].filter(Boolean).join(' · ');
            const subCodigo = [m.fk_producto, varDesc].filter(Boolean).join(' · ');
            const serialesTxt = (m.seriales || []).length ? m.seriales.join(', ') : '—';
            return `
              <tr>
                <td data-label="Producto">
                  <strong>${esc(m.producto_nombre)}</strong>
                  <small>${esc(subCodigo)}</small>
                </td>
                <td data-label="Movimiento"><span class="badge">Entrada</span></td>
                <td data-label="Origen → Destino">— → ${esc(m.destino_nombre || m.destino || '—')}</td>
                <td data-label="Proveedor">${esc(m.proveedor || '—')}</td>
                <td data-label="Cantidad">
                  <strong>${num(m.cantidad)}</strong>
                  <small>${Number(m.cantidad) === 1 ? 'unidad' : 'unidades'}</small>
                </td>
                <td data-label="Seriales" class="serial-cell codigo">${esc(serialesTxt)}</td>
                <td data-label="Fecha">${date(m.fecha)}</td>
              </tr>`;
          })
          .join('') || '<tr><td colspan="7" class="empty">No hay entradas registradas con estos filtros.</td></tr>';
    };

    const pintarOrdenes = (lista) => {
      const tb = $('#tbody-ordenes-compra', main);
      if (!tb) return;
      tb.innerHTML =
        lista
          .map(
            (c) => `
          <tr>
            <td data-label="N° Compra"><strong>${esc(c.numero_compra)}</strong></td>
            <td data-label="Fecha">${date(c.fecha)}</td>
            <td data-label="Proveedor">${esc(c.proveedor_nombre)}</td>
            <td data-label="Destino">${esc(c.ubicacion_nombre)}</td>
            <td data-label="Pago">${esc(c.tipo_pago)}</td>
            <td data-label="Total">${money(c.total_base)}</td>
            <td data-label="Saldo">${money(c.saldo_base)}</td>
            <td data-label="Estado"><span class="${c.estado_compra === 'completada' ? 'badge-ok' : 'badge-err'}">${esc(c.estado_compra)}</span></td>
            <td data-label="Acciones" class="row-actions">
              <div class="icon-action-group">
                <button type="button" class="icon-action-btn" data-ver-compra="${c.id_compra}" title="Ver detalle" aria-label="Ver detalle">${ErpIcon('eye', 16)}</button>
                ${puedeAnular && c.estado_compra === 'completada' ? `<button type="button" class="icon-action-btn danger" data-anular-compra="${c.id_compra}" data-num="${esc(c.numero_compra)}" title="Anular compra" aria-label="Anular compra">${ErpIcon('ban', 16)}</button>` : ''}
              </div>
            </td>
          </tr>`
          )
          .join('') || '<tr><td colspan="9" class="empty">No hay órdenes de compra registradas.</td></tr>';

      tb.querySelectorAll('[data-ver-compra]').forEach((b) => {
        b.onclick = () => abrirDetalleCompra(b.dataset.verCompra);
      });
      tb.querySelectorAll('[data-anular-compra]').forEach((b) => {
        b.onclick = async () => {
          const okConf = await ErpAlert.confirmar({
            titulo: `¿Anular compra ${b.dataset.num}?`,
            mensaje: 'Esta acción marcará la orden de compra como anulada.',
            detalle: 'La anulación comercial no descuenta el stock ya ingresado (kardex inmutable).',
            textoConfirmar: 'Sí, anular compra',
            peligro: true
          });
          if (!okConf) return;
          try {
            await ErpApi.post(`/compras/${b.dataset.anularCompra}/anular`, {});
            toast('Compra anulada comercialmente.');
            await renderCurrentPage();
          } catch (err) {
            toast(err.message, true);
          }
        };
      });
    };

    pintarMovimientos(movimientosActuales);
    pintarOrdenes(ordenesActuales);

    // Filtros en vivo para Entradas recibidas (con paginación servidor)
    const cargarMovimientosFiltrados = async () => {
      const qs = new URLSearchParams({
        tipo: 'compra',
        page: String(movPag.page),
        limit: String(movPag.limit)
      });
      const q = $('#ent-q', main)?.value.trim();
      const ubi = $('#ent-ubicacion', main)?.value;
      const desde = $('#ent-desde', main)?.value;
      const hasta = $('#ent-hasta', main)?.value;
      if (q) qs.set('busqueda', q);
      if (ubi) qs.set('ubicacion', ubi);
      if (desde) qs.set('desde', desde);
      if (hasta) qs.set('hasta', hasta);
      try {
        const r = await ErpApi.get('/inventario/movimientos?' + qs.toString());
        pintarMovimientos(r.data || []);
        ErpPaginacion.render(movPagWrap, r.paginacion, ({ page, limit }) => {
          movPag.page = page;
          movPag.limit = limit;
          cargarMovimientosFiltrados();
        });
      } catch (err) {
        toast(err.message, true);
      }
    };

    ErpPaginacion.render(movPagWrap, movRes.paginacion, ({ page, limit }) => {
      movPag.page = page;
      movPag.limit = limit;
      cargarMovimientosFiltrados();
    });

    const resetYCargarMovs = () => {
      movPag.page = 1;
      cargarMovimientosFiltrados();
    };

    $('#ent-q', main).addEventListener('input', () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(resetYCargarMovs, 220);
    });
    $('#ent-ubicacion', main).addEventListener('change', resetYCargarMovs);
    $('#ent-desde', main).addEventListener('change', resetYCargarMovs);
    $('#ent-hasta', main).addEventListener('change', resetYCargarMovs);

    // Filtro y paginación servidor en Órdenes de compra
    const cargarOrdenesPaginadas = async () => {
      const qs = new URLSearchParams({
        page: String(ordPag.page),
        limit: String(ordPag.limit)
      });
      const q = $('#ord-q', main)?.value.trim();
      if (q) qs.set('busqueda', q);
      try {
        const r = await ErpApi.get('/compras?' + qs.toString());
        ordenesActuales = r.data || [];
        pintarOrdenes(ordenesActuales);
        ErpPaginacion.render(ordPagWrap, r.paginacion, ({ page, limit }) => {
          ordPag.page = page;
          ordPag.limit = limit;
          cargarOrdenesPaginadas();
        });
      } catch (err) {
        toast(err.message, true);
      }
    };

    ErpPaginacion.render(ordPagWrap, comprasRes.paginacion, ({ page, limit }) => {
      ordPag.page = page;
      ordPag.limit = limit;
      cargarOrdenesPaginadas();
    });

    $('#ord-q', main)?.addEventListener('input', () => {
      clearTimeout(ordDebounce);
      ordDebounce = setTimeout(() => {
        ordPag.page = 1;
        cargarOrdenesPaginadas();
      }, 250);
    });

    // Exportar CSV
    $('#btn-csv-entradas', main).onclick = () => {
      exportCSV(
        'entradas_inventario.csv',
        ['Producto', 'Código', 'Movimiento', 'Destino', 'Proveedor', 'Cantidad', 'Seriales', 'Fecha'],
        movimientosActuales.map((m) => [
          m.producto_nombre,
          m.fk_producto,
          'Entrada',
          m.destino_nombre || m.destino || '',
          m.proveedor || '',
          m.cantidad,
          (m.seriales || []).join(', '),
          m.fecha
        ])
      );
    };

    $('#btn-csv-ordenes', main).onclick = () => {
      exportCSV(
        'ordenes_compra.csv',
        ['N° Compra', 'Fecha', 'Proveedor', 'Destino', 'Pago', 'Total', 'Saldo', 'Estado'],
        ordenesActuales.map((c) => [
          c.numero_compra,
          c.fecha,
          c.proveedor_nombre,
          c.ubicacion_nombre,
          c.tipo_pago,
          c.total_base,
          c.saldo_base,
          c.estado_compra
        ])
      );
    };

    if (btnNueva && puedeCrear) {
      btnNueva.onclick = () => abrirModalRegistrarEntrada(ubicaciones);
    }
  }

  async function abrirDetalleCompra(idCompra) {
    const r = await ErpApi.get(`/compras/${idCompra}`);
    const c = r.data;
    openModal(
      `
      <h2>Compra ${esc(c.numero_compra)}</h2>
      <p class="caption">${date(c.fecha)} · Proveedor: <strong>${esc(c.proveedor_nombre)}</strong> · Destino: <strong>${esc(c.ubicacion_nombre)}</strong> · Pago: <strong>${esc(c.tipo_pago)}</strong></p>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Producto / Variante</th><th>Cant.</th><th>Costo</th><th>Subtotal</th><th>Seriales</th></tr></thead>
          <tbody>
            ${(c.detalles || [])
              .map(
                (d) => `
              <tr>
                <td><strong>${esc(d.producto_nombre)}</strong><small>${esc([d.fk_producto, d.cilindrada, d.color, d.anio_modelo].filter(Boolean).join(' · '))}</small></td>
                <td>${num(d.cantidad)}</td>
                <td>${money(d.costo_unitario_base)}</td>
                <td>${money(d.subtotal_base)}</td>
                <td class="serial-cell codigo">${esc((d.seriales || []).join(', ') || '—')}</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
      <div class="form-footer">
        <button type="button" class="button secondary" onclick="closeModal()">Cerrar</button>
      </div>
    `,
      { maxWidth: '720px' }
    );
  }

  async function abrirModalRegistrarEntrada(ubicacionesParam = null) {
    const main = $('#main-view');
    if (!main) return;

    main.innerHTML = `
      <div class="heading" aria-busy="true">
        <div style="display:grid;gap:8px">
          <span class="skel skel-title"></span>
          <span class="skel skel-sub" style="width:280px"></span>
        </div>
      </div>
      <section class="panel" style="max-width:840px" aria-hidden="true">
        <div class="skel-table-stack">
          <div class="skel-table-row"><span class="skel skel-line"></span><span class="skel skel-line"></span><span class="skel skel-line"></span><span class="skel skel-line"></span></div>
          <div class="skel-table-row"><span class="skel skel-line"></span><span class="skel skel-line"></span><span class="skel skel-line"></span><span class="skel skel-line"></span></div>
          <div class="skel-table-row"><span class="skel skel-line"></span><span class="skel skel-line"></span><span class="skel skel-line"></span><span class="skel skel-line"></span></div>
        </div>
      </section>
    `;

    const [ubicRes, provRes, varRes, tasasRes, catRes, prodRes] = await Promise.all([
      ubicacionesParam ? Promise.resolve({ data: ubicacionesParam }) : ErpApi.get('/ubicaciones'),
      ErpApi.get('/proveedores?estado=A'),
      ErpApi.get('/variantes?estado=A&excluir_servicios=true'),
      ErpApi.get('/cxp/ultima-tasa', { silent403: true }).catch(() => ({ data: {} })),
      ErpApi.get('/categorias?estado=A', { silent403: true }).catch(() => ({ data: [] })),
      ErpApi.get('/productos?estado=A', { silent403: true }).catch(() => ({ data: [] }))
    ]);

    const ubicaciones = ubicRes.data || [];
    const proveedores = provRes.data || [];
    let variantes = varRes.data || [];
    const ultimasTasas = tasasRes.data || {};
    const categorias = catRes.data || [];
    let productosFisicos = (prodRes.data || []).filter((p) => !p.es_servicio);
    const monedaBase = ErpMoneda.getBase();
    const puedeCrearProveedor = tienePermiso('proveedores.crear');
    const puedeCrearProducto = tienePermiso('catalogo.crear');

    let varianteSeleccionada = null;
    let liveSearch = null;
    const entradasLote = [];
    let monedaCompra = monedaBase;
    let tasaCompra = 1;

    const ubicFija = S?.user?.fk_ubicacion || null;
    const ubicInicial = ubicFija || ubicaciones[0]?.id_ubicacion || '';

    main.innerHTML = `
      <div class="heading">
        <div>
          <h1>Registrar entrada de mercancía</h1>
          <p>Carga motos con serial o accesorios al inventario. Si el producto o variante no existe, créalo aquí mismo.</p>
        </div>
        <button type="button" class="button secondary" id="btn-volver-entradas">← Volver</button>
      </div>

      <section class="panel" style="max-width:860px">
      <form id="form-registrar-entrada" class="modal-form" novalidate>
        <div class="provider-step">
          <div class="field-header-row">
            <label for="ent-m-proveedor">Proveedor</label>
            <div class="field-header-actions">
              <span id="ent-m-prov-lock" class="badge" hidden>Proveedor fijado para el lote</span>
              ${puedeCrearProveedor ? `<button type="button" class="inline-link" id="btn-toggle-quick-prov">+ Nuevo proveedor</button>` : ''}
            </div>
          </div>
          <div class="form-grid" style="gap:12px;align-items:start">
            <div id="ent-m-prov-search"></div>
            <select id="ent-m-tipo-pago" name="tipo_pago" aria-label="Tipo de pago">
              <option value="credito">Pago: Crédito (CxP)</option>
              <option value="contado">Pago: Contado</option>
            </select>
          </div>

          <div id="quick-prov-box" class="quick-provider-box" hidden>
            <div class="quick-provider-title">Registrar proveedor rápido</div>
            <div class="form-grid" style="gap:10px">
              <label>Nombre o empresa
                <input type="text" id="qp-nombre" maxlength="120">
              </label>
              <label>RIF / Documento
                <input type="text" id="qp-doc" maxlength="30">
              </label>
            </div>
            <div class="form-grid" style="gap:10px;margin-top:8px">
              <label>Tipo documento
                <select id="qp-tipo-doc">
                  ${ErpUI.opcionesTipoDocHtml('RUC')}
                </select>
              </label>
              <label>Teléfono (opcional)
                <input type="text" id="qp-tel" maxlength="30">
              </label>
            </div>
            <div class="error" id="qp-err"></div>
            <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:10px">
              <button type="button" class="button secondary small" id="btn-cancel-quick-prov">Cancelar</button>
              <button type="button" class="button small" id="btn-save-quick-prov">Guardar proveedor</button>
            </div>
          </div>
        </div>

        <div id="ent-m-queue-box" class="entry-queue" hidden></div>

        <div class="provider-step">
          <div class="field-header-row">
            <span style="font-size:12px;font-weight:600;color:#4B5666">Producto / Variante</span>
            <div class="field-header-actions">
              ${puedeCrearProducto ? `<button type="button" class="inline-link" id="btn-toggle-quick-prod">+ Nuevo producto / variante</button>` : ''}
            </div>
          </div>
          <div id="ent-m-product-search"></div>

          <div id="quick-prod-box" class="quick-provider-box" hidden>
            <div class="field-header-row" style="margin-bottom:10px">
              <div class="quick-provider-title" style="margin:0">Crear producto o variante sin salir</div>
              <div class="rep-branch-pills" id="qprod-mode-pills">
                <button type="button" class="rep-branch-pill active" data-qpmode="nuevo">Producto nuevo</button>
                <button type="button" class="rep-branch-pill" data-qpmode="variante">Variante de existente</button>
              </div>
            </div>

            <div id="qprod-pane-nuevo">
              <div class="form-grid" style="gap:10px">
                <label>Código
                  <input type="text" id="qpr-codigo" class="codigo" maxlength="20">
                </label>
                <label>Nombre del producto
                  <input type="text" id="qpr-nombre" maxlength="100">
                </label>
              </div>
              <div class="form-grid" style="gap:10px;margin-top:8px">
                <label>Categoría
                  <select id="qpr-cat">
                    ${categorias.map((c) => `<option value="${c.id_categoria}">${esc(c.nombre)}</option>`).join('')}
                  </select>
                </label>
                <label>Tipo de control
                  <select id="qpr-tipo">
                    <option value="true">Moto (requiere serial único)</option>
                    <option value="false">Accesorio / Repuesto (por cantidad)</option>
                  </select>
                </label>
              </div>
              <div class="form-grid-3" style="gap:10px;margin-top:8px">
                <label>Costo compra (USD)
                  <input type="number" step="0.01" min="0" id="qpr-pcompra" value="0" inputmode="decimal">
                </label>
                <label>Precio venta (USD)
                  <input type="number" step="0.01" min="0" id="qpr-pventa" value="0" inputmode="decimal">
                </label>
                <label>Stock mínimo
                  <input type="number" min="0" id="qpr-smin" value="2" inputmode="numeric">
                </label>
              </div>
              <div id="qpr-moto-fields" class="form-grid-3" style="gap:10px;margin-top:8px">
                <label>Cilindrada
                  <input type="text" id="qpr-cil" maxlength="10">
                </label>
                <label>Color
                  <input type="text" id="qpr-color" maxlength="30">
                </label>
                <label>Año modelo
                  <input type="number" id="qpr-anio" min="1950" max="2100">
                </label>
              </div>
            </div>

            <div id="qprod-pane-variante" hidden>
              <div>
                <div style="font-size:12px;font-weight:600;color:#4B5666;margin-bottom:4px">Producto existente</div>
                <div id="qvar-prod-search"></div>
              </div>
              <div class="form-grid-3" style="gap:10px;margin-top:8px">
                <label>Cilindrada
                  <input type="text" id="qvar-cil" maxlength="10">
                </label>
                <label>Color
                  <input type="text" id="qvar-color" maxlength="30">
                </label>
                <label>Año modelo
                  <input type="number" id="qvar-anio" min="1950" max="2100">
                </label>
              </div>
              <div class="form-grid" style="gap:10px;margin-top:8px">
                <label>Código de barras (opcional)
                  <input type="text" id="qvar-barras" maxlength="50">
                </label>
                <label>Stock mínimo de alerta
                  <input type="number" min="0" id="qvar-smin" value="2" inputmode="numeric">
                </label>
              </div>
            </div>

            <div class="error" id="qpr-err" role="alert"></div>
            <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:10px">
              <button type="button" class="button secondary small" id="btn-cancel-quick-prod">Cancelar</button>
              <button type="button" class="button small" id="btn-save-quick-prod">Guardar y seleccionar</button>
            </div>
          </div>
        </div>

        <div class="form-grid">
          <label>Destino
            <select id="ent-m-destino" name="fk_ubicacion_destino" ${ubicFija ? 'disabled' : 'required'}>
              ${ubicaciones
                .map(
                  (u) =>
                    `<option value="${esc(u.id_ubicacion)}" ${u.id_ubicacion === ubicInicial ? 'selected' : ''}>${esc(u.nombre)}</option>`
                )
                .join('')}
            </select>
          </label>
          <label>Cantidad
            <input type="number" id="ent-m-cantidad" min="1" max="100" value="1" required>
          </label>
        </div>

        <div class="currency-bar">
          <div class="form-grid" style="gap:10px">
            <label>Moneda de compra
              <select id="ent-m-moneda">
                ${ErpMoneda.opcionesMonedaHtml('USD')}
              </select>
            </label>
            <label id="ent-m-tasa-wrap" hidden>Unidades por 1 USD
              <input type="number" id="ent-m-tasa" step="0.01" min="0.01" value="1.00" inputmode="decimal">
            </label>
          </div>
          <div id="ent-tasa-alert" style="margin-top:10px" hidden></div>
        </div>

        <div class="form-grid">
          <label><span id="ent-m-costo-lbl">Costo unitario (USD)</span>
            <input type="number" id="ent-m-costo" step="0.01" min="0" value="0" inputmode="decimal" required>
          </label>
          <div class="subtotal-preview">
            <small>Subtotal de esta entrada</small>
            <strong id="ent-m-subtotal">USD 0,00</strong>
            <small id="ent-m-subtotal-base" hidden></small>
          </div>
        </div>

        <div id="ent-m-pago-box" class="pos-pago-box" hidden>
          <div class="pos-pago-title">Datos del pago al proveedor (contado)</div>
          <div class="form-grid" style="gap:10px">
            <label>Método de pago
              <select id="ent-m-metodo">
                ${ErpMoneda.opcionesMetodoHtml('efectivo')}
              </select>
            </label>
            <label>Referencia (obligatoria en electrónicos)
              <input type="text" id="ent-m-ref" maxlength="100">
            </label>
          </div>
        </div>

        <div id="ent-m-credito-box" class="pos-pago-box">
          <div class="field-header-row">
            <div class="pos-pago-title" style="margin:0">Compra a crédito (CxP)</div>
            <label class="filter-check-pill" style="min-height:32px;padding:0 10px;font-size:12px">
              <input type="checkbox" id="ent-m-abono-chk">
              <span>Registrar abono inicial</span>
            </label>
          </div>
          <div id="ent-m-abono-fields" style="margin-top:10px" hidden>
            <div class="form-grid" style="gap:10px">
              <label>Moneda del abono
                <select id="ent-ab-moneda">
                  ${ErpMoneda.opcionesMonedaHtml('USD')}
                </select>
              </label>
              <label id="ent-ab-tasa-wrap" hidden>Unidades por 1 USD
                <input type="number" step="0.01" min="0.01" id="ent-ab-tasa" value="1.00" inputmode="decimal">
              </label>
            </div>
            <div class="form-grid" style="gap:10px;margin-top:10px">
              <label>Método de pago
                <select id="ent-ab-metodo">
                  ${ErpMoneda.opcionesMetodoHtml('efectivo')}
                </select>
              </label>
              <label><span id="ent-ab-monto-lbl">Monto del abono (USD)</span>
                <input type="number" step="0.01" min="0.01" id="ent-ab-monto" inputmode="decimal">
              </label>
            </div>
            <div style="margin-top:10px">
              <label>Referencia (obligatoria en electrónicos)
                <input type="text" id="ent-ab-ref" maxlength="100">
              </label>
            </div>
            <div class="conversion-box" id="ent-ab-saldo-box" style="margin-top:10px"></div>
            <div id="ent-ab-tasa-alert" style="margin-top:10px" hidden></div>
          </div>
        </div>

        <div id="ent-m-seriales-wrap">
          <p class="caption" style="margin:0">Selecciona el producto y una cantidad de 1 a 100 motos.</p>
        </div>

        <label>Observaciones (opcional)
          <textarea id="ent-m-obs" rows="2" maxlength="255"></textarea>
        </label>

        <div class="add-another-wrap">
          <button type="button" class="add-another-link" id="btn-otra-entrada">
            <span aria-hidden="true">+</span> Realizar otra entrada para este proveedor
          </button>
          <small class="caption" style="margin:0">Agrega este modelo al lote y continúa cargando otro modelo del mismo proveedor.</small>
        </div>

        <div class="error" id="ent-m-error" role="alert"></div>

        <div class="form-footer">
          <button type="button" class="button secondary" id="btn-cancel-entrada">Cancelar</button>
          <button type="submit" class="button" id="btn-guardar-entrada">Guardar movimiento</button>
        </div>
      </form>
      </section>
    `;

    window.scrollTo({ top: 0, behavior: 'smooth' });

    const provSearch = LiveProviderSearch.mount($('#ent-m-prov-search'), {
      items: proveedores,
      name: 'fk_proveedor',
      placeholder: 'Buscar proveedor por nombre o RIF…'
    });
    const selTipoPago = $('#ent-m-tipo-pago');
    const selMoneda = $('#ent-m-moneda');
    const inpTasa = $('#ent-m-tasa');
    const tasaWrap = $('#ent-m-tasa-wrap');
    const lblCosto = $('#ent-m-costo-lbl');
    const selDestino = $('#ent-m-destino');
    const inpCantidad = $('#ent-m-cantidad');
    const inpCosto = $('#ent-m-costo');
    const lblSubtotal = $('#ent-m-subtotal');
    const lblSubtotalBase = $('#ent-m-subtotal-base');
    const pagoContadoBox = $('#ent-m-pago-box');
    const creditoAbonoBox = $('#ent-m-credito-box');
    const chkEntAbono = $('#ent-m-abono-chk');
    const entAbonoFields = $('#ent-m-abono-fields');
    const selEntAbMoneda = $('#ent-ab-moneda');
    const inpEntAbTasa = $('#ent-ab-tasa');
    const entAbTasaWrap = $('#ent-ab-tasa-wrap');
    const selEntAbMetodo = $('#ent-ab-metodo');
    const inpEntAbMonto = $('#ent-ab-monto');
    const lblEntAbMonto = $('#ent-ab-monto-lbl');
    const entAbSaldoBox = $('#ent-ab-saldo-box');
    const serialesWrap = $('#ent-m-seriales-wrap');
    const inpObs = $('#ent-m-obs');
    const queueBox = $('#ent-m-queue-box');
    const errBox = $('#ent-m-error');
    const provLockBadge = $('#ent-m-prov-lock');

    const mostrarError = (msg) => {
      errBox.textContent = msg || '';
      errBox.style.display = msg ? 'block' : 'none';
    };

    const getTasaActiva = () => (monedaCompra === 'USD' ? 1 : Number(inpTasa.value || 0));

    const actualizarSubtotal = () => {
      const cant = Math.max(0, parseInt(inpCantidad.value || '0', 10) || 0);
      const costoMon = Math.max(0, Number(inpCosto.value || 0) || 0);
      const subMon = cant * costoMon;
      lblSubtotal.textContent = money(subMon, monedaCompra);
      if (monedaCompra !== 'USD') {
        const tasa = getTasaActiva();
        ErpAlert.mostrarAlertaTasa($('#ent-tasa-alert'), monedaCompra, tasa, ErpMoneda.tasaSugerida(monedaCompra, ultimasTasas));
        if (Number.isFinite(tasa) && tasa > 0) {
          const subUsd = ErpMoneda.aBase(subMon, monedaCompra, tasa);
          lblSubtotalBase.textContent = `Equiv. USD: ${money(subUsd, 'USD')}`;
        } else {
          lblSubtotalBase.textContent = `Ingresa unidades de ${monedaCompra} por 1 USD`;
        }
        lblSubtotalBase.hidden = false;
      } else {
        lblSubtotalBase.hidden = true;
        ErpAlert.mostrarAlertaTasa($('#ent-tasa-alert'), 'USD', 1, null);
      }
      const esContado = selTipoPago.value === 'contado';
      pagoContadoBox.hidden = !esContado;
      creditoAbonoBox.hidden = esContado;

      if (!esContado && chkEntAbono.checked) {
        entAbonoFields.hidden = false;
        const m = selEntAbMoneda.value;
        const esUsdA = m === 'USD';
        entAbTasaWrap.hidden = esUsdA;
        lblEntAbMonto.textContent = `Monto del abono (${m})`;
        const tasaA = esUsdA ? 1 : Number(inpEntAbTasa.value || 0);
        const tasaOk = Number.isFinite(tasaA) && tasaA > 0;
        ErpAlert.mostrarAlertaTasa($('#ent-ab-tasa-alert'), m, tasaA, ErpMoneda.tasaSugerida(m, ultimasTasas));

        // Total estimado en USD (lote acumulado + entrada actual)
        const totalLoteUsd = entradasLote.reduce((a, e) => a + e.cantidad * e.costo_unitario_base, 0);
        const tasaActual = getTasaActiva();
        const actualUsd =
          varianteSeleccionada && (monedaCompra === 'USD' || (Number.isFinite(tasaActual) && tasaActual > 0))
            ? ErpMoneda.aBase(subMon, monedaCompra, tasaActual)
            : 0;
        const totalCompraUsd = Math.round((totalLoteUsd + actualUsd) * 100) / 100;

        if (!esUsdA && !tasaOk) {
          entAbSaldoBox.innerHTML = `<span>Ingresa unidades de ${esc(m)} por 1 USD</span><strong>—</strong>`;
        } else {
          const abonoUsd = ErpMoneda.aBase(Number(inpEntAbMonto.value || 0), m, tasaA);
          const restante = Math.max(0, Math.round((totalCompraUsd - abonoUsd) * 100) / 100);
          const excede = totalCompraUsd > 0 && abonoUsd > totalCompraUsd + 0.01 ? ' <span class="badge-err">Supera el total</span>' : '';
          entAbSaldoBox.innerHTML = `<span>Abono: <strong>${money(abonoUsd, 'USD')}</strong>${excede}</span><span>Saldo CxP: <strong>${money(restante, 'USD')}</strong></span>`;
        }
      } else {
        entAbonoFields.hidden = true;
      }
    };

    selMoneda.onchange = () => {
      monedaCompra = selMoneda.value;
      const esUsd = monedaCompra === 'USD';
      tasaWrap.hidden = esUsd;
      const sug = ErpMoneda.tasaSugerida(monedaCompra, ultimasTasas);
      inpTasa.value = esUsd ? '1.00' : sug ? sug.toFixed(2) : '';
      lblCosto.textContent = `Costo unitario (${monedaCompra})`;

      // Si hay variante seleccionada y ya hay tasa válida, sugerir su costo en la moneda elegida
      if (varianteSeleccionada && (esUsd || (sug && sug > 0))) {
        const costoUsd = Number(varianteSeleccionada.precio_compra_base || 0);
        inpCosto.value = ErpMoneda.desdeBase(costoUsd, monedaCompra, esUsd ? 1 : sug).toFixed(2);
      }
      actualizarSubtotal();
      if (!esUsd && !sug) inpTasa.focus();
    };
    inpTasa.addEventListener('input', actualizarSubtotal);
    selTipoPago.addEventListener('change', actualizarSubtotal);
    chkEntAbono.addEventListener('change', () => {
      actualizarSubtotal();
      if (chkEntAbono.checked) inpEntAbMonto.focus();
    });
    selEntAbMoneda.addEventListener('change', () => {
      const m = selEntAbMoneda.value;
      const sug = ErpMoneda.tasaSugerida(m, ultimasTasas);
      inpEntAbTasa.value = m === 'USD' ? '1.00' : sug ? sug.toFixed(2) : '';
      actualizarSubtotal();
      if (m !== 'USD' && !sug) inpEntAbTasa.focus();
    });
    inpEntAbTasa.addEventListener('input', actualizarSubtotal);
    inpEntAbMonto.addEventListener('input', actualizarSubtotal);

    // Preserva los seriales ya escritos cuando cambia la cantidad
    const renderSerialInputs = () => {
      if (!varianteSeleccionada) {
        serialesWrap.innerHTML = `<p class="caption" style="margin:0">Selecciona el producto y una cantidad de 1 a 100 motos.</p>`;
        return;
      }
      if (!varianteSeleccionada.requiere_serial) {
        serialesWrap.innerHTML = `<p class="caption" style="margin:0">Este producto es accesorio/repuesto y no requiere serial individual.</p>`;
        return;
      }

      const prevValues = Array.from(serialesWrap.querySelectorAll('.ent-serial-input')).map((el) => el.value);
      let cant = parseInt(inpCantidad.value || '1', 10);
      if (!Number.isFinite(cant) || cant < 1) cant = 1;
      if (cant > 100) {
        cant = 100;
        inpCantidad.value = '100';
      }

      serialesWrap.innerHTML = `
        <fieldset class="serial-fields">
          <legend>Serial de cada moto</legend>
          <div class="serial-grid">
            ${Array.from({ length: cant }, (_, i) => `
              <label class="serial-item-label">
                <span>Moto ${i + 1}</span>
                <input
                  type="text"
                  class="codigo ent-serial-input"
                  value="${esc(prevValues[i] || '')}"
                  maxlength="80"
                  autocomplete="off"
                >
              </label>
            `).join('')}
          </div>
        </fieldset>
      `;
    };

    const renderQueue = () => {
      const hasQueue = entradasLote.length > 0;
      provSearch.setDisabled(hasQueue);
      provLockBadge.hidden = !hasQueue;

      if (!hasQueue) {
        queueBox.hidden = true;
        queueBox.innerHTML = '';
        $('#btn-guardar-entrada').textContent = 'Guardar movimiento';
        return;
      }

      const totalUnidades = entradasLote.reduce((acc, e) => acc + e.cantidad, 0);
      const totalMonto = entradasLote.reduce((acc, e) => acc + e.cantidad * e.costo_unitario_base, 0);

      queueBox.innerHTML = `
        <div class="entry-queue-header">
          <strong>Entradas agregadas para este proveedor (${entradasLote.length})</strong>
          <span>${num(totalUnidades)} u. · ${money(totalMonto)}</span>
        </div>
        <ul class="entry-queue-list">
          ${entradasLote
            .map((item, idx) => {
              const destNombre =
                ubicaciones.find((u) => u.id_ubicacion === item.destino)?.nombre || item.destino;
              const serResumen = item.seriales?.length
                ? `Seriales: ${item.seriales.slice(0, 4).join(', ')}${item.seriales.length > 4 ? ` (+${item.seriales.length - 4})` : ''}`
                : 'Sin serial';
              return `
                <li class="entry-queue-item">
                  <div class="entry-queue-info">
                    <strong>${esc(item.etiqueta)} · ${num(item.cantidad)} ${item.cantidad === 1 ? 'unidad' : 'unidades'}</strong>
                    <small>Destino: ${esc(destNombre)} · ${esc(serResumen)}</small>
                  </div>
                  <button type="button" class="selected-product-remove" data-rm-queue="${idx}" aria-label="Quitar entrada del lote">
                    Quitar ×
                  </button>
                </li>`;
            })
            .join('')}
        </ul>
      `;
      queueBox.hidden = false;
      $('#btn-guardar-entrada').textContent = `Guardar movimientos (${entradasLote.length}${varianteSeleccionada ? '+' : ''})`;

      queueBox.querySelectorAll('[data-rm-queue]').forEach((btn) => {
        btn.onclick = () => {
          entradasLote.splice(Number(btn.dataset.rmQueue), 1);
          renderQueue();
        };
      });
    };

    const qvarProdSearch = $('#qvar-prod-search')
      ? LiveCatalogSearch.mount($('#qvar-prod-search'), {
          items: productosFisicos,
          placeholder: 'Escribe nombre o código del producto existente…'
        })
      : null;

    const abrirQuickProdConTexto = (texto = '') => {
      const box = $('#quick-prod-box');
      if (!box) return;
      if (varianteSeleccionada) {
        if (qvarProdSearch && varianteSeleccionada.fk_producto) {
          qvarProdSearch.selectByCode(varianteSeleccionada.fk_producto, { silent: true });
        }
        liveSearch?.clear();
      }
      box.hidden = false;
      const btnNuevoMode = box.querySelector('[data-qpmode="nuevo"]');
      btnNuevoMode?.click();
      if (texto) {
        const inpNom = $('#qpr-nombre');
        if (inpNom) inpNom.value = texto;
        const inpCod = $('#qpr-codigo');
        if (inpCod && !inpCod.value.trim()) {
          const sugCod = texto
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toUpperCase()
            .replace(/[^A-Z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, 16);
          inpCod.value = sugCod;
        }
      }
      $('#qpr-pcompra')?.focus();
    };

    const montarBuscadorProducto = (variantePreseleccionada = null) => {
      liveSearch?.destroy();
      liveSearch = LiveProductSearch.mount($('#ent-m-product-search'), {
        items: variantes,
        label: 'Buscar producto por nombre, modelo o código',
        placeholder: 'Escribe el nombre, modelo o código…',
        createLabel: 'Crear producto',
        onCreateNew: puedeCrearProducto ? abrirQuickProdConTexto : null,
        onSelect: (v) => {
          varianteSeleccionada = v;
          const costoUsd = Number(v.precio_compra_base || 0);
          const t = getTasaActiva();
          if (monedaCompra === 'USD') {
            inpCosto.value = costoUsd.toFixed(2);
          } else if (Number.isFinite(t) && t > 0) {
            inpCosto.value = ErpMoneda.desdeBase(costoUsd, monedaCompra, t).toFixed(2);
          } else {
            inpCosto.value = '';
          }
          actualizarSubtotal();
          renderSerialInputs();
          mostrarError('');
          if (entradasLote.length) renderQueue();
        },
        onClear: () => {
          varianteSeleccionada = null;
          inpCosto.value = 0;
          actualizarSubtotal();
          renderSerialInputs();
          if (entradasLote.length) renderQueue();
        }
      });
      if (variantePreseleccionada) {
        liveSearch.setSelected(variantePreseleccionada);
      }
    };
    montarBuscadorProducto();

    // Creación rápida de producto o variante sin salir de la vista
    const quickProdBox = $('#quick-prod-box');
    const btnToggleQuickProd = $('#btn-toggle-quick-prod');
    let qpMode = 'nuevo';

    if (btnToggleQuickProd && quickProdBox) {
      const paneNuevo = $('#qprod-pane-nuevo');
      const paneVar = $('#qprod-pane-variante');
      const selQTipo = $('#qpr-tipo');
      const motoFields = $('#qpr-moto-fields');
      const qprErr = $('#qpr-err');

      const actualizarModoQP = (modo) => {
        qpMode = modo;
        quickProdBox.querySelectorAll('[data-qpmode]').forEach((b) => {
          b.classList.toggle('active', b.dataset.qpmode === modo);
        });
        paneNuevo.hidden = modo !== 'nuevo';
        paneVar.hidden = modo !== 'variante';
        qprErr.style.display = 'none';
      };

      quickProdBox.querySelectorAll('[data-qpmode]').forEach((b) => {
        b.onclick = () => actualizarModoQP(b.dataset.qpmode);
      });

      selQTipo.onchange = () => {
        motoFields.hidden = selQTipo.value !== 'true';
      };

      btnToggleQuickProd.onclick = () => {
        const vaAbrir = quickProdBox.hidden;
        if (vaAbrir && varianteSeleccionada) {
          if (qvarProdSearch && varianteSeleccionada.fk_producto) {
            qvarProdSearch.selectByCode(varianteSeleccionada.fk_producto, { silent: true });
          }
          liveSearch?.clear();
        }
        quickProdBox.hidden = !vaAbrir;
        qprErr.style.display = 'none';
        if (vaAbrir) {
          if (qpMode === 'nuevo') $('#qpr-codigo')?.focus();
          else $('#qvar-cil')?.focus();
        }
      };

      $('#btn-cancel-quick-prod').onclick = () => {
        quickProdBox.hidden = true;
        qprErr.style.display = 'none';
      };

      $('#btn-save-quick-prod').onclick = async () => {
        qprErr.style.display = 'none';
        const btnSave = $('#btn-save-quick-prod');
        btnSave.disabled = true;

        try {
          let idVarianteNueva = null;

          if (qpMode === 'nuevo') {
            const fk_proveedor = provSearch.getValue() || proveedores[0]?.id_proveedor;
            if (!fk_proveedor) {
              throw new Error('Primero selecciona o registra un proveedor arriba.');
            }
            const codigo = ($('#qpr-codigo').value || '').trim().toUpperCase();
            const nombre = ($('#qpr-nombre').value || '').trim();
            const fk_categoria = Number($('#qpr-cat').value);
            const requiere_serial = selQTipo.value === 'true';
            const precio_compra_base = Number($('#qpr-pcompra').value || 0);
            const precio_venta_base = Number($('#qpr-pventa').value || 0);
            const stock_minimo = Number($('#qpr-smin').value || 0);

            if (!codigo || !nombre) {
              throw new Error('Código y nombre del producto son obligatorios.');
            }
            if (!fk_categoria) {
              throw new Error('Selecciona una categoría válida.');
            }

            const resProd = await ErpApi.post('/productos', {
              codigo,
              nombre,
              descripcion: null,
              fk_categoria,
              fk_proveedor,
              requiere_serial,
              es_servicio: false,
              precio_compra_base,
              precio_venta_base
            });

            if (resProd?.data) {
              productosFisicos.push(resProd.data);
              qvarProdSearch?.setItems(productosFisicos);
            }

            if (requiere_serial) {
              const resVar = await ErpApi.post('/variantes', {
                fk_producto: codigo,
                cilindrada: ($('#qpr-cil').value || '').trim() || null,
                color: ($('#qpr-color').value || '').trim() || null,
                anio_modelo: $('#qpr-anio').value ? Number($('#qpr-anio').value) : null,
                codigo_barras: null,
                stock_minimo
              });
              idVarianteNueva = Number(resVar.data?.id_variante);
            }

            $('#qpr-codigo').value = '';
            $('#qpr-nombre').value = '';
            $('#qpr-pcompra').value = '0';
            $('#qpr-pventa').value = '0';
            $('#qpr-cil').value = '';
            $('#qpr-color').value = '';
            $('#qpr-anio').value = '';
          } else {
            const fk_producto = qvarProdSearch?.getValue() || '';
            if (!fk_producto) {
              throw new Error('Busca y selecciona un producto existente.');
            }
            const resVar = await ErpApi.post('/variantes', {
              fk_producto,
              cilindrada: ($('#qvar-cil').value || '').trim() || null,
              color: ($('#qvar-color').value || '').trim() || null,
              anio_modelo: $('#qvar-anio').value ? Number($('#qvar-anio').value) : null,
              codigo_barras: ($('#qvar-barras').value || '').trim() || null,
              stock_minimo: Number($('#qvar-smin').value || 0)
            });
            idVarianteNueva = Number(resVar.data?.id_variante);
            $('#qvar-cil').value = '';
            $('#qvar-color').value = '';
            $('#qvar-anio').value = '';
            $('#qvar-barras').value = '';
          }

          // Recargar lista de variantes y seleccionar la recién creada automáticamente
          const varReload = await ErpApi.get('/variantes?estado=A&excluir_servicios=true');
          variantes = varReload.data || [];
          const encontrada = idVarianteNueva
            ? variantes.find((v) => Number(v.id_variante) === idVarianteNueva)
            : variantes[variantes.length - 1];

          montarBuscadorProducto(encontrada || null);
          quickProdBox.hidden = true;
          toast('Producto y variante creados y seleccionados.');
        } catch (err) {
          qprErr.textContent = err.message;
          qprErr.style.display = 'block';
        } finally {
          btnSave.disabled = false;
        }
      };
    }

    inpCantidad.addEventListener('input', () => {
      actualizarSubtotal();
      renderSerialInputs();
    });
    inpCosto.addEventListener('input', actualizarSubtotal);

    // Registro rápido de proveedor inline
    const quickProvBox = $('#quick-prov-box');
    const btnToggleQuickProv = $('#btn-toggle-quick-prov');
    if (btnToggleQuickProv && quickProvBox) {
      btnToggleQuickProv.onclick = () => {
        quickProvBox.hidden = !quickProvBox.hidden;
        if (!quickProvBox.hidden) $('#qp-nombre').focus();
      };
      $('#btn-cancel-quick-prov').onclick = () => {
        quickProvBox.hidden = true;
      };
      $('#btn-save-quick-prov').onclick = async () => {
        const qpErr = $('#qp-err');
        qpErr.style.display = 'none';
        const nombre_o_empresa = $('#qp-nombre').value.trim();
        const numero_documento = $('#qp-doc').value.trim();
        const tipo_documento = $('#qp-tipo-doc').value;
        const telefono = $('#qp-tel').value.trim() || null;

        if (!nombre_o_empresa || !numero_documento) {
          qpErr.textContent = 'Nombre/empresa y documento son obligatorios.';
          qpErr.style.display = 'block';
          return;
        }

        const btnSave = $('#btn-save-quick-prov');
        btnSave.disabled = true;
        try {
          const res = await ErpApi.post('/proveedores', {
            nombre_o_empresa,
            tipo_documento,
            numero_documento,
            telefono
          });
          const nuevo = res.data;
          proveedores.push(nuevo);
          provSearch.setItems(proveedores);
          provSearch.selectById(nuevo.id_proveedor);
          $('#qp-nombre').value = '';
          $('#qp-doc').value = '';
          $('#qp-tel').value = '';
          quickProvBox.hidden = true;
          toast(`Proveedor "${nuevo.nombre_o_empresa}" registrado y seleccionado.`);
        } catch (err) {
          qpErr.textContent = err.message;
          qpErr.style.display = 'block';
        } finally {
          btnSave.disabled = false;
        }
      };
    }

    // Valida y extrae la entrada actualmente llenada en el formulario
    const leerEntradaActual = () => {
      if (!provSearch.getValue()) {
        throw new Error('Primero selecciona o registra un proveedor.');
      }
      if (!varianteSeleccionada) {
        throw new Error('Busca y selecciona un producto de la lista.');
      }
      const cantidad = parseInt(inpCantidad.value, 10);
      if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 100) {
        throw new Error('La cantidad debe estar entre 1 y 100.');
      }
      const costoIngresado = Number(inpCosto.value);
      if (!Number.isFinite(costoIngresado) || costoIngresado < 0) {
        throw new Error('Ingresa un costo unitario válido.');
      }
      const tasa = getTasaActiva();
      if (monedaCompra !== 'USD' && (!Number.isFinite(tasa) || tasa <= 0)) {
        throw new Error(`Ingresa la tasa de cambio (unidades de ${monedaCompra} por 1 USD).`);
      }
      const costo_unitario_base = ErpMoneda.aBase(costoIngresado, monedaCompra, tasa);

      let seriales = null;
      if (varianteSeleccionada.requiere_serial) {
        const inputs = Array.from(serialesWrap.querySelectorAll('.ent-serial-input'));
        seriales = inputs.map((el) => el.value.trim().toUpperCase().replace(/\s+/g, ''));
        if (seriales.length !== cantidad || seriales.some((s) => !s)) {
          throw new Error(`Debes completar los ${cantidad} serial(es) de cada moto.`);
        }
        const setLocal = new Set(seriales);
        if (setLocal.size !== seriales.length) {
          throw new Error('Hay seriales repetidos en esta entrada. Cada moto debe tener un serial único.');
        }
        // Verificar duplicados contra el lote acumulado
        const serialesPrevios = new Set(entradasLote.flatMap((e) => e.seriales || []));
        const repetido = seriales.find((s) => serialesPrevios.has(s));
        if (repetido) {
          throw new Error(`El serial ${repetido} ya fue agregado en otra entrada de este lote.`);
        }
      }

      const desc = LiveProductSearch.describirVariante(varianteSeleccionada);
      return {
        fk_variante: varianteSeleccionada.id_variante,
        cantidad,
        costo_unitario_base,
        seriales,
        destino: ubicFija || selDestino.value,
        observaciones: inpObs.value.trim(),
        etiqueta: desc
          ? `${varianteSeleccionada.producto_nombre} (${desc})`
          : varianteSeleccionada.producto_nombre
      };
    };

    const limpiarFormularioProducto = () => {
      varianteSeleccionada = null;
      liveSearch.clear({ focus: true, silent: true });
      inpCantidad.value = '1';
      inpCosto.value = '0';
      inpObs.value = '';
      actualizarSubtotal();
      renderSerialInputs();
    };

    // Botón "+ Realizar otra entrada para este proveedor"
    $('#btn-otra-entrada').onclick = () => {
      mostrarError('');
      try {
        const entrada = leerEntradaActual();
        entradasLote.push(entrada);
        limpiarFormularioProducto();
        renderQueue();
        toast(`"${entrada.etiqueta}" agregado al lote. Ahora ingresa el siguiente modelo.`);
      } catch (err) {
        mostrarError(err.message);
      }
    };

    // Envío final
    $('#form-registrar-entrada').onsubmit = async (e) => {
      e.preventDefault();
      mostrarError('');

      let todasLasEntradas = [...entradasLote];

      if (varianteSeleccionada || !todasLasEntradas.length) {
        try {
          const actual = leerEntradaActual();
          todasLasEntradas.push(actual);
        } catch (err) {
          mostrarError(err.message);
          return;
        }
      }

      const fk_proveedor = Number(provSearch.getValue());
      const tipo_pago = selTipoPago.value;

      // Agrupar por destino (si todas van al mismo destino, se envía 1 sola compra atómica)
      const porDestino = new Map();
      for (const ent of todasLasEntradas) {
        if (!porDestino.has(ent.destino)) porDestino.set(ent.destino, []);
        porDestino.get(ent.destino).push({
          fk_variante: ent.fk_variante,
          cantidad: ent.cantidad,
          costo_unitario_base: ent.costo_unitario_base,
          seriales: ent.seriales
        });
      }

      // Validar abono inicial en compra a crédito antes de enviar
      let abonoCreditoCfg = null;
      if (tipo_pago === 'credito' && chkEntAbono.checked) {
        const mAb = selEntAbMoneda.value;
        const tAb = mAb === 'USD' ? 1 : Number(inpEntAbTasa.value || 0);
        const montoAb = Number(inpEntAbMonto.value || 0);
        if (!Number.isFinite(tAb) || tAb <= 0) {
          return mostrarError(`Ingresa la tasa de cambio (unidades de ${mAb} por 1 USD) para el abono inicial.`);
        }
        if (!Number.isFinite(montoAb) || montoAb <= 0) {
          return mostrarError('Ingresa el monto del abono inicial (o desmarca la opción si no hay inicial).');
        }
        if (porDestino.size > 1) {
          return mostrarError('El abono inicial solo puede aplicarse cuando todas las entradas del lote van al mismo destino.');
        }
        const totalCompraUsd = todasLasEntradas.reduce((a, x) => a + x.cantidad * x.costo_unitario_base, 0);
        const abonoUsd = ErpMoneda.aBase(montoAb, mAb, tAb);
        if (abonoUsd > totalCompraUsd + 0.01) {
          return mostrarError(`El abono inicial (${money(abonoUsd, 'USD')}) no puede superar el total de la compra.`);
        }
        abonoCreditoCfg = {
          moneda: mAb,
          metodo_pago: selEntAbMetodo.value,
          tasa_cambio: tAb,
          monto_recibido: montoAb,
          referencia: $('#ent-ab-ref')?.value.trim() || null,
          notas: 'Abono inicial de compra a crédito'
        };
      }

      const btnSubmit = $('#btn-guardar-entrada');
      btnSubmit.disabled = true;
      try {
        const tasa = getTasaActiva();
        const metodoPago = $('#ent-m-metodo')?.value || 'efectivo';
        const referenciaPago = $('#ent-m-ref')?.value.trim() || null;

        for (const [fk_ubicacion_destino, detalles] of porDestino.entries()) {
          const payload = {
            fk_proveedor,
            fk_ubicacion_destino,
            tipo_pago,
            moneda_pactada: monedaCompra,
            tasa_pactada: monedaCompra === 'USD' ? 1 : tasa,
            detalles
          };
          if (tipo_pago === 'contado') {
            const totalBaseDest = detalles.reduce((a, d) => a + d.cantidad * d.costo_unitario_base, 0);
            if (totalBaseDest > 0) {
              payload.pago = {
                moneda: monedaCompra,
                metodo_pago: metodoPago,
                tasa_cambio: tasa,
                monto_recibido: ErpMoneda.desdeBase(totalBaseDest, monedaCompra, tasa),
                referencia: referenciaPago
              };
            }
          } else if (abonoCreditoCfg) {
            payload.pago = abonoCreditoCfg;
          }
          await ErpApi.post('/compras', payload);
        }
        liveSearch?.destroy();
        provSearch?.destroy();
        qvarProdSearch?.destroy();
        toast(
          todasLasEntradas.length > 1
            ? `Se registraron ${todasLasEntradas.length} entradas para el proveedor correctamente.`
            : 'Entrada registrada. Stock y seriales actualizados.'
        );
        await renderCurrentPage();
      } catch (err) {
        mostrarError(err.message);
      } finally {
        btnSubmit.disabled = false;
      }
    };

    const volverALista = async () => {
      liveSearch?.destroy();
      provSearch?.destroy();
      qvarProdSearch?.destroy();
      await renderCurrentPage();
    };
    $('#btn-volver-entradas').onclick = volverALista;
    $('#btn-cancel-entrada').onclick = volverALista;
  }

  return {
    render,
    abrirModalRegistrarEntrada
  };
})();
