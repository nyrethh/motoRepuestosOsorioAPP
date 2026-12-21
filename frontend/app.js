/* ERP Moto Repuestos Osorio — Shell SPA, autenticación JWT, RBAC dinámico y enrutador por hash */
let S = null;
let page = 'dashboard';

function tienePermiso(permiso) {
  return !!S?.user?.permisos?.includes(permiso);
}

const navs = [
  ['dashboard', 'chart-pie', 'Vista general', () => tienePermiso('dashboard.ver')],
  ['ventas', 'cart', 'Ventas', () => tienePermiso('ventas.ver')],
  ['cxc', 'wallet', 'Cuentas por cobrar', () => tienePermiso('cxc.ver')],
  ['caja', 'receipt', 'Caja y tesorería', () => tienePermiso('caja.ver')],
  ['compras', 'inbox', 'Entradas / compras', () => tienePermiso('compras.ver')],
  ['cxp', 'receipt', 'Cuentas por pagar', () => tienePermiso('cxp.ver')],
  ['inventario', 'archive', 'Inventario', () => tienePermiso('inventario.ver')],
  ['traslados', 'arrows-repeat', 'Traslados', () => tienePermiso('traslados.ver')],
  ['productos', 'tag', 'Productos', () => tienePermiso('catalogo.ver')],
  ['seriales', 'qr-code', 'Seriales', () => tienePermiso('inventario.ver') || tienePermiso('inventario.identificar')],
  ['clientes', 'users', 'Clientes', () => tienePermiso('clientes.ver')],
  ['proveedores', 'building', 'Proveedores', () => tienePermiso('proveedores.ver')],
  ['reportes', 'chart-mixed', 'Reportes', () => tienePermiso('reportes.ver')],
  ['usuarios', 'user-circle', 'Usuarios', () => tienePermiso('usuarios.ver')],
  ['roles', 'shield', 'Roles y permisos', () => tienePermiso('roles.ver')],
  ['ubicaciones', 'map-pin', 'Ubicaciones', () => tienePermiso('usuarios.ver')],
  ['auditoria', 'clipboard-list', 'Auditoría', () => tienePermiso('auditoria.ver')],
  ['configuracion', 'cog', 'Configuración', () => tienePermiso('roles.editar')],
  ['ayuda', 'question', 'Ayuda / Manual', () => true]
];

const navGroups = [
  { id: 'ventas', icon: 'shopping-bag', label: 'Ventas y cobros', items: ['ventas', 'cxc'] },
  { id: 'compras', icon: 'truck', label: 'Compras y pagos', items: ['compras', 'cxp'] },
  { id: 'caja', icon: 'wallet', label: 'Caja y tesorería', items: ['caja'] },
  { id: 'inventario', icon: 'layers', label: 'Inventario', items: ['inventario', 'traslados', 'productos', 'seriales'] },
  { id: 'contactos', icon: 'address-book', label: 'Contactos', items: ['clientes', 'proveedores'] },
  {
    id: 'administracion',
    icon: 'adjustments-horizontal',
    label: 'Administración',
    items: ['reportes', 'usuarios', 'roles', 'ubicaciones', 'auditoria', 'configuracion']
  }
];

const navGroupsOpen = {
  ventas: false,
  compras: false,
  caja: false,
  inventario: false,
  contactos: false,
  administracion: false
};

function cerrarTodosLosGrupos() {
  Object.keys(navGroupsOpen).forEach((k) => {
    navGroupsOpen[k] = false;
  });
}

function canView(id) {
  const item = navs.find((n) => n[0] === id);
  return !!item && !!item[3]();
}

function primeraVistaPermitida() {
  const encontrada = navs.find((n) => n[3]());
  return encontrada ? encontrada[0] : null;
}

function toggleNavGroup(groupId) {
  navGroupsOpen[groupId] = !navGroupsOpen[groupId];
  const group = document.querySelector(`.nav-group[data-group="${groupId}"]`);
  if (!group) return;
  const isOpen = !!navGroupsOpen[groupId];
  group.classList.toggle('open', isOpen);
  group.querySelector('.nav-group-toggle')?.setAttribute('aria-expanded', String(isOpen));
  const list = group.querySelector('.nav-group-items');
  if (list) list.hidden = !isOpen;
}

function renderNavItem(id) {
  const item = navs.find((entry) => entry[0] === id);
  if (!item || !canView(id)) return '';
  return `<button type="button" ${page === id ? 'class="active" aria-current="page"' : ''} onclick="go('${id}')">
    <span class="nav-icon" aria-hidden="true">${ErpIcon(item[1], 18)}</span>${item[2]}
  </button>`;
}

