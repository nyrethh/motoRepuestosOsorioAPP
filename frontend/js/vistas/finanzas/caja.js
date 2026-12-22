/* Vista modular: Caja y Tesorería (orquestador de pestañas y sedes) */
globalThis.VistaCaja = (function () {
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

    const ctx = {
      main,
      state,
      ubicaciones,
      ultimasTasas,
      categoriasGasto,
      ubicFija,
      puedeOperar,
      puedeTrasladar,
      puedeAnular,
      puedeVerTodas
    };

    const movCtrl = CajaMovimientos.crearControlador(ctx);
    const cierresCtrl = CajaCierres.crearControlador(ctx);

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
          const tareas = [movCtrl.cargarSaldos(), movCtrl.cargarMovimientos()];
          if (state.tab === 'cierre') tareas.push(cierresCtrl.cargarCierreDia());
          if (state.tab === 'historial') tareas.push(cierresCtrl.cargarHistorialCierres());
          await Promise.all(tareas);
        };
      });
    }

    const paneSaldos = $('#caja-pane-saldos', main);
    const paneCierre = $('#caja-pane-cierre', main);
    const paneHist = $('#caja-pane-historial', main);
    const tabsBtns = main.querySelectorAll('#caja-tabs [data-caja-tab]');

    const activarTabCaja = async (tab) => {
      state.tab = tab;
      tabsBtns.forEach((b) => b.classList.toggle('active', b.dataset.cajaTab === tab));
      paneSaldos.hidden = tab !== 'saldos';
      paneCierre.hidden = tab !== 'cierre';
      paneHist.hidden = tab !== 'historial';
      if (tab === 'cierre') await cierresCtrl.cargarCierreDia();
      if (tab === 'historial') await cierresCtrl.cargarHistorialCierres();
    };

    tabsBtns.forEach((b) => {
      b.onclick = () => activarTabCaja(b.dataset.cajaTab);
    });

    movCtrl.bindEventos();
    cierresCtrl.bindEventos();
    renderBranchPills();
    movCtrl.renderSaldos();
    await movCtrl.cargarMovimientos();
  }

  return { render };
})();
