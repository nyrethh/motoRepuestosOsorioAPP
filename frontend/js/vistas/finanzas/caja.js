/* Vista modular: Caja y Tesorería (estilo A2 — servicios sin inventario, caja chica y retiros a Principal) */
globalThis.VistaCaja = (function () {
  const TIPO_META = {
    ingreso_servicio: { label: 'Ingreso servicio', badge: 'badge-ok', signo: '+' },
    fondo_inicial: { label: 'Fondo inicial', badge: 'badge', signo: '+' },
    egreso_gasto: { label: 'Egreso / Gasto', badge: 'badge-err', signo: '−' },
    traslado_caja: { label: 'Traslado sede', badge: 'badge-warn', signo: '⇄' }
  };

  let debounceTimer = null;

  async function render(main) {
    const html = await loadView('/views/finanzas/caja.html');
    main.innerHTML = html;

    const puedeOperar = tienePermiso('caja.operar');
    const puedeTrasladar = tienePermiso('caja.trasladar');
    const puedeAnular = tienePermiso('caja.anular');
    const ubicFija = S?.user?.fk_ubicacion || null;

    if (puedeOperar) {
      const btnIng = $('#btn-caja-ingreso', main);
      if (btnIng) btnIng.hidden = false;
      $('#btn-caja-egreso', main).hidden = false;
      if (!ubicFija) $('#btn-caja-fondo', main).hidden = false;
    }
    if (puedeTrasladar) {
      $('#btn-caja-traslado', main).hidden = false;
    }

    const [saldosRes, ubicRes, tasasRes] = await Promise.all([
      ErpApi.get('/caja/saldos'),
      ErpApi.get('/ubicaciones').catch(() => ({ data: [] })),
      ErpApi.get('/caja/ultima-tasa', { silent403: true }).catch(() => ({ data: {} }))
    ]);

    const ubicaciones = ubicRes.data || [];
    const ultimasTasas = tasasRes.data || {};
    const puedeVerTodas = Boolean(saldosRes.data?.puede_ver_todas);
    const categoriasGasto = saldosRes.data?.categorias_gasto || [
      'Pago a proveedor',
      'Gasto operativo',
      'Flete / transporte',
      'Personal / comisiones',
      'Retiro propietario',
      'Otro'
    ];

    const state = {
      ubicacion: puedeVerTodas ? '' : ubicFija || '',
      saldosData: saldosRes.data || { por_sucursal: [], resumen_monedas: {} },
      movimientos: [],
      pag: { page: 1, limit: 25 }
    };

    const pagWrap = $('#caja-pag', main);

    // Barra de sucursal
    const bar = $('#caja-branch-bar', main);
    if (puedeVerTodas) {
      bar.hidden = false;
      $('#caja-branch-pills-wrap', main).hidden = false;
    } else if (ubicFija) {
      bar.hidden = false;
      $('#caja-branch-fija', main).hidden = false;
      const mia = ubicaciones.find((u) => u.id_ubicacion === ubicFija);
      $('#caja-branch-fija-label', main).textContent = `Caja de tu sucursal: ${mia?.nombre || ubicFija}`;
    }

    function renderBranchPills() {
      if (!puedeVerTodas) return;
      const wrap = $('#caja-branch-pills', main);
      wrap.innerHTML = [
        `<button type="button" class="rep-branch-pill ${!state.ubicacion ? 'active' : ''}" data-caja-ubi="">Todas las sedes</button>`,
        ...ubicaciones.map(
          (u) =>
            `<button type="button" class="rep-branch-pill ${state.ubicacion === u.id_ubicacion ? 'active' : ''}" data-caja-ubi="${esc(u.id_ubicacion)}">${esc(u.nombre)}</button>`
        )
      ].join('');
      wrap.querySelectorAll('[data-caja-ubi]').forEach((b) => {
        b.onclick = async () => {
          state.ubicacion = b.dataset.cajaUbi || '';
          state.pag.page = 1;
          renderBranchPills();
          await Promise.all([cargarSaldos(), cargarMovimientos()]);
        };
      });
    }

    function renderSaldos() {
      const d = state.saldosData;
      const res = d.resumen_monedas || {};
      $('#caja-kpi-usd', main).textContent = money(res.USD || 0, 'USD');
      $('#caja-kpi-cop', main).textContent = money(res.COP || 0, 'COP');
      $('#caja-kpi-ves', main).textContent = money(res.VES || 0, 'VES');
      $('#caja-kpi-usdt', main).textContent = money(res.USDT || 0, 'USDT');

      const grid = $('#caja-saldos-grid', main);
      const sucursales = d.por_sucursal || [];
      grid.innerHTML =
        sucursales
          .map((s) => {
            const metodosHtml = (s.detalle_metodos || []).length
              ? s.detalle_metodos
                  .map(
                    (m) => `
                  <div class="caja-method-row">
                    <span><span class="badge">${esc(m.moneda)}</span> ${esc(m.metodo_pago)}</span>
                    <strong>${money(m.saldo_original, m.moneda)}</strong>
                  </div>`
                  )
                  .join('')
              : '<div class="caption" style="margin:6px 0">Sin saldo disponible en esta sede.</div>';

            return `
              <article class="rep-branch-card">
                <div>
                  <div class="rep-branch-card-head">
                    <div>
                      <h3>${esc(s.ubicacion_nombre)}</h3>
                      <span class="caption">Saldo real por moneda y método</span>
                    </div>
                    <button type="button" class="inline-link" data-origen-sede="${esc(s.id_ubicacion)}" data-origen-nom="${esc(s.ubicacion_nombre)}">Ver origen</button>
                  </div>
                  <div class="caja-methods-list">${metodosHtml}</div>
                </div>
                ${
                  puedeTrasladar && (s.detalle_metodos || []).some((m) => m.saldo_original > 0)
                    ? `<button type="button" class="button secondary small" data-retirar-sede="${esc(s.id_ubicacion)}" style="width:100%;margin-top:12px">⇄ Retirar / Trasladar de esta sede</button>`
                    : ''
                }
              </article>`;
          })
          .join('') || '<div class="empty">Sin sucursales configuradas.</div>';

      grid.querySelectorAll('[data-retirar-sede]').forEach((btn) => {
        btn.onclick = () => abrirModalMovimiento('traslado_caja', { origenPreseleccionado: btn.dataset.retirarSede });
      });
      grid.querySelectorAll('[data-origen-sede]').forEach((btn) => {
        btn.onclick = () => abrirModalOrigen(btn.dataset.origenSede, btn.dataset.origenNom);
      });
    }

    async function abrirModalOrigen(idUbic, nombreUbic) {
      try {
        const r = await ErpApi.get(`/caja/origen?ubicacion=${encodeURIComponent(idUbic)}`);
        const d = r.data || {};
        const renderGrupo = (lista, signo, vacio) =>
          (lista || []).length
            ? lista
                .map(
                  (x) => `
                <div class="caja-method-row">
                  <span><span class="badge">${esc(x.moneda)}</span> ${esc(x.metodo_pago)}${x.tipo ? ` · ${esc(TIPO_META[x.tipo]?.label || x.tipo)}` : ''} (${num(x.cantidad)})</span>
                  <strong>${signo} ${money(x.total_original, x.moneda)}</strong>
                </div>`
                )
                .join('')
            : `<div class="caption">${vacio}</div>`;

        openModal(
          `
          <h2>Origen del saldo · ${esc(nombreUbic)}</h2>
          <p class="caption" style="margin-top:0">Desglose exacto de dónde sale el dinero acumulado en esta sede.</p>

          <div style="display:grid;gap:14px">
            <div>
              <h3 style="font-size:13px;margin:0 0 6px;color:#15803D">(+) Cobros de ventas</h3>
              <div class="caja-methods-list">${renderGrupo(d.ventas_cobradas, '+', 'Sin cobros de ventas en esta sede.')}</div>
            </div>
            <div>
              <h3 style="font-size:13px;margin:0 0 6px;color:#1153ED">(+) Entradas en Caja (Repuestos / Servicios / Fondos / Traslados recibidos)</h3>
              <div class="caja-methods-list">${renderGrupo(d.caja_entradas, '+', 'Sin entradas directas en caja.')}</div>
            </div>
            <div>
              <h3 style="font-size:13px;margin:0 0 6px;color:#B91C1C">(−) Salidas en Caja (Gastos / Pagos externos / Retiros enviados)</h3>
              <div class="caja-methods-list">${renderGrupo(d.caja_salidas, '−', 'Sin egresos ni retiros registrados.')}</div>
            </div>
          </div>

          <div class="form-footer">
            <button type="button" class="button secondary" onclick="closeModal()">Cerrar</button>
          </div>
        `,
          { maxWidth: '580px' }
        );
      } catch (err) {
        toast(err.message, true);
      }
    }

    function renderMovimientos() {
      const tb = $('#tbody-caja', main);
      if (!tb) return;
      tb.innerHTML =
        state.movimientos
          .map((m, idx) => {
            const meta = TIPO_META[m.tipo] || { label: m.tipo, badge: 'badge', signo: '' };
            let ruta = '—';
            if (m.tipo === 'traslado_caja') {
              ruta = `${esc(m.origen_nombre || m.fk_ubicacion_origen)} → <strong>${esc(m.destino_nombre || m.fk_ubicacion_destino)}</strong>`;
            } else if (m.tipo === 'egreso_gasto') {
              ruta = `${esc(m.origen_nombre || m.fk_ubicacion_origen)} → <span class="caption">Externo</span>`;
            } else {
              ruta = `<strong>${esc(m.destino_nombre || m.fk_ubicacion_destino)}</strong>`;
            }

            const subConcepto = [m.categoria_gasto, m.responsable ? `Resp: ${m.responsable}` : null, m.referencia ? `Ref: ${m.referencia}` : null]
              .filter(Boolean)
              .join(' · ');

            return `
              <tr>
                <td data-label="N° / Fecha"><strong>${esc(m.numero_movimiento)}</strong><small>${date(m.fecha)}</small></td>
                <td data-label="Tipo"><span class="${meta.badge}">${esc(meta.label)}</span></td>
                <td data-label="Sede / Ruta">${ruta}</td>
                <td data-label="Concepto"><strong>${esc(m.concepto)}</strong>${subConcepto ? `<small>${esc(subConcepto)}</small>` : ''}</td>
                <td data-label="Moneda"><span class="badge">${esc(m.moneda)}</span><small>${esc(m.metodo_pago)}</small></td>
                <td data-label="Monto">
                  <strong>${meta.signo} ${money(m.monto, m.moneda)}</strong>
                  ${m.moneda !== 'USD' ? `<small>Equiv: ${money(m.monto_base, 'USD')}</small>` : ''}
                </td>
                <td data-label="Estado">
                  <span class="${m.estado === 'activo' ? 'badge-ok' : 'badge-err'}">${m.estado === 'activo' ? 'Activo' : 'Anulado'}</span>
                </td>
                <td data-label="Acciones" class="row-actions">
                  <div class="icon-action-group">
                    <button type="button" class="icon-action-btn" data-caja-print="${idx}" title="Imprimir comprobante" aria-label="Imprimir">${ErpIcon('printer', 16)}</button>
                    <button type="button" class="icon-action-btn" data-caja-pdf="${idx}" title="Compartir o descargar PDF" aria-label="PDF">${ErpIcon('share', 16)}</button>
                    <button type="button" class="icon-action-btn wa" data-caja-wa="${idx}" title="Enviar por WhatsApp" aria-label="WhatsApp">${ErpIcon('whatsapp', 16)}</button>
                    ${
                      puedeAnular && m.estado === 'activo'
                        ? `<button type="button" class="icon-action-btn danger" data-caja-anular="${m.id_mov_caja}" data-num="${esc(m.numero_movimiento)}" title="Anular movimiento" aria-label="Anular movimiento">${ErpIcon('ban', 16)}</button>`
                        : ''
                    }
                  </div>
                </td>
              </tr>`;
          })
          .join('') || '<tr><td colspan="8" class="empty">No hay movimientos de caja registrados con estos filtros.</td></tr>';

      tb.querySelectorAll('[data-caja-print]').forEach((b) => {
        b.onclick = () => {
          const item = state.movimientos[Number(b.dataset.cajaPrint)];
          if (item) ErpComprobantes.imprimirMovimientoCaja(item);
        };
      });
      tb.querySelectorAll('[data-caja-pdf]').forEach((b) => {
        b.onclick = () => {
          const item = state.movimientos[Number(b.dataset.cajaPdf)];
          if (item) ErpComprobantes.compartirPdfMovimientoCaja(item);
        };
      });
      tb.querySelectorAll('[data-caja-wa]').forEach((b) => {
        b.onclick = () => {
          const item = state.movimientos[Number(b.dataset.cajaWa)];
          if (item) ErpComprobantes.whatsappMovimientoCaja(item);
        };
      });
      tb.querySelectorAll('[data-caja-anular]').forEach((b) => {
        b.onclick = async () => {
          const okConf = await ErpAlert.confirmar({
            titulo: `¿Anular movimiento ${b.dataset.num}?`,
            mensaje: '¿Estás seguro de que deseas anular este movimiento de caja?',
            detalle: 'El saldo de las sedes involucradas se recalculará automáticamente y quedará registrado en auditoría.',
            textoConfirmar: 'Sí, anular',
            peligro: true
          });
          if (!okConf) return;
          try {
            await ErpApi.post(`/caja/movimientos/${b.dataset.cajaAnular}/anular`, {});
            toast(`Movimiento ${b.dataset.num} anulado.`);
            await Promise.all([cargarSaldos(), cargarMovimientos()]);
          } catch (err) {
            toast(err.message, true);
          }
        };
      });
    }

    async function cargarSaldos() {
      const qs = state.ubicacion ? `?ubicacion=${encodeURIComponent(state.ubicacion)}` : '';
      const r = await ErpApi.get('/caja/saldos' + qs);
      state.saldosData = r.data || { por_sucursal: [], resumen_monedas: {} };
      renderSaldos();
    }

    async function cargarMovimientos() {
      const qs = new URLSearchParams({
        page: String(state.pag.page),
        limit: String(state.pag.limit)
      });
      if (state.ubicacion) qs.set('ubicacion', state.ubicacion);
      const q = $('#caja-q', main)?.value.trim();
      const tipo = $('#caja-tipo', main)?.value;
      const mon = $('#caja-moneda', main)?.value;
      const desde = $('#caja-desde', main)?.value;
      const hasta = $('#caja-hasta', main)?.value;
      if (q) qs.set('busqueda', q);
      if (tipo) qs.set('tipo', tipo);
      if (mon) qs.set('moneda', mon);
      if (desde) qs.set('desde', desde);
      if (hasta) qs.set('hasta', hasta);

      try {
        const r = await ErpApi.get('/caja/movimientos?' + qs.toString());
        state.movimientos = r.data || [];
        renderMovimientos();
        ErpPaginacion.render(pagWrap, r.paginacion, ({ page, limit }) => {
          state.pag.page = page;
          state.pag.limit = limit;
          cargarMovimientos();
        });
      } catch (err) {
        toast(err.message, true);
      }
    }

    function obtenerSaldoLocal(idUbic, moneda, metodo) {
      const suc = (state.saldosData.por_sucursal || []).find((s) => s.id_ubicacion === idUbic);
      if (!suc) return 0;
      const row = (suc.detalle_metodos || []).find((m) => m.moneda === moneda && m.metodo_pago === metodo);
      return row ? Number(row.saldo_original || 0) : 0;
    }

    function abrirModalMovimiento(tipo, { origenPreseleccionado = null } = {}) {
      const titulos = {
        ingreso_servicio: {
          h2: 'Registrar ingreso (Repuestos / Servicio)',
          sub: 'Venta genérica sin descontar inventario. El dinero suma al instante a la caja de la sucursal.'
        },
        egreso_gasto: {
          h2: 'Registrar egreso / gasto de caja',
          sub: 'Salida de dinero sin sucursal destino (ej. pago a Empire, flete, gasto operativo o retiro).'
        },
        traslado_caja: {
          h2: 'Retirar / Trasladar dinero entre sedes',
          sub: 'El dinero se descuenta al instante de la sucursal origen y aparece inmediatamente en la sede destino.'
        },
        fondo_inicial: {
          h2: 'Registrar fondo inicial / reposición',
          sub: 'Inyecta efectivo o saldo base a la caja chica de una sucursal.'
        }
      };

      const info = titulos[tipo];
      const esIngreso = tipo === 'ingreso_servicio' || tipo === 'fondo_inicial';
      const esEgreso = tipo === 'egreso_gasto';
      const esTraslado = tipo === 'traslado_caja';

      const origenDef =
        origenPreseleccionado ||
        state.ubicacion ||
        ubicFija ||
        ubicaciones.find((u) => !/principal/i.test(u.id_ubicacion))?.id_ubicacion ||
        ubicaciones[0]?.id_ubicacion ||
        '';
      const destinoDef =
        ubicaciones.find((u) => /principal/i.test(u.id_ubicacion))?.id_ubicacion ||
        ubicaciones.find((u) => u.id_ubicacion !== origenDef)?.id_ubicacion ||
        ubicaciones[0]?.id_ubicacion ||
        '';

      const optsUbic = (sel) =>
        ubicaciones
          .map((u) => `<option value="${esc(u.id_ubicacion)}" ${u.id_ubicacion === sel ? 'selected' : ''}>${esc(u.nombre)}</option>`)
          .join('');

      const bloqueUbicaciones = esTraslado
        ? `
          <div class="form-grid">
            <label>Sucursal de donde se retira
              <select id="cm-origen" ${ubicFija && !puedeVerTodas ? 'disabled' : ''}>${optsUbic(origenDef)}</select>
            </label>
            <label>Sede donde ingresa el dinero
              <select id="cm-destino">${optsUbic(destinoDef)}</select>
            </label>
          </div>`
        : esEgreso
          ? `
          <div class="form-grid">
            <label>Sucursal de donde sale el dinero
              <select id="cm-origen" ${ubicFija && !puedeVerTodas ? 'disabled' : ''}>${optsUbic(origenDef)}</select>
            </label>
            <label>Categoría del gasto
              <select id="cm-categoria">
                ${categoriasGasto.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}
              </select>
            </label>
          </div>`
          : `
          <label>Sucursal donde ingresa el dinero
            <select id="cm-destino" ${ubicFija && !puedeVerTodas ? 'disabled' : ''}>${optsUbic(state.ubicacion || ubicFija || ubicaciones[0]?.id_ubicacion || '')}</select>
          </label>`;

      openModal(
        `
        <h2>${esc(info.h2)}</h2>
        <p>${esc(info.sub)}</p>

        <form id="form-caja-mov" class="modal-form" novalidate>
          ${bloqueUbicaciones}

          <div class="form-grid">
            <label>Moneda
              <select id="cm-moneda">${ErpMoneda.opcionesMonedaHtml('USD')}</select>
            </label>
            <label>Método de pago
              <select id="cm-metodo">${ErpMoneda.opcionesMetodoHtml('efectivo')}</select>
            </label>
          </div>

          ${
            esEgreso || esTraslado
              ? `<div class="conversion-box" id="cm-disp-box" style="margin-top:0">
                   <span>Disponible en esta caja</span>
                   <strong id="cm-disp-val">USD 0,00</strong>
                 </div>`
              : ''
          }

          ${
            esTraslado
              ? `<div class="caja-cupo-row">
                   <button type="button" class="button secondary small" id="cm-btn-vaciar">Vaciar caja completa</button>
                   <div class="caja-cupo-inline">
                     <span>o dejar cupo de:</span>
                     <input type="number" step="0.01" min="0" id="cm-cupo" inputmode="decimal">
                     <button type="button" class="button secondary small" id="cm-btn-cupo">Calcular retiro</button>
                   </div>
                 </div>`
              : ''
          }

          <div class="form-grid">
            <label id="cm-tasa-wrap" hidden>Unidades por 1 USD
              <input type="number" step="0.01" min="0.01" id="cm-tasa" value="1.00" inputmode="decimal">
            </label>
            <label><span id="cm-monto-lbl">Monto (USD)</span>
              <input type="number" step="0.01" min="0.01" id="cm-monto" inputmode="decimal" required>
            </label>
          </div>

          <div class="conversion-box" id="cm-equiv" hidden></div>
          <div id="cm-tasa-alert" hidden></div>

          <label>${esIngreso ? 'Descripción del servicio o repuestos vendidos' : esEgreso ? 'Concepto del egreso (ej. Pago a Empire, flete, etc.)' : 'Observación del retiro / traslado'}
            <input type="text" id="cm-concepto" required maxlength="255" value="${esTraslado ? 'Retiro de caja hacia sede principal' : ''}">
          </label>

          <div class="form-grid">
            <label>${esTraslado ? 'Entregado a / Responsable (obligatorio)' : 'Responsable / Beneficiario (opcional)'}
              <input type="text" id="cm-resp" maxlength="120" ${esTraslado ? 'required' : ''}>
            </label>
            <label>Referencia (obligatoria en electrónicos)
              <input type="text" id="cm-ref" maxlength="100">
            </label>
          </div>

          <div class="error" id="cm-err" role="alert"></div>

          <div class="form-footer pos-footer">
            <button type="button" class="button secondary" onclick="closeModal()">Cancelar</button>
            <button type="submit" class="button" id="cm-submit">Guardar movimiento</button>
          </div>
        </form>
      `,
        { maxWidth: '580px' }
      );

      const selOrigen = $('#cm-origen');
      const selDestino = $('#cm-destino');
      const selMoneda = $('#cm-moneda');
      const selMetodo = $('#cm-metodo');
      const inpTasa = $('#cm-tasa');
      const tasaWrap = $('#cm-tasa-wrap');
      const inpMonto = $('#cm-monto');
      const lblMonto = $('#cm-monto-lbl');
      const equivBox = $('#cm-equiv');
      const tasaAlert = $('#cm-tasa-alert');
      const dispVal = $('#cm-disp-val');

      const actualizarVista = () => {
        const m = selMoneda.value;
        const met = selMetodo.value;
        const esUsd = m === 'USD';
        tasaWrap.hidden = esUsd;
        lblMonto.textContent = `Monto (${m})`;

        const tasa = esUsd ? 1 : Number(inpTasa.value || 0);
        const tasaOk = Number.isFinite(tasa) && tasa > 0;
        ErpAlert.mostrarAlertaTasa(tasaAlert, m, tasa, ErpMoneda.tasaSugerida(m, ultimasTasas));

        if (dispVal && selOrigen) {
          const disp = obtenerSaldoLocal(selOrigen.value, m, met);
          dispVal.textContent = money(disp, m);
        }

        const monto = Number(inpMonto.value || 0);
        if (!esUsd && tasaOk && monto > 0) {
          equivBox.hidden = false;
          equivBox.innerHTML = `<span>Equivalente en USD</span><strong>${money(ErpMoneda.aBase(monto, m, tasa), 'USD')}</strong>`;
        } else {
          equivBox.hidden = true;
        }
      };

      selMoneda.onchange = () => {
        const m = selMoneda.value;
        const sug = ErpMoneda.tasaSugerida(m, ultimasTasas);
        inpTasa.value = m === 'USD' ? '1.00' : sug ? sug.toFixed(2) : '';
        actualizarVista();
      };
      selMetodo.onchange = actualizarVista;
      if (selOrigen) selOrigen.onchange = actualizarVista;
      inpTasa.oninput = actualizarVista;
      inpMonto.oninput = actualizarVista;

      if (esTraslado) {
        $('#cm-btn-vaciar').onclick = () => {
          const disp = obtenerSaldoLocal(selOrigen.value, selMoneda.value, selMetodo.value);
          if (disp <= 0) {
            toast('No hay saldo disponible en esa moneda y método para retirar.', true);
            return;
          }
          inpMonto.value = disp.toFixed(2);
          actualizarVista();
        };
        $('#cm-btn-cupo').onclick = () => {
          const disp = obtenerSaldoLocal(selOrigen.value, selMoneda.value, selMetodo.value);
          const cupo = Math.max(0, Number($('#cm-cupo').value || 0));
          const retirar = Math.round((disp - cupo) * 100) / 100;
          if (retirar <= 0) {
            toast('El saldo disponible es menor o igual al cupo indicado.', true);
            return;
          }
          inpMonto.value = retirar.toFixed(2);
          actualizarVista();
        };
      }

      actualizarVista();

      $('#form-caja-mov').onsubmit = async (e) => {
        e.preventDefault();
        const errBox = $('#cm-err');
        errBox.style.display = 'none';

        const moneda = selMoneda.value;
        const metodo_pago = selMetodo.value;
        const tasa_cambio = moneda === 'USD' ? 1 : Number(inpTasa.value);
        const monto = Number(inpMonto.value);
        const concepto = $('#cm-concepto').value.trim();
        const responsable = $('#cm-resp').value.trim() || null;
        const referencia = $('#cm-ref').value.trim() || null;

        if (!Number.isFinite(monto) || monto <= 0) {
          errBox.textContent = 'Ingresa un monto válido mayor a 0.';
          errBox.style.display = 'block';
          return;
        }
        if (moneda !== 'USD' && (!Number.isFinite(tasa_cambio) || tasa_cambio <= 0)) {
          errBox.textContent = `Ingresa la tasa de cambio (unidades de ${moneda} por 1 USD).`;
          errBox.style.display = 'block';
          return;
        }
        if (!concepto || concepto.length < 3) {
          errBox.textContent = 'Escribe el concepto del movimiento.';
          errBox.style.display = 'block';
          return;
        }
        if (esTraslado && !responsable) {
          errBox.textContent = 'Indica el nombre de la persona que retira o recibe el dinero.';
          errBox.style.display = 'block';
          return;
        }

        const checkTasa = ErpAlert.evaluarTasaAtipica(moneda, tasa_cambio, ErpMoneda.tasaSugerida(moneda, ultimasTasas));
        if (checkTasa.atipica && !confirm(`${checkTasa.titulo}\n\n${checkTasa.mensaje}\n\n¿Deseas continuar con esta tasa?`)) {
          return;
        }

        const payload = {
          tipo,
          categoria_gasto: esEgreso ? $('#cm-categoria').value : null,
          fk_ubicacion_origen: selOrigen ? selOrigen.value : null,
          fk_ubicacion_destino: selDestino ? selDestino.value : null,
          moneda,
          metodo_pago,
          monto,
          tasa_cambio,
          concepto,
          responsable,
          referencia
        };

        const btn = $('#cm-submit');
        btn.disabled = true;
        try {
          const r = await ErpApi.post('/caja/movimientos', payload);
          const creado = r.data;
          closeModal();
          toast(`Movimiento ${creado.numero_movimiento} registrado correctamente.`);
          await Promise.all([cargarSaldos(), cargarMovimientos()]);
        } catch (err) {
          errBox.textContent = err.message;
          errBox.style.display = 'block';
        } finally {
          btn.disabled = false;
        }
      };
    }

    // Eventos botones principales
    const btnIngClick = $('#btn-caja-ingreso', main);
    if (btnIngClick) btnIngClick.onclick = () => abrirModalMovimiento('ingreso_servicio');
    $('#btn-caja-egreso', main).onclick = () => abrirModalMovimiento('egreso_gasto');
    $('#btn-caja-traslado', main).onclick = () => abrirModalMovimiento('traslado_caja');
    $('#btn-caja-fondo', main).onclick = () => abrirModalMovimiento('fondo_inicial');

    // Filtros historial
    const resetYCargar = () => {
      state.pag.page = 1;
      cargarMovimientos();
    };
    $('#caja-q', main).addEventListener('input', () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(resetYCargar, 250);
    });
    $('#caja-tipo', main).addEventListener('change', resetYCargar);
    $('#caja-moneda', main).addEventListener('change', resetYCargar);
    $('#caja-desde', main).addEventListener('change', resetYCargar);
    $('#caja-hasta', main).addEventListener('change', resetYCargar);

    $('#btn-caja-csv', main).onclick = () => {
      exportCSV(
        'movimientos_caja.csv',
        ['N° Movimiento', 'Fecha', 'Tipo', 'Categoría', 'Origen', 'Destino', 'Concepto', 'Responsable', 'Moneda', 'Método', 'Monto', 'Tasa', 'Equiv. USD', 'Estado'],
        state.movimientos.map((m) => [
          m.numero_movimiento,
          m.fecha,
          TIPO_META[m.tipo]?.label || m.tipo,
          m.categoria_gasto || '',
          m.origen_nombre || m.fk_ubicacion_origen || '',
          m.destino_nombre || m.fk_ubicacion_destino || '',
          m.concepto,
          m.responsable || '',
          m.moneda,
          m.metodo_pago,
          m.monto,
          m.tasa_cambio,
          m.monto_base,
          m.estado
        ])
      );
    };

    renderBranchPills();
    renderSaldos();
    await cargarMovimientos();
  }

  return { render };
})();
