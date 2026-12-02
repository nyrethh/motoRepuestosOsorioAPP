/* ERP Moto Repuestos Osorio — Shell SPA, autenticación JWT, RBAC dinámico y enrutador por hash */
let S = null;
let page = 'dashboard';
let toastTimer = null;

const $ = (s) => document.querySelector(s);
const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (n) => Number(n || 0).toLocaleString('es-VE');
const money = (n, curr = 'USD') =>
  `${curr} ${Number(n || 0).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const date = (d) =>
  d
    ? new Date(d).toLocaleString('es-VE', {
        dateStyle: 'short',
        timeStyle: 'short',
        timeZone: 'America/Caracas'
      })
    : '—';
const daysOld = (d) => Math.max(0, Math.floor((Date.now() - new Date(d).getTime()) / 86400000));

function tienePermiso(permiso) {
  return !!S?.user?.permisos?.includes(permiso);
}

const navs = [
  ['dashboard', '◫', 'Vista general', () => tienePermiso('dashboard.ver')],
  ['ventas', '↗', 'Ventas', () => tienePermiso('ventas.ver')],
  ['cxc', '¤', 'Cuentas por cobrar', () => tienePermiso('cxc.ver')],
  ['compras', '↓', 'Compras', () => tienePermiso('compras.ver')],
  ['cxp', '¤', 'Cuentas por pagar', () => tienePermiso('cxp.ver')],
  ['inventario', '▦', 'Inventario', () => tienePermiso('inventario.ver')],
  ['traslados', '⇄', 'Traslados', () => tienePermiso('traslados.ver')],
  ['productos', '◇', 'Productos', () => tienePermiso('catalogo.ver')],
  ['seriales', '◇', 'Seriales', () => tienePermiso('inventario.ver') || tienePermiso('inventario.identificar')],
  ['clientes', '♙', 'Clientes', () => tienePermiso('clientes.ver')],
  ['proveedores', '♙', 'Proveedores', () => tienePermiso('proveedores.ver')],
  ['reportes', '▤', 'Reportes', () => tienePermiso('reportes.ver')],
  ['usuarios', '♙', 'Usuarios', () => tienePermiso('usuarios.ver')],
  ['roles', '◈', 'Roles y permisos', () => tienePermiso('roles.ver')],
  ['ubicaciones', '⌖', 'Ubicaciones', () => tienePermiso('usuarios.ver')],
  ['auditoria', '☰', 'Auditoría', () => tienePermiso('auditoria.ver')],
  ['configuracion', '⚙', 'Configuración', () => tienePermiso('roles.editar')]
];

const navGroups = [
  { id: 'ventas', icon: '↗', label: 'Ventas y cobros', items: ['ventas', 'cxc'] },
  { id: 'compras', icon: '↓', label: 'Compras y pagos', items: ['compras', 'cxp'] },
  { id: 'inventario', icon: '▦', label: 'Inventario', items: ['inventario', 'traslados', 'productos', 'seriales'] },
  { id: 'contactos', icon: '♙', label: 'Contactos', items: ['clientes', 'proveedores'] },
  {
    id: 'administracion',
    icon: '▤',
    label: 'Administración',
    items: ['reportes', 'usuarios', 'roles', 'ubicaciones', 'auditoria', 'configuracion']
  }
];

const navGroupsOpen = {
  ventas: true,
  compras: true,
  inventario: true,
  contactos: true,
  administracion: true
};

function canView(id) {
  const item = navs.find((n) => n[0] === id);
  return !!item && !!item[3]();
}

function primeraVistaPermitida() {
  const encontrada = navs.find((n) => n[3]());
  return encontrada ? encontrada[0] : null;
}

function toast(msg, esError = false) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = msg;
  el.style.background = esError ? '#991b1b' : '#153b32';
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
  }, 4000);
}

function openModal(html) {
  const m = $('#modal');
  m.innerHTML = `<button class="close" aria-label="Cerrar" onclick="closeModal()">×</button>${html}`;
  if (!m.open) m.showModal();
}

function closeModal() {
  const m = $('#modal');
  if (m?.open) m.close();
}

function exportCSV(nombreArchivo, cabeceras, filas) {
  const escapar = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lineas = [cabeceras.map(escapar).join(','), ...filas.map((f) => f.map(escapar).join(','))];
  const blob = new Blob(['\uFEFF' + lineas.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombreArchivo;
  a.click();
  URL.revokeObjectURL(url);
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
    <span class="nav-icon" aria-hidden="true">${item[1]}</span>${item[2]}
  </button>`;
}

