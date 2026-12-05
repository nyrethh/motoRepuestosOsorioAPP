/* Vista modular: Reportes gerenciales (módulo Administración) */
globalThis.VistaReportes = (function () {
  async function render(main) {
    const html = await loadView('/views/administracion/reportes.html');
    main.innerHTML = html;

    const [venRes, cobRes, rentRes, valRes] = await Promise.all([
      ErpApi.get('/reportes/ventas'),
      ErpApi.get('/reportes/cobranzas'),
      ErpApi.get('/reportes/rentabilidad'),
      ErpApi.get('/reportes/valor-inventario')
    ]);

    const ven = venRes.data || {};
    const cob = cobRes.data || [];
    const rent = rentRes.data || [];
    const val = valRes.data || { resumen_total: {}, por_ubicacion: [] };

    const totalIngresos = rent.reduce((a, r) => a + Number(r.ingresos_base || 0), 0);
    const totalUtilidad = rent.reduce((a, r) => a + Number(r.utilidad_base || 0), 0);

    // KPIs
    $('#rep-kpi-costo', main).textContent = money(val.resumen_total?.valor_costo_base);
    $('#rep-kpi-unidades', main).textContent = `${num(val.resumen_total?.total_unidades)} unidades en stock`;
    $('#rep-kpi-venta', main).textContent = money(val.resumen_total?.valor_venta_base);
    $('#rep-kpi-ingresos', main).textContent = money(totalIngresos);
    $('#rep-kpi-utilidad', main).textContent = money(totalUtilidad);

    // Tabs
    const tabs = main.querySelectorAll('#rep-tabs [data-tab]');
    const panels = {
      inventario: $('#rep-panel-inventario', main),
      ventas: $('#rep-panel-ventas', main),
      rentabilidad: $('#rep-panel-rentabilidad', main)
    };
    tabs.forEach((btn) => {
      btn.onclick = () => {
        tabs.forEach((t) => t.classList.toggle('active', t === btn));
        const active = btn.dataset.tab;
        Object.entries(panels).forEach(([k, el]) => {
          if (el) el.hidden = k !== active;
        });
      };
    });

    // Tabla Valor inventario
    const porUbicInv = val.por_ubicacion || [];
    $('#rep-tbody-inv', main).innerHTML =
      porUbicInv
        .map(
          (u) => `
        <tr>
          <td data-label="Ubicación"><strong>${esc(u.ubicacion_nombre)}</strong></td>
          <td data-label="Unidades">${num(u.total_unidades)}</td>
          <td data-label="Valor costo">${money(u.valor_costo_base)}</td>
          <td data-label="Valor venta"><strong>${money(u.valor_venta_base)}</strong></td>
        </tr>`
        )
        .join('') || '<tr><td colspan="4" class="empty">Sin stock valorado.</td></tr>';

    // Tabla Ventas por ubicación
    const porUbicVen = ven.por_ubicacion || [];
    $('#rep-tbody-ven', main).innerHTML =
      porUbicVen
        .map(
          (r) => `
        <tr>
          <td data-label="Ubicación"><strong>${esc(r.ubicacion_nombre)}</strong></td>
          <td data-label="Cant.">${num(r.cantidad_ventas)}</td>
          <td data-label="Total USD"><strong>${money(r.total_base)}</strong></td>
        </tr>`
        )
        .join('') || '<tr><td colspan="3" class="empty">Sin ventas registradas.</td></tr>';

    // Tabla Cobranzas
    $('#rep-tbody-cob', main).innerHTML =
      cob
        .map(
          (r) => `
        <tr>
          <td data-label="Método">${esc(r.metodo_pago)}</td>
          <td data-label="Moneda"><span class="badge">${esc(r.moneda)}</span></td>
          <td data-label="Original">${money(r.total_moneda_original, r.moneda)}</td>
          <td data-label="Equiv. USD"><strong>${money(r.total_base)}</strong></td>
        </tr>`
        )
        .join('') || '<tr><td colspan="4" class="empty">Sin cobros registrados.</td></tr>';

    // Tabla Rentabilidad
    $('#rep-tbody-rent', main).innerHTML =
      rent
        .map(
          (r) => `
        <tr>
          <td data-label="Producto"><strong>${esc(r.producto_nombre)}</strong></td>
          <td data-label="Unidades">${num(r.unidades_vendidas)}</td>
          <td data-label="Ingresos">${money(r.ingresos_base)}</td>
          <td data-label="Costo est.">${money(r.costo_estimado_base)}</td>
          <td data-label="Utilidad"><strong>${money(r.utilidad_base)}</strong></td>
        </tr>`
        )
        .join('') || '<tr><td colspan="5" class="empty">Sin ventas registradas.</td></tr>';

    // Exportar CSV
    $('#rep-csv-inv', main).onclick = () =>
      exportCSV(
        'reporte_valor_inventario.csv',
        ['Ubicación', 'Unidades', 'Valor costo USD', 'Valor venta USD'],
        porUbicInv.map((u) => [u.ubicacion_nombre, u.total_unidades, u.valor_costo_base, u.valor_venta_base])
      );

    $('#rep-csv-ven', main).onclick = () =>
      exportCSV(
        'reporte_ventas_ubicacion.csv',
        ['Ubicación', 'Cantidad ventas', 'Total USD'],
        porUbicVen.map((r) => [r.ubicacion_nombre, r.cantidad_ventas, r.total_base])
      );

    $('#rep-csv-cob', main).onclick = () =>
      exportCSV(
        'reporte_cobranzas.csv',
        ['Método', 'Moneda', 'Total original', 'Equivalente USD'],
        cob.map((r) => [r.metodo_pago, r.moneda, r.total_moneda_original, r.total_base])
      );

    $('#rep-csv-rent', main).onclick = () =>
      exportCSV(
        'reporte_rentabilidad.csv',
        ['Producto', 'Unidades vendidas', 'Ingresos USD', 'Costo estimado USD', 'Utilidad USD'],
        rent.map((r) => [r.producto_nombre, r.unidades_vendidas, r.ingresos_base, r.costo_estimado_base, r.utilidad_base])
      );
  }

  return { render };
})();