function renderSidebarNav() {
  const groupsHtml = navGroups
    .map((group) => {
      const visibleItems = group.items.filter((id) => canView(id));
      if (!visibleItems.length) return '';
      const isOpen = !!navGroupsOpen[group.id];
      return `<div class="nav-group ${isOpen ? 'open' : ''}" data-group="${group.id}">
        <button type="button" class="nav-group-toggle" aria-expanded="${isOpen}" onclick="toggleNavGroup('${group.id}')">
          <span class="nav-group-title"><span class="nav-icon" aria-hidden="true">${ErpIcon(group.icon, 18)}</span>${group.label}</span>
          <span class="nav-chevron" aria-hidden="true">${ErpIcon('chevron-down', 15)}</span>
        </button>
        <div class="nav-group-items" ${isOpen ? '' : 'hidden'}>
          ${visibleItems.map(renderNavItem).join('')}
        </div>
      </div>`;
    })
    .join('');
  return `${renderNavItem('dashboard')}${groupsHtml}${renderNavItem('ayuda')}`;
}

function setMenu(abierto) {
  document.body.classList.toggle('menu-open', !!abierto);
  const shade = $('.mobile-shade');
  if (shade) shade.hidden = !abierto;
  const shellMain = $('.shell-content');
  if (shellMain) shellMain.inert = !!abierto && window.innerWidth <= 900;
}

function showLogin(message = '') {
  S = null;
  cerrarTodosLosGrupos();
  setMenu(false);
  $('#app').innerHTML = `
    <div class="login">
      <div class="login-card">
        <div class="brand"><b><svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" width="22" height="22" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M14.25 9.75 16.5 12l-2.25 2.25m-4.5 0L7.5 12l2.25-2.25M6 20.25h12A2.25 2.25 0 0 0 20.25 18V6A2.25 2.25 0 0 0 18 3.75H6A2.25 2.25 0 0 0 3.75 6v12A2.25 2.25 0 0 0 6 20.25Z" /></svg></b><div>Moto Repuestos Osorio<small>Kiro - Inventario</small></div></div>
        <h1>Iniciar sesión</h1>
        <p>Inicia sesión con tu usuario asignado.</p>
        <form id="loginform" style="display:grid;gap:18px;margin-top:25px">
          <label>Usuario o correo
            <input type="text" name="usuario" required autocomplete="username" maxlength="120">
          </label>
          <label>Contraseña
            <input type="password" name="contrasena" required autocomplete="current-password" maxlength="256">
          </label>
          <div class="error" id="loginerror" role="alert" style="display:${message ? 'block' : 'none'}">${esc(message)}</div>
          <button class="button" type="submit" style="margin-top:0">Iniciar sesión →</button>
        </form>
        <p style="font-size:11px;margin-top:20px">¿Olvidaste tu contraseña? Solicita al administrador que la restablezca.</p>
      </div>
    </div>`;

  $('#loginform').onsubmit = async (e) => {
    e.preventDefault();
    const b = e.target.querySelector('button');
    const error = $('#loginerror');
    b.disabled = true;
    error.style.display = 'none';
    try {
      const fd = new FormData(e.target);
      const res = await ErpApi.post(
        '/auth/login',
        { usuario: fd.get('usuario'), contrasena: fd.get('contrasena') },
        { skipAuth: true }
      );
      ErpApi.setToken(res.data.token);
      S = { user: res.data.usuario };
      cerrarTodosLosGrupos();
      await ErpMoneda.cargar();
      page = primeraVistaPermitida() || '';
      window.location.hash = page ? '#/' + page : '#/';
      renderShell();
      await renderCurrentPage();
    } catch (err) {
      error.textContent = err.message;
      error.style.display = 'block';
    } finally {
      b.disabled = false;
    }
  };
}

globalThis.onAuthExpired = (msg) => showLogin(msg);

async function logout() {
  try {
    await ErpApi.post('/auth/logout', {});
  } catch {
    // ignorar si ya expiró
  }
  ErpApi.clearToken();
  showLogin('Sesión cerrada.');
}