function renderSidebarNav() {
  const groupsHtml = navGroups
    .map((group) => {
      const visibleItems = group.items.filter((id) => canView(id));
      if (!visibleItems.length) return '';
      const isOpen = !!(navGroupsOpen[group.id] || visibleItems.includes(page));
      return `<div class="nav-group ${isOpen ? 'open' : ''}" data-group="${group.id}">
        <button type="button" class="nav-group-toggle" aria-expanded="${isOpen}" onclick="toggleNavGroup('${group.id}')">
          <span class="nav-group-title"><span class="nav-icon" aria-hidden="true">${group.icon}</span>${group.label}</span>
          <span class="nav-chevron" aria-hidden="true">▾</span>
        </button>
        <div class="nav-group-items" ${isOpen ? '' : 'hidden'}>
          ${visibleItems.map(renderNavItem).join('')}
        </div>
      </div>`;
    })
    .join('');
  return `${renderNavItem('dashboard')}${groupsHtml}`;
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
  setMenu(false);
  $('#app').innerHTML = `
    <div class="login">
      <div class="login-card">
        <div class="brand"><b>n</b> nexo</div>
        <h1>Moto Repuestos Osorio</h1>
        <p>Inicia sesión con tu usuario asignado.</p>
        <form id="loginform" style="display:grid;gap:18px;margin-top:25px">
          <label>Usuario o correo
            <input type="text" name="usuario" required autocomplete="username" maxlength="120" placeholder="admin">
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
      page = primeraVistaPermitida() || 'dashboard';
      window.location.hash = '#/' + page;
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
      <div class="brand"><b>n</b><div>nexo<small>INVENTARIO CONECTADO</small></div></div>
      <div class="nav-label">MENÚ</div>
      <nav>${renderSidebarNav()}</nav>
      <div class="userbox" style="margin-top:auto">
        <div class="avatar" aria-hidden="true">${esc(inicial)}</div>
        <div style="min-width:0">
          <div style="font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(S.user.nombre)}</div>
          <div style="font-size:11px;color:#b5c6b9">${esc(subtituloUsuario)}</div>
        </div>
      </div>
      <div style="display:flex;gap:8px;margin-top:10px">
        <button type="button" class="secondary" style="flex:1;font-size:12px" onclick="openPassword()">Clave</button>
        <button type="button" class="secondary" style="flex:1;font-size:12px" onclick="logout()">Salir</button>
      </div>
    </aside>
    <div class="shell-content">
      <header>
        <div style="display:flex;align-items:center;gap:10px">
          <button type="button" class="menu-btn secondary" aria-label="Abrir menú" onclick="setMenu(true)">☰</button>
          <div class="crumb">Mi negocio / <strong id="header-seccion">${esc(tituloSeccion)}</strong></div>
        </div>
        <button type="button" class="secondary" id="btn-refresh" onclick="renderCurrentPage()">↻ Actualizar</button>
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
  main.innerHTML = '<section class="panel"><p class="caption">Cargando información…</p></section>';

  try {
    const rutas = {
      dashboard: VistasOperaciones.renderDashboard,
      ventas: VistasOperaciones.renderVentas,
      compras: VistasOperaciones.renderCompras,
      traslados: VistasOperaciones.renderTraslados,
      cxc: VistasFinanzas.renderCxC,
      cxp: VistasFinanzas.renderCxP,
      inventario: VistasInventario.renderInventario,
      seriales: VistasInventario.renderSeriales,
      productos: VistasInventario.renderProductos,
      clientes: VistasAdmin.renderClientes,
      proveedores: VistasAdmin.renderProveedores,
      roles: VistasAdmin.renderRoles,
      usuarios: VistasAdmin.renderUsuarios,
      ubicaciones: VistasAdmin.renderUbicaciones,
      reportes: VistasAdmin.renderReportes,
      auditoria: VistasAdmin.renderAuditoria,
      configuracion: VistasAdmin.renderConfiguracion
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
    toast('No tiene permiso para acceder a esta sección.', true);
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
  if (h && h !== page && canView(h)) {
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
    const hashPage = window.location.hash.replace(/^#\/?/, '');
    page = hashPage && canView(hashPage) ? hashPage : primeraVistaPermitida() || 'dashboard';
    window.location.hash = '#/' + page;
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
globalThis.openModal = openModal;
globalThis.closeModal = closeModal;
globalThis.toast = toast;
globalThis.exportCSV = exportCSV;
globalThis.renderCurrentPage = renderCurrentPage;
globalThis.tienePermiso = tienePermiso;
globalThis.esc = esc;
globalThis.num = num;
globalThis.money = money;
globalThis.date = date;
globalThis.daysOld = daysOld;
globalThis.$ = $;

load();
