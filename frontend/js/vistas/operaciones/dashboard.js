/* Vista modular: Dashboard / Vista general */
globalThis.VistaDashboard = (function () {
  async function render(main) {
    const html = await loadView('/views/operaciones/dashboard.html');
    main.innerHTML = html;

    const btnVenta = $('#dash-btn-venta', main);
    const btnEntrada = $('#dash-btn-entrada', main);
    if (btnVenta && tienePermiso('ventas.crear')) {
      btnVenta.hidden = false;
      btnVenta.onclick = () => VistaVentas.abrirModalNuevaVenta();
    }
    if (btnEntrada && tienePermiso('compras.crear')) {
      btnEntrada.hidden = false;
      btnEntrada.onclick = () => VistaEntradas.abrirModalRegistrarEntrada();
    }
    const linkInv = $('#dash-link-inv', main);
    const linkVen = $('#dash-link-ven', main);
    if (linkInv && tienePermiso('inventario.ver')) linkInv.hidden = false;
    if (linkVen && tienePermiso('ventas.ver')) linkVen.hidden = false;

    const res = await ErpApi.get('/dashboard/resumen');
    const d = res.data;
    const moneda = d.moneda_base || 'USD';
    const totalMotos = (d.stock_por_ubicacion || []).reduce((a, u) => a + Number(u.motos_disponibles || 0), 0);

    // KPIs
    $('#dash-ventas-mes', main).textContent = money(d.ventas.ventas_mes_monto, moneda);
    $('#dash-ventas-sub', main).textContent = `${num(d.ventas.ventas_mes_cantidad)} ventas · Hoy: ${money(d.ventas.ventas_dia_monto, moneda)}`;
    $('#dash-cxc', main).textContent = money(d.cxc.saldo_pendiente, moneda);
    $('#dash-cxc-sub', main).textContent = `${num(d.cxc.facturas_pendientes)} factura(s) pendiente(s)`;
    $('#dash-cxp', main).textContent = money(d.cxp.saldo_pendiente, moneda);
    $('#dash-cxp-sub', main).textContent = `${num(d.cxp.compras_pendientes)} compra(s) pendiente(s)`;
    $('#dash-motos', main).textContent = num(totalMotos);
    $('#dash-motos-sub', main).innerHTML = `Sin serial: <strong>${num(d.unidades_pendientes_identificar)}</strong> · Stock bajo: <strong>${num(d.cantidad_stock_bajo)}</strong>`;

    // Alertas operativas inline (stock bajo y motos pendientes por serializar)
    const alertasDash = [];
    if (Number(d.cantidad_stock_bajo) > 0) {
      alertasDash.push({
        tipo: 'warning',
        titulo: `Stock bajo en ${num(d.cantidad_stock_bajo)} producto(s)`,
        mensaje: 'Hay variantes por debajo o igual al stock mínimo configurado.',
        accionTexto: tienePermiso('inventario.ver') ? 'Ver inventario' : '',
        accionId: 'dash-alerta-stock'
      });
    }
    if (Number(d.unidades_pendientes_identificar) > 0) {
      alertasDash.push({
        tipo: 'info',
        titulo: `${num(d.unidades_pendientes_identificar)} moto(s) pendiente(s) por serial`,
        mensaje: 'Asigna sus seriales físicos para habilitarlas en ventas o traslados.',
        accionTexto: tienePermiso('inventario.ver') || tienePermiso('inventario.identificar') ? 'Asignar seriales' : '',
        accionId: 'dash-alerta-seriales'
      });
    }
    ErpAlert.renderLista($('#dash-alerts', main), alertasDash);
    const btnAlStock = $('#dash-alerta-stock', main);
    if (btnAlStock) btnAlStock.onclick = () => go('inventario');
    const btnAlSer = $('#dash-alerta-seriales', main);
    if (btnAlSer) btnAlSer.onclick = () => go('seriales');

    // Stock por ubicación
    $('#dash-tbody-ubic', main).innerHTML =
      (d.stock_por_ubicacion || [])
        .map(
          (u) => `
          <tr>
            <td data-label="Ubicación"><strong>${esc(u.nombre)}</strong></td>
            <td data-label="Motos disp.">${num(u.motos_disponibles)}</td>
            <td data-label="Sin serial">${u.motos_pendientes_serial > 0 ? `<span class="badge-warn">${num(u.motos_pendientes_serial)}</span>` : '0'}</td>
            <td data-label="Stock total"><strong>${num(u.stock_total_unidades)}</strong></td>
          </tr>`
        )
        .join('') || '<tr><td colspan="4" class="empty">Sin ubicaciones registradas.</td></tr>';

    // Top 5 del mes
    $('#dash-tbody-top', main).innerHTML =
      (d.top_productos_mes || [])
        .map(
          (p) => `
          <tr>
            <td data-label="Producto"><strong>${esc(p.producto_nombre)}</strong><small class="codigo">${esc(p.codigo)}</small></td>
            <td data-label="Tipo"><span class="${p.requiere_serial ? 'badge' : 'badge warn'}">${p.requiere_serial ? 'Moto' : 'Accesorio'}</span></td>
            <td data-label="Unidades">${num(p.unidades_vendidas)}</td>
            <td data-label="Monto"><strong>${money(p.monto_total_base, moneda)}</strong></td>
          </tr>`
        )
        .join('') || '<tr><td colspan="4" class="empty">Sin ventas en el mes actual.</td></tr>';

    // Últimas 5 ventas
    $('#dash-tbody-ventas', main).innerHTML =
      (d.ultimas_ventas || [])
        .map(
          (v) => `
          <tr>
            <td data-label="N° Venta"><strong>${esc(v.numero_venta)}</strong><small>${date(v.fecha)}</small></td>
            <td data-label="Cliente">${esc(v.cliente_nombre || 'Cliente general')}</td>
            <td data-label="Ubicación">${esc(v.ubicacion_nombre)}</td>
            <td data-label="Total"><strong>${money(v.total_base, moneda)}</strong></td>
            <td data-label="Estado"><span class="${v.estado_venta === 'completada' ? 'badge-ok' : 'badge-err'}">${esc(v.estado_venta)}</span></td>
          </tr>`
        )
        .join('') || '<tr><td colspan="5" class="empty">Sin ventas registradas.</td></tr>';

    // Alertas stock bajo
    $('#dash-tbody-bajo', main).innerHTML =
      (d.variantes_stock_bajo || [])
        .slice(0, 8)
        .map(
          (v) => `
          <tr>
            <td data-label="Variante"><strong>${esc(v.producto_nombre)}</strong><small>${esc([v.cilindrada, v.color, v.anio_modelo].filter(Boolean).join(' · ') || 'Única')}</small></td>
            <td data-label="Stock"><span class="badge-warn">${num(v.stock_total)}</span></td>
            <td data-label="Mínimo">${num(v.stock_minimo)}</td>
          </tr>`
        )
        .join('') || '<tr><td colspan="3" class="empty">Sin variantes con stock bajo.</td></tr>';
  }

  return { render };
})();