function openPassword() {
  openModal(`
    <h2>Cambiar contraseña</h2>
    <p class="caption">Usa al menos 6 caracteres. Al guardar deberás iniciar sesión nuevamente.</p>
    <form id="passwordform" style="display:grid;gap:14px">
      <label>Contraseña actual<input name="contrasenaActual" type="password" autocomplete="current-password" required></label>
      <label>Nueva contraseña<input name="contrasenaNueva" type="password" autocomplete="new-password" required minlength="6"></label>
      <div class="error" role="alert" id="passworderror" style="display:none"></div>
      <button class="button" type="submit">Guardar contraseña</button>
    </form>
  `);
  $('#passwordform').onsubmit = async (e) => {
    e.preventDefault();
    const b = e.target.querySelector('button');
    b.disabled = true;
    try {
      await ErpApi.post('/auth/cambiar-contrasena', Object.fromEntries(new FormData(e.target)));
      closeModal();
      ErpApi.clearToken();
      showLogin('Contraseña actualizada. Inicia sesión nuevamente.');
    } catch (err) {
      $('#passworderror').textContent = err.message;
      $('#passworderror').style.display = 'block';
    } finally {
      b.disabled = false;
    }
  };
}

function renderShell() {
  if (!S) return showLogin();
  const itemActual = navs.find((n) => n[0] === page);
  const tituloSeccion = itemActual ? itemActual[2] : 'Inicio';
  const inicial = (S.user.nombre || S.user.usuario || 'U').charAt(0).toUpperCase();
  const subtituloUsuario = S.user.ubicacion_nombre || S.user.fk_ubicacion || S.user.rol || 'Administrador';

  $('#app').innerHTML = `
    <div class="mobile-shade" hidden onclick="setMenu(false)"></div>
    <aside aria-label="Menú principal">
      <div class="brand"><b><svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" width="22" height="22" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M14.25 9.75 16.5 12l-2.25 2.25m-4.5 0L7.5 12l2.25-2.25M6 20.25h12A2.25 2.25 0 0 0 20.25 18V6A2.25 2.25 0 0 0 18 3.75H6A2.25 2.25 0 0 0 3.75 6v12A2.25 2.25 0 0 0 6 20.25Z" /></svg></b><div>Moto Repuestos Osorio<small>Kiro - Inventario</small></div></div>
      <div class="nav-label">MENÚ</div>
      <nav>${renderSidebarNav()}</nav>
      <div class="userbox" style="margin-top:auto">
        <div class="avatar" aria-hidden="true">${esc(inicial)}</div>
        <div style="min-width:0">
          <div style="font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(S.user.nombre)}</div>
          <div style="font-size:11px;color:#94A3B8">${esc(subtituloUsuario)}</div>
        </div>
      </div>
      <div class="sidebar-footer-actions">
        <button type="button" class="sidebar-footer-btn" onclick="openPassword()">${ErpIcon('lock', 15)}Clave</button>
        <button type="button" class="sidebar-footer-btn" onclick="logout()">${ErpIcon('logout', 15)}Salir</button>
      </div>
    </aside>
    <div class="shell-content">
      <header>
        <div style="display:flex;align-items:center;gap:10px;min-width:0">
          <button type="button" class="menu-btn" aria-label="Abrir menú" onclick="setMenu(true)">${ErpIcon('bars', 20)}</button>
          <div class="breadcrumb">Mi negocio / <strong id="header-seccion">${esc(tituloSeccion)}</strong></div>
        </div>
        <div class="header-right">
          <button type="button" class="button secondary small" id="btn-refresh" onclick="renderCurrentPage()">${ErpIcon('refresh', 15)}Actualizar</button>
          <div class="avatar" aria-hidden="true">${esc(inicial)}</div>
        </div>
      </header>
      <main id="main-view"></main>
    </div>
  `;
}

