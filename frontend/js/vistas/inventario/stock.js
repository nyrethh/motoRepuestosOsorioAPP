/* Vista modular: Stock por ubicación y Kardex (módulo Inventario) */
globalThis.VistaStock = (function () {
  let stockDebounce = null;
  let kardexDebounce = null;

  async function render(main) {
    const html = await loadView('/views/inventario/stock.html');
    main.innerHTML = html;

    const puedeEntrada = tienePermiso('compras.crear');
    const puedeTraslado = tienePermiso('traslados.crear');

    const btnEntrada = $('#inv-btn-entrada', main);
    const btnTraslado = $('#inv-btn-traslado', main);
    if (btnEntrada && puedeEntrada) btnEntrada.hidden = false;
    if (btnTraslado && puedeTraslado) btnTraslado.hidden = false;

    const kardexPag = { page: 1, limit: 25 };
    const kardexPagWrap = $('#kardex-pag', main);

    const [stockRes, ubicRes, kardexRes] = await Promise.all([
      ErpApi.get('/inventario/stock'),
      ErpApi.get('/ubicaciones'),
      ErpApi.get(`/inventario/movimientos?page=1&limit=${kardexPag.limit}`)
    ]);

    const todasUbicaciones = ubicRes.data || [];
    const ubicFija = S?.user?.fk_ubicacion || null;
    const ubicaciones = ubicFija
      ? todasUbicaciones.filter((u) => u.id_ubicacion === ubicFija)
      : todasUbicaciones;
    let stockActual = stockRes.data || [];
    let kardexActual = kardexRes.data || [];

    // KPIs globales de stock
    const totalUnidades = stockActual.reduce((acc, s) => acc + Number(s.stock_total || 0), 0);
    const totalStockBajo = stockActual.filter((s) => s.stock_bajo).length;
    const totalPendientes = stockActual.reduce((acc, s) => acc + Number(s.unidades_pendientes || 0), 0);

    $('#kpi-stock-total', main).textContent = num(totalUnidades);
    $('#kpi-stock-variantes', main).textContent = num(stockActual.length);
    $('#kpi-stock-bajo', main).textContent = num(totalStockBajo);
    $('#kpi-stock-pend', main).textContent = num(totalPendientes);

    // Alertas inline de inventario (stock bajo y motos sin serial)
    const alertasInv = [];
    if (totalStockBajo > 0) {
      alertasInv.push({
        tipo: 'warning',
        titulo: `Alerta de stock bajo (${num(totalStockBajo)})`,
        mensaje: 'Algunas variantes alcanzaron su nivel mínimo. Revisa la reposición.',
        accionTexto: 'Filtrar stock bajo',
        accionId: 'inv-alerta-bajo'
      });
    }
    if (totalPendientes > 0) {
      alertasInv.push({
        tipo: 'info',
        titulo: `${num(totalPendientes)} moto(s) sin serial asignado`,
        mensaje: 'Identifica estas unidades en el módulo de Seriales antes de venderlas.',
        accionTexto: 'Ir a Seriales',
        accionId: 'inv-alerta-seriales'
      });
    }
    ErpAlert.renderLista($('#inv-alerts', main), alertasInv);
    const btnAlInvBajo = $('#inv-alerta-bajo', main);
    if (btnAlInvBajo) {
      btnAlInvBajo.onclick = () => {
        const chk = $('#inv-bajo', main);
        if (chk) {
          chk.checked = true;
          chk.dispatchEvent(new Event('change'));
        }
      };
    }
    const btnAlInvSer = $('#inv-alerta-seriales', main);
    if (btnAlInvSer) btnAlInvSer.onclick = () => go('seriales');

    // Cabecera dinámica de columnas por ubicación
    $('#thead-inv-stock', main).innerHTML = `
      <tr>
        <th>Producto / Variante</th>
        <th>Tipo</th>
        ${ubicaciones.map((u) => `<th>${esc(u.nombre)}</th>`).join('')}
        <th>Total</th>
        <th>Mín.</th>
        <th>Sin serial</th>
      </tr>
    `;

    // Poblar selector de ubicaciones en Kardex
    const selKUbi = $('#k-ubicacion', main);
    if (selKUbi) {
      if (ubicFija) {
        selKUbi.innerHTML = ubicaciones.map((u) => `<option value="${esc(u.id_ubicacion)}" selected>${esc(u.nombre)}</option>`).join('');
        selKUbi.disabled = true;
      } else {
        selKUbi.innerHTML = `
          <option value="">Todas las ubicaciones</option>
          ${ubicaciones.map((u) => `<option value="${esc(u.id_ubicacion)}">${esc(u.nombre)}</option>`).join('')}
        `;
      }
    }

    // Tabs Stock / Kardex
    const tabs = main.querySelectorAll('#inv-tabs [data-tab]');
    const panelStock = $('#panel-inv-stock', main);
    const panelKardex = $('#panel-inv-kardex', main);
    tabs.forEach((btn) => {
      btn.onclick = () => {
        tabs.forEach((t) => t.classList.toggle('active', t === btn));
        const tab = btn.dataset.tab;
        panelStock.hidden = tab !== 'stock';
        panelKardex.hidden = tab !== 'kardex';
      };
    });

    const pintarStock = (lista) => {
      const tb = $('#tbody-inv-stock', main);
      if (!tb) return;
      tb.innerHTML =
        lista
          .map((s) => {
            const varDesc = [s.cilindrada, s.color, s.anio_modelo].filter(Boolean).join(' · ') || 'Única';
            return `
              <tr>
                <td data-label="Producto">
                  <strong>${esc(s.producto_nombre)}</strong>
                  <small>${esc(s.fk_producto)} · ${esc(varDesc)}</small>
                </td>
                <td data-label="Tipo">
                  <span class="${s.requiere_serial ? 'badge' : 'badge warn'}">${s.requiere_serial ? 'Moto' : 'Accesorio'}</span>
                </td>
                ${ubicaciones
                  .map((u) => `<td data-label="${esc(u.nombre)}">${num(s.stock_por_ubicacion?.[u.id_ubicacion] || 0)}</td>`)
                  .join('')}
                <td data-label="Total">
                  ${s.stock_bajo ? `<span class="badge-warn">${num(s.stock_total)}</span>` : `<strong>${num(s.stock_total)}</strong>`}
                </td>
                <td data-label="Mín.">${num(s.stock_minimo)}</td>
                <td data-label="Sin serial">
                  ${s.unidades_pendientes > 0 ? `<span class="badge-warn">${num(s.unidades_pendientes)}</span>` : '0'}
                </td>
              </tr>`;
          })
          .join('') || `<tr><td colspan="${ubicaciones.length + 5}" class="empty">Sin stock registrado con estos filtros.</td></tr>`;
    };

    const pintarKardex = (lista) => {
      kardexActual = lista;
      const tb = $('#tbody-kardex', main);
      if (!tb) return;
      tb.innerHTML =
        lista
          .map((m) => {
            const varDesc = [m.cilindrada, m.color, m.anio_modelo].filter(Boolean).join(' · ');
            const subCodigo = [m.fk_producto, varDesc].filter(Boolean).join(' · ');
            const badgeCls = m.tipo === 'compra' ? 'badge' : m.tipo === 'venta' ? 'badge red' : 'badge warn';
            const tipoLabel = m.tipo === 'compra' ? 'Entrada' : m.tipo === 'venta' ? 'Venta' : 'Traslado';
            const serialesTxt = (m.seriales || []).length ? m.seriales.join(', ') : '—';
            return `
              <tr>
                <td data-label="Producto">
                  <strong>${esc(m.producto_nombre)}</strong>
                  <small>${esc(subCodigo)}</small>
                </td>
                <td data-label="Movimiento"><span class="${badgeCls}">${tipoLabel}</span></td>
                <td data-label="Origen → Destino">${esc(m.origen_nombre || m.origen || m.proveedor || 'Proveedor')} → <strong>${esc(m.destino_nombre || m.destino || 'Cliente')}</strong></td>
                <td data-label="Cantidad">
                  <strong>${num(m.cantidad)}</strong>
                  <small>${Number(m.cantidad) === 1 ? 'unidad' : 'unidades'}</small>
                </td>
                <td data-label="Seriales" class="serial-cell codigo">${esc(serialesTxt)}</td>
                <td data-label="Nota">${esc(m.nota || '—')}<small>${esc(m.actor || '')}</small></td>
                <td data-label="Fecha">${date(m.fecha)}</td>
              </tr>`;
          })
          .join('') || '<tr><td colspan="7" class="empty">Sin movimientos en el kardex con estos filtros.</td></tr>';
    };

    const pagStock = ErpPaginacion.crearPaginadorLocal($('#stock-pag', main), pintarStock, { limit: 10 });
    pagStock.setLista(stockActual);
    pintarKardex(kardexActual);

    // Filtros en vivo de Stock
    const cargarStockFiltrado = async () => {
      const qs = new URLSearchParams();
      const q = $('#inv-q', main)?.value.trim();
      if (q) qs.set('busqueda', q);
      if ($('#inv-bajo', main)?.checked) qs.set('solo_bajo', 'true');
      try {
        const r = await ErpApi.get('/inventario/stock?' + qs.toString());
        stockActual = r.data || [];
        pagStock.setLista(stockActual);
      } catch (err) {
        toast(err.message, true);
      }
    };

    $('#inv-q', main).addEventListener('input', () => {
      clearTimeout(stockDebounce);
      stockDebounce = setTimeout(cargarStockFiltrado, 220);
    });
    $('#inv-bajo', main).addEventListener('change', cargarStockFiltrado);

    // Filtros en vivo de Kardex
    const cargarKardexFiltrado = async () => {
      const qs = new URLSearchParams({ page: String(kardexPag.page), limit: String(kardexPag.limit) });
      const q = $('#k-q', main)?.value.trim();
      const tipo = $('#k-tipo', main)?.value;
      const ubi = $('#k-ubicacion', main)?.value;
      const desde = $('#k-desde', main)?.value;
      const hasta = $('#k-hasta', main)?.value;
      if (q) qs.set('busqueda', q);
      if (tipo) qs.set('tipo', tipo);
      if (ubi) qs.set('ubicacion', ubi);
      if (desde) qs.set('desde', desde);
      if (hasta) qs.set('hasta', hasta);
      try {
        const r = await ErpApi.get('/inventario/movimientos?' + qs.toString());
        pintarKardex(r.data || []);
        ErpPaginacion.render(kardexPagWrap, r.paginacion, ({ page, limit }) => {
          kardexPag.page = page;
          kardexPag.limit = limit;
          cargarKardexFiltrado();
        });
      } catch (err) {
        toast(err.message, true);
      }
    };

    ErpPaginacion.render(kardexPagWrap, kardexRes.paginacion, ({ page, limit }) => {
      kardexPag.page = page;
      kardexPag.limit = limit;
      cargarKardexFiltrado();
    });

    const resetYCargarKardex = () => {
      kardexPag.page = 1;
      cargarKardexFiltrado();
    };

    $('#k-q', main).addEventListener('input', () => {
      clearTimeout(kardexDebounce);
      kardexDebounce = setTimeout(resetYCargarKardex, 220);
    });
    $('#k-tipo', main).addEventListener('change', resetYCargarKardex);
    $('#k-ubicacion', main).addEventListener('change', resetYCargarKardex);
    $('#k-desde', main).addEventListener('change', resetYCargarKardex);
    $('#k-hasta', main).addEventListener('change', resetYCargarKardex);

    // Exportar CSV
    $('#inv-csv', main).onclick = () => {
      exportCSV(
        'stock_ubicaciones.csv',
        ['Código', 'Producto', 'Variante', 'Tipo', ...ubicaciones.map((u) => u.nombre), 'Total', 'Stock mínimo', 'Sin serial'],
        stockActual.map((s) => [
          s.fk_producto,
          s.producto_nombre,
          [s.cilindrada, s.color, s.anio_modelo].filter(Boolean).join(' / ') || 'Única',
          s.requiere_serial ? 'Moto' : 'Accesorio',
          ...ubicaciones.map((u) => Number(s.stock_por_ubicacion?.[u.id_ubicacion] || 0)),
          s.stock_total,
          s.stock_minimo,
          s.unidades_pendientes
        ])
      );
    };

    $('#k-csv', main).onclick = () => {
      exportCSV(
        'kardex_inventario.csv',
        ['Fecha', 'Tipo', 'Producto', 'Código', 'Origen', 'Destino', 'Cantidad', 'Seriales', 'Nota', 'Actor'],
        kardexActual.map((m) => [
          m.fecha,
          m.tipo,
          m.producto_nombre,
          m.fk_producto,
          m.origen_nombre || m.origen || m.proveedor || 'Proveedor',
          m.destino_nombre || m.destino || 'Cliente',
          m.cantidad,
          (m.seriales || []).join(', '),
          m.nota,
          m.actor
        ])
      );
    };

    // Accesos directos a modales de Entradas y Traslados
    if (btnEntrada && puedeEntrada) {
      btnEntrada.onclick = () => VistaEntradas.abrirModalRegistrarEntrada(ubicaciones);
    }
    if (btnTraslado && puedeTraslado) {
      btnTraslado.onclick = () => VistaTraslados.abrirModalRegistrarTraslado(ubicaciones);
    }
  }

  return { render };
})();
