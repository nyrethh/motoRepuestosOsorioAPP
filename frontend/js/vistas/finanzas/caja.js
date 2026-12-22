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
      tab: 'saldos',
      ubicacion: puedeVerTodas ? '' : ubicFija || '',
      saldosData: saldosRes.data || { por_sucursal: [], resumen_monedas: {} },
      movimientos: [],
      pag: { page: 1, limit: 25 },
      cierreFecha: new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Caracas' }).format(new Date()),
      cierreData: null,
      cierresHist: [],
      cierresPag: { page: 1, limit: 20 }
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
          state.cierresPag.page = 1;
          renderBranchPills();
          const tareas = [cargarSaldos(), cargarMovimientos()];
          if (state.tab === 'cierre') tareas.push(cargarCierreDia());
          if (state.tab === 'historial') tareas.push(cargarHistorialCierres());
          await Promise.all(tareas);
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

    // Pestañas: Saldos y movimientos / Cierre del día / Historial de cierres
    const paneSaldos = $('#caja-pane-saldos', main);
    const paneCierre = $('#caja-pane-cierre', main);
    const paneHist = $('#caja-pane-historial', main);
    const tabsBtns = main.querySelectorAll('#caja-tabs [data-caja-tab]');
    const inpFechaCierre = $('#cierre-fecha', main);
    const btnCierrePrint = $('#btn-cierre-print', main);
    const btnCierrePdf = $('#btn-cierre-pdf', main);
    const btnCierreWa = $('#btn-cierre-wa', main);

    if (btnCierrePrint) btnCierrePrint.innerHTML = ErpIcon('printer', 16);
    if (btnCierrePdf) btnCierrePdf.innerHTML = ErpIcon('share', 16);
    if (btnCierreWa) btnCierreWa.innerHTML = ErpIcon('whatsapp', 16);
    if (inpFechaCierre) inpFechaCierre.value = state.cierreFecha;

    const arqBox = $('#cierre-arqueo-box', main);
    if (arqBox && !puedeOperar) arqBox.hidden = true;

    const btnArqOtras = $('#btn-arq-otras', main);
    const wrapArqOtras = $('#arq-otras-monedas', main);
    if (btnArqOtras && wrapArqOtras) {
      btnArqOtras.onclick = () => {
        const vaAbrir = wrapArqOtras.hidden;
        wrapArqOtras.hidden = !vaAbrir;
        btnArqOtras.textContent = vaAbrir ? '− Ocultar VES y USDT' : '+ Mostrar VES y USDT';
      };
    }

    ['#arq-usd', '#arq-cop', '#arq-ves', '#arq-usdt'].forEach((sel) => {
      vincularInputNumerico($(sel, main));
    });

    const activarTabCaja = async (tab) => {
      state.tab = tab;
      tabsBtns.forEach((b) => b.classList.toggle('active', b.dataset.cajaTab === tab));
      paneSaldos.hidden = tab !== 'saldos';
      paneCierre.hidden = tab !== 'cierre';
      paneHist.hidden = tab !== 'historial';
      if (tab === 'cierre') await cargarCierreDia();
      if (tab === 'historial') await cargarHistorialCierres();
    };

    tabsBtns.forEach((b) => {
      b.onclick = () => activarTabCaja(b.dataset.cajaTab);
    });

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
      if ((d.cierres_previos || []).length) {
        const ult = d.cierres_previos[0];
        ErpAlert.renderLista(prevWrap, [
          {
            tipo: 'info',
            titulo: `Ya existe un cierre guardado (${ult.numero_cierre})`,
            mensaje: `Registrado por ${ult.usuario_login} (${date(ult.creado_en)}). Puedes consultar el historial o registrar un nuevo corte si hubo movimientos posteriores.`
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
            <td data-label="Total"><strong>${money(c.total_base, c.moneda_base || 'USD')}</strong></td>
            <td data-label="Abono inicial">${money(c.abonado_base, c.moneda_base || 'USD')}</td>
            <td data-label="Saldo pendiente"><span class="badge-warn">${money(c.saldo_base, c.moneda_base || 'USD')}</span></td>
          </tr>`
          )
          .join('') || '<tr><td colspan="6" class="empty">No se emitieron facturas a crédito en esta fecha.</td></tr>';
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

    ['#arq-usd', '#arq-cop', '#arq-ves', '#arq-usdt'].forEach((sel) => {
      const el = $(sel, main);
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

    renderBranchPills();
    renderSaldos();
    await cargarMovimientos();
  }

  return { render };
})();
