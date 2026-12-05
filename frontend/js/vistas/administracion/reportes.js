/* Vista modular: Reportes gerenciales (módulo Administración) */
globalThis.VistaReportes = (function () {
  function puedeVerTodasSucursales() {
    const user = typeof S !== 'undefined' ? S?.user : null;
    if (!user) return false;
    return !user.fk_ubicacion || (Array.isArray(user.permisos) && user.permisos.includes('reportes.sucursales'));
  }

  function buildQuery(params) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== null && v !== undefined && String(v).trim() !== '') {
        qs.set(k, String(v).trim());
      }
    });
    const str = qs.toString();
    return str ? `?${str}` : '';
  }

  async function render(main) {
    const html = await loadView('/views/administracion/reportes.html');
    main.innerHTML = html;

    const multiSucursal = puedeVerTodasSucursales();
    const userUbic = typeof S !== 'undefined' ? S?.user?.fk_ubicacion || null : null;
    const userUbicNombre = typeof S !== 'undefined' ? S?.user?.ubicacion_nombre || userUbic : '';

    let ubicaciones = [];
    if (multiSucursal) {
      try {
        const uRes = await ErpApi.get('/ubicaciones');
        ubicaciones = uRes.data || [];
      } catch {
        ubicaciones = [];
      }
    }

    const state = {
      ubicacion: multiSucursal ? '' : userUbic || '',
      desde: '',
      hasta: '',
      activeTab: multiSucursal ? 'sucursales' : 'inventario',
      datos: {
        sucursales: [],
        ven: {},
        cob: [],
        rent: [],
        val: { resumen_total: {}, por_ubicacion: [], detalle: [] }
      }
    };

    // Configurar visibilidad del selector por sucursal
    const selectorWrap = $('#rep-sucursal-selector-wrap', main);
    const fijaWrap = $('#rep-sucursal-fija', main);
    const tabSucBtn = $('#rep-tab-sucursales', main);
    const pillsWrap = $('#rep-branch-pills', main);

    if (multiSucursal) {
      selectorWrap.hidden = false;
      tabSucBtn.hidden = false;
    } else if (userUbic) {
      fijaWrap.hidden = false;
      $('#rep-sucursal-fija-label', main).textContent = `Mostrando reportes de tu sucursal: ${userUbicNombre}`;
    }

    const tabs = main.querySelectorAll('#rep-tabs [data-tab]');
    const panels = {
      sucursales: $('#rep-panel-sucursales', main),
      inventario: $('#rep-panel-inventario', main),
      ventas: $('#rep-panel-ventas', main),
      rentabilidad: $('#rep-panel-rentabilidad', main)
    };

    function activarTab(tabId) {
      state.activeTab = tabId;
      tabs.forEach((t) => t.classList.toggle('active', t.dataset.tab === tabId));
      Object.entries(panels).forEach(([k, el]) => {
        if (el) el.hidden = k !== tabId;
      });
    }

    tabs.forEach((btn) => {
      btn.onclick = () => activarTab(btn.dataset.tab);
    });

    function renderBranchPills() {
      if (!multiSucursal) return;
      const botones = [
        `<button type="button" class="rep-branch-pill ${!state.ubicacion ? 'active' : ''}" data-ubic="">Todas las sucursales</button>`,
        ...ubicaciones.map(
          (u) =>
            `<button type="button" class="rep-branch-pill ${state.ubicacion === u.id_ubicacion ? 'active' : ''}" data-ubic="${esc(u.id_ubicacion)}">${esc(u.nombre)}</button>`
        )
      ];
      pillsWrap.innerHTML = botones.join('');
      pillsWrap.querySelectorAll('[data-ubic]').forEach((btn) => {
        btn.onclick = () => {
          const nueva = btn.dataset.ubic || '';
          seleccionarSucursal(nueva, nueva ? 'inventario' : 'sucursales');
        };
      });
    }

    function actualizarBanner() {
      const banner = $('#rep-branch-banner', main);
      if (!multiSucursal || !state.ubicacion) {
        banner.hidden = true;
        return;
      }
      const encontrada = ubicaciones.find((u) => u.id_ubicacion === state.ubicacion);
      const nombre = encontrada ? encontrada.nombre : state.ubicacion;
      $('#rep-branch-banner-title', main).textContent = `Reporte individual: ${nombre}`;
      $('#rep-branch-banner-note', main).textContent =
        'Todos los indicadores y tablas muestran exclusivamente esta sucursal.';
      banner.hidden = false;
    }

    async function cargarDatos() {
      const qs = buildQuery({
        ubicacion: state.ubicacion || undefined,
        desde: state.desde || undefined,
        hasta: state.hasta || undefined
      });

      const qsTodasSuc = buildQuery({
        desde: state.desde || undefined,
        hasta: state.hasta || undefined
      });

      const peticiones = [
        ErpApi.get(`/reportes/ventas${qs}`),
        ErpApi.get(`/reportes/cobranzas${qs}`),
        ErpApi.get(`/reportes/rentabilidad${qs}`),
        ErpApi.get(`/reportes/valor-inventario${qs}`)
      ];

      if (multiSucursal) {
        peticiones.push(ErpApi.get(`/reportes/sucursales${qsTodasSuc}`));
      }

      const resultados = await Promise.all(peticiones);
      const ven = resultados[0].data || {};
      const cob = resultados[1].data || [];
      const rent = resultados[2].data || [];
      const val = resultados[3].data || { resumen_total: {}, por_ubicacion: [], detalle: [] };
      const sucData = multiSucursal ? resultados[4]?.data?.sucursales || [] : [];

      state.datos = { sucursales: sucData, ven, cob, rent, val };
      renderContenido();
    }

    function renderContenido() {
      const { sucursales, ven, cob, rent, val } = state.datos;

      const porUbicVen = ven.por_ubicacion || [];
      const porUsuarioVen = ven.por_usuario || [];
      const porUbicInv = val.por_ubicacion || [];
      const detInv = val.detalle || [];

      const totalVentasCant = porUbicVen.reduce((a, r) => a + Number(r.cantidad_ventas || 0), 0);
      const totalIngresos = rent.reduce((a, r) => a + Number(r.ingresos_base || 0), 0);
      const totalUtilidad = rent.reduce((a, r) => a + Number(r.utilidad_base || 0), 0);

      // KPIs
      $('#rep-kpi-costo', main).textContent = money(val.resumen_total?.valor_costo_base);
      $('#rep-kpi-unidades', main).textContent = `${num(val.resumen_total?.total_unidades)} unidades en stock`;
      $('#rep-kpi-venta', main).textContent = money(val.resumen_total?.valor_venta_base);
      $('#rep-kpi-ingresos', main).textContent = money(totalIngresos);
      $('#rep-kpi-ventas-cant', main).textContent = `${num(totalVentasCant)} ventas completadas`;
      $('#rep-kpi-utilidad', main).textContent = money(totalUtilidad);

      // Tarjetas individuales por sucursal
      if (multiSucursal) {
        const cardsWrap = $('#rep-branch-cards', main);
        cardsWrap.innerHTML =
          sucursales
            .map((s) => {
              const activa = state.ubicacion === s.id_ubicacion;
              return `
              <article class="rep-branch-card ${activa ? 'selected' : ''}">
                <div class="rep-branch-card-head">
                  <div>
                    <h3>${esc(s.ubicacion_nombre)}</h3>
                    <span class="caption">${num(s.total_unidades)} unidades en stock</span>
                  </div>
                  <span class="badge">${num(s.cantidad_ventas)} ventas</span>
                </div>
                <div class="rep-branch-metrics">
                  <div>
                    <span>Inventario (costo)</span>
                    <strong>${money(s.valor_costo_base)}</strong>
                  </div>
                  <div>
                    <span>Valor potencial venta</span>
                    <strong>${money(s.valor_venta_base)}</strong>
                  </div>
                  <div>
                    <span>Ventas del período</span>
                    <strong>${money(s.total_ventas_base)}</strong>
                  </div>
                  <div>
                    <span>Cobrado</span>
                    <strong>${money(s.total_cobrado_base)}</strong>
                  </div>
                  <div>
                    <span>Utilidad estimada</span>
                    <strong>${money(s.utilidad_base)}</strong>
                  </div>
                  <div>
                    <span>CxC pendiente</span>
                    <strong>${money(s.saldo_cxc_pendiente)}</strong>
                  </div>
                </div>
                <button type="button" class="button ${activa ? '' : 'secondary'} small" data-ver-sucursal="${esc(s.id_ubicacion)}" style="width:100%;margin-top:12px">
                  ${activa ? 'Sucursal seleccionada · Ver detalle' : 'Ver reporte individual →'}
                </button>
              </article>`;
            })
            .join('') || '<div class="empty">No hay sucursales registradas.</div>';

        cardsWrap.querySelectorAll('[data-ver-sucursal]').forEach((btn) => {
          btn.onclick = () => seleccionarSucursal(btn.dataset.verSucursal, 'inventario');
        });
      }

      // Tabla Valor inventario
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

      // Tabla Detalle de existencias
      $('#rep-tbody-inv-det', main).innerHTML =
        detInv
          .map(
            (d) => `
          <tr>
            <td data-label="Ubicación">${esc(d.ubicacion_nombre)}</td>
            <td data-label="Producto"><strong>${esc(d.producto_nombre)}</strong></td>
            <td data-label="Variante">${esc(formatVarianteDesc(d) || 'Estándar')}</td>
            <td data-label="Stock">${num(d.cantidad)}</td>
            <td data-label="Costo unit.">${money(d.precio_compra_base)}</td>
            <td data-label="Valor costo"><strong>${money(d.valor_costo_base)}</strong></td>
          </tr>`
          )
          .join('') || '<tr><td colspan="6" class="empty">Sin existencias disponibles.</td></tr>';

      // Tabla Ventas por ubicación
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

      // Tabla Ventas por vendedor
      $('#rep-tbody-vend', main).innerHTML =
        porUsuarioVen
          .map(
            (u) => `
          <tr>
            <td data-label="Vendedor"><strong>${esc(u.nombre_completo)}</strong></td>
            <td data-label="Usuario">${esc(u.usuario)}</td>
            <td data-label="Ventas">${num(u.cantidad_ventas)}</td>
            <td data-label="Total USD"><strong>${money(u.total_base)}</strong></td>
          </tr>`
          )
          .join('') || '<tr><td colspan="4" class="empty">Sin ventas registradas.</td></tr>';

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
    }

    async function seleccionarSucursal(idUbic, irATab = null) {
      state.ubicacion = idUbic || '';
      renderBranchPills();
      actualizarBanner();
      if (irATab) activarTab(irATab);
      await cargarDatos();
    }

    // Eventos filtros de fecha y banner
    $('#rep-btn-filtrar', main).onclick = async () => {
      state.desde = $('#rep-desde', main).value || '';
      state.hasta = $('#rep-hasta', main).value || '';
      await cargarDatos();
    };

    $('#rep-btn-limpiar', main).onclick = async () => {
      $('#rep-desde', main).value = '';
      $('#rep-hasta', main).value = '';
      state.desde = '';
      state.hasta = '';
      if (multiSucursal) {
        await seleccionarSucursal('', 'sucursales');
      } else {
        await cargarDatos();
      }
    };

    $('#rep-btn-ver-todas', main).onclick = () => seleccionarSucursal('', 'sucursales');

    // Exportaciones CSV
    const sufijoArchivo = () => (state.ubicacion ? `_${state.ubicacion.replace(/\s+/g, '_')}` : '');

    $('#rep-csv-suc', main).onclick = () =>
      exportCSV(
        'reporte_resumen_sucursales.csv',
        [
          'Sucursal',
          'Unidades',
          'Inventario costo USD',
          'Inventario venta USD',
          'Cantidad ventas',
          'Ventas USD',
          'Cobrado USD',
          'Utilidad USD',
          'CxC pendiente USD'
        ],
        (state.datos.sucursales || []).map((s) => [
          s.ubicacion_nombre,
          s.total_unidades,
          s.valor_costo_base,
          s.valor_venta_base,
          s.cantidad_ventas,
          s.total_ventas_base,
          s.total_cobrado_base,
          s.utilidad_base,
          s.saldo_cxc_pendiente
        ])
      );

    $('#rep-csv-inv', main).onclick = () =>
      exportCSV(
        `reporte_valor_inventario${sufijoArchivo()}.csv`,
        ['Ubicación', 'Unidades', 'Valor costo USD', 'Valor venta USD'],
        (state.datos.val.por_ubicacion || []).map((u) => [
          u.ubicacion_nombre,
          u.total_unidades,
          u.valor_costo_base,
          u.valor_venta_base
        ])
      );

    $('#rep-csv-inv-det', main).onclick = () =>
      exportCSV(
        `reporte_detalle_stock${sufijoArchivo()}.csv`,
        ['Ubicación', 'Producto', 'Variante', 'Stock', 'Costo unitario USD', 'Valor costo USD'],
        (state.datos.val.detalle || []).map((d) => [
          d.ubicacion_nombre,
          d.producto_nombre,
          formatVarianteDesc(d) || 'Estándar',
          d.cantidad,
          d.precio_compra_base,
          d.valor_costo_base
        ])
      );

    $('#rep-csv-ven', main).onclick = () =>
      exportCSV(
        `reporte_ventas_ubicacion${sufijoArchivo()}.csv`,
        ['Ubicación', 'Cantidad ventas', 'Total USD'],
        (state.datos.ven.por_ubicacion || []).map((r) => [r.ubicacion_nombre, r.cantidad_ventas, r.total_base])
      );

    $('#rep-csv-cob', main).onclick = () =>
      exportCSV(
        `reporte_cobranzas${sufijoArchivo()}.csv`,
        ['Método', 'Moneda', 'Total original', 'Equivalente USD'],
        (state.datos.cob || []).map((r) => [r.metodo_pago, r.moneda, r.total_moneda_original, r.total_base])
      );

    $('#rep-csv-vend', main).onclick = () =>
      exportCSV(
        `reporte_ventas_vendedor${sufijoArchivo()}.csv`,
        ['Vendedor', 'Usuario', 'Cantidad ventas', 'Total USD'],
        (state.datos.ven.por_usuario || []).map((u) => [u.nombre_completo, u.usuario, u.cantidad_ventas, u.total_base])
      );

    $('#rep-csv-rent', main).onclick = () =>
      exportCSV(
        `reporte_rentabilidad${sufijoArchivo()}.csv`,
        ['Producto', 'Unidades vendidas', 'Ingresos USD', 'Costo estimado USD', 'Utilidad USD'],
        (state.datos.rent || []).map((r) => [
          r.producto_nombre,
          r.unidades_vendidas,
          r.ingresos_base,
          r.costo_estimado_base,
          r.utilidad_base
        ])
      );

    renderBranchPills();
    actualizarBanner();
    activarTab(state.activeTab);
    await cargarDatos();
  }

  return { render };
})();
