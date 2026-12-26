/* Vista modular: Ventas / POS (listado, filtros y orquestación de modales) */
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

    const subMonedaVenta = (v, montoUsd) => {
      if (!(Number(montoUsd) > 0)) return '';
      const monP = v.moneda_pactada || 'USD';
      const tasaP = Number(v.tasa_pactada || 0);
      if (monP !== 'USD' && tasaP > 0) {
        return `<small>${money(ErpMoneda.desdeBase(montoUsd, monP, tasaP), monP)} · Tasa ${formatearNumeroInput(tasaP)}</small>`;
      }
      return subCop(montoUsd);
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
            <td data-label="Total"><strong>${money(v.total_base, v.moneda_base)}</strong>${subMonedaVenta(v, v.total_base)}</td>
            <td data-label="Saldo">${Number(v.saldo_base) > 0 ? `<span class="badge-warn">${money(v.saldo_base, v.moneda_base)}</span>${subMonedaVenta(v, v.saldo_base)}` : money(v.saldo_base, v.moneda_base)}</td>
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
        b.onclick = () => VentasDetalle.abrirModal(b.dataset.verVenta, tasaCopRef);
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
      btnRapida.onclick = () => VentasRapida.abrirModal(ubicaciones);
    }
    if (btnNueva && puedeCrear) {
      btnNueva.onclick = () => VentasPos.abrirModal(ubicaciones);
    }
  }

  return {
    render,
    abrirModalNuevaVenta: (...args) => VentasPos.abrirModal(...args)
  };
})();