async function renderCurrentPage() {
  if (!S) return;
  const main = $('#main-view');
  if (!main) return;

  if (!canView(page)) {
    const alt = primeraVistaPermitida();
    if (!alt) {
      main.innerHTML = '<section class="panel"><p>Tu rol no tiene módulos asignados. Contacta al administrador.</p></section>';
      return;
    }
    page = alt;
    window.location.hash = '#/' + page;
    renderShell();
  }

  const refreshBtn = $('#btn-refresh');
  refreshBtn?.classList.add('refreshing');
  main.innerHTML = `
    <div class="heading" aria-busy="true">
      <div style="display:grid;gap:8px">
        <span class="skel skel-title"></span>
        <span class="skel skel-sub" style="width:300px;max-width:75vw"></span>
      </div>
    </div>
    <div class="stats" style="margin-bottom:20px" aria-hidden="true">
      <div class="stat featured">
        <div class="stat-top"><span class="skel skel-sub" style="width:110px"></span></div>
        <div class="stat-number"><span class="skel skel-kpi"></span></div>
        <div class="stat-note"><span class="skel skel-sub" style="width:130px"></span></div>
      </div>
      <div class="stat">
        <div class="stat-top"><span class="skel skel-sub" style="width:110px"></span></div>
        <div class="stat-number"><span class="skel skel-kpi"></span></div>
        <div class="stat-note"><span class="skel skel-sub" style="width:120px"></span></div>
      </div>
      <div class="stat">
        <div class="stat-top"><span class="skel skel-sub" style="width:110px"></span></div>
        <div class="stat-number"><span class="skel skel-kpi"></span></div>
        <div class="stat-note"><span class="skel skel-sub" style="width:120px"></span></div>
      </div>
      <div class="stat">
        <div class="stat-top"><span class="skel skel-sub" style="width:110px"></span></div>
        <div class="stat-number"><span class="skel skel-kpi"></span></div>
        <div class="stat-note"><span class="skel skel-sub" style="width:120px"></span></div>
      </div>
    </div>
    <section class="panel" aria-hidden="true">
      <div class="skel-table-stack">
        ${Array.from({ length: 5 }, () => '<div class="skel-table-row"><span class="skel skel-line"></span><span class="skel skel-line"></span><span class="skel skel-line"></span><span class="skel skel-line"></span></div>').join('')}
      </div>
    </section>
  `;

  try {
    const rutas = {
      dashboard: VistaDashboard.render,
      ventas: VistaVentas.render,
      compras: VistaEntradas.render,
      traslados: VistaTraslados.render,
      cxc: VistaCxC.render,
      cxp: VistaCxP.render,
      caja: VistaCaja.render,
      inventario: VistaStock.render,
      seriales: VistaSeriales.render,
      productos: VistaProductos.render,
      clientes: VistaClientes.render,
      proveedores: VistaProveedores.render,
      roles: VistaRoles.render,
      usuarios: VistaUsuarios.render,
      ubicaciones: VistaUbicaciones.render,
      reportes: VistaReportes.render,
      auditoria: VistaAuditoria.render,
      configuracion: VistaConfiguracion.render,
      ayuda: VistaAyuda.render
    };
    const fn = rutas[page];
    if (fn) await fn(main);
  } catch (err) {
    if (err.status !== 401) {
      main.innerHTML = `<section class="panel"><div class="error" style="display:block">${esc(err.message)}</div></section>`;
    }
  } finally {
    refreshBtn?.classList.remove('refreshing');
  }
}

function go(destino) {
  if (!canView(destino)) {
    const alt = canView(page) ? page : primeraVistaPermitida();
    if (alt && alt !== page) {
      page = alt;
      window.location.hash = '#/' + alt;
      renderShell();
      renderCurrentPage();
    } else if (alt) {
      window.location.hash = '#/' + alt;
    }
    return;
  }
  page = destino;
  window.location.hash = '#/' + destino;
  setMenu(false);
  renderShell();
  renderCurrentPage();
}

window.addEventListener('hashchange', () => {
  if (!S) return;
  const h = window.location.hash.replace(/^#\/?/, '');
  if (!h || !canView(h)) {
    const alt = canView(page) ? page : primeraVistaPermitida();
    if (alt) {
      if (window.location.hash !== '#/' + alt) window.location.hash = '#/' + alt;
      if (alt !== page) {
        page = alt;
        renderShell();
        renderCurrentPage();
      }
    }
    return;
  }
  if (h !== page) {
    page = h;
    renderShell();
    renderCurrentPage();
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') setMenu(false);
});

async function load() {
  if (!ErpApi.getToken()) {
    showLogin();
    return;
  }
  try {
    const res = await ErpApi.get('/auth/perfil');
    if (res.data.token) ErpApi.setToken(res.data.token);
    S = { user: res.data.usuario };
    await ErpMoneda.cargar();
    const hashPage = window.location.hash.replace(/^#\/?/, '');
    page = hashPage && canView(hashPage) ? hashPage : primeraVistaPermitida() || '';
    window.location.hash = page ? '#/' + page : '#/';
    renderShell();
    await renderCurrentPage();
  } catch {
    showLogin();
  }
}

globalThis.go = go;
globalThis.toggleNavGroup = toggleNavGroup;
globalThis.setMenu = setMenu;
globalThis.logout = logout;
globalThis.openPassword = openPassword;
globalThis.renderCurrentPage = renderCurrentPage;
globalThis.tienePermiso = tienePermiso;

load();
