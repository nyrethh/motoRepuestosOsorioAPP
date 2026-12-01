let S = null, page = 'dashboard', query = '', filter = '', from = '', to = '', formId = null; const $ = s => document.querySelector(s), L = id => S.locations.find(l => l.id === id)?.name || id || '—', P = code => S.products.find(p => p.code === code)?.name || code; const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); const admin = () => S?.user.role === 'admin'; const num = n => Number(n).toLocaleString('es-VE'); const money = (n, curr = 'USD') => `${curr} ${Number(n || 0).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`; const date = d => new Date(d).toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Caracas' }); const daysOld = d => Math.max(0, Math.floor((Date.now() - new Date(d).getTime()) / 86400000)); const typeNames = { compra: 'Entrada', venta: 'Venta', traslado: 'Traslado' }; const navs = [['dashboard', '◫', 'Vista general'], ['sales', '↗', 'Ventas'], ['receivables', '¤', 'Cuentas por cobrar'], ['purchases', '↓', 'Compras'], ['payables', '¤', 'Cuentas por pagar'], ['inventory', '▦', 'Inventario'], ['transfers', '⇄', 'Traslados'], ['products', '◇', 'Productos'], ['serials', '◇', 'Seriales'], ['clients', '♙', 'Clientes'], ['suppliers', '♙', 'Proveedores'], ['reports', '▤', 'Reportes'], ['users', '♙', 'Usuarios']];
const movementActions = [
    ['venta', 'Registrar ventas'],
    ['compra', 'Registrar entradas'],
    ['traslado', 'Registrar traslados']
];
const mayRegister = kind => S?.serialTracking && (admin() || (kind !== 'traslado' && S.user.permissions?.includes(kind)));
const canAccount = kind => !!S && (admin() || S.user.permissions?.includes(kind === 'cobrar' ? 'cuentas_cobrar' : 'cuentas_pagar'));
const accountPermissions = [
    ['venta', 'Registrar ventas'],
    ['compra', 'Ver y registrar entradas/compras'],
    ['inventario', 'Ver inventario detallado'],
    ['historial_ventas', 'Ver historial de ventas'],
    ['reportes', 'Ver reportes de su ubicación'],
    ['cuentas_cobrar', 'Gestionar cuentas por cobrar'],
    ['cuentas_pagar', 'Gestionar cuentas por pagar']
];
const accountCurrencies = ['USD', 'VES', 'COP', 'USDT'];
const paymentMethodNames = { efectivo: 'Efectivo', transferencia: 'Transferencia', pago_movil: 'Pago móvil', zelle: 'Zelle', binance: 'Binance / USDT', otro: 'Otro' };
const accountStatusNames = { pendiente: 'Pendiente', parcial: 'Parcial', pagada: 'Completada', anulada: 'Anulada' };
const contactKindNames = { cliente: 'Cliente', proveedor: 'Proveedor', ambos: 'Cliente y proveedor' };
function canView(destination) {
    if (!S) return false;
    if (admin() || ['dashboard', 'products'].includes(destination)) return true;
    if (destination === 'receivables' || destination === 'clients') return canAccount('cobrar');
    if (destination === 'payables' || destination === 'suppliers') return canAccount('pagar');
    const permission = {purchases:'compra', inventory:'inventario', sales:'historial_ventas', reports:'reportes'}[destination];
    return !!permission && S.user.permissions.includes(permission);
}
let catalogStatus = 'active';
let accountStatusFilter = 'open';
const navGroups = [
    { id: 'ventas', icon: '↗', label: 'Ventas y cobros', items: ['sales', 'receivables'] },
    { id: 'compras', icon: '↓', label: 'Compras y pagos', items: ['purchases', 'payables'] },
    { id: 'inventario', icon: '▦', label: 'Inventario', items: ['inventory', 'transfers', 'products', 'serials'] },
    { id: 'contactos', icon: '♙', label: 'Contactos', items: ['clients', 'suppliers'] },
    { id: 'administracion', icon: '▤', label: 'Administración', items: ['reports', 'users'] }
];
let navGroupsOpen = { ventas: true, compras: true, inventario: true, contactos: true, administracion: false };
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
    const item = navs.find(entry => entry[0] === id);
    if (!item || !canView(id)) return '';
    return `<button type="button" ${page === id ? 'class="active" aria-current="page"' : ''} onclick="go('${id}')">
        <span class="nav-icon" aria-hidden="true">${item[1]}</span>${item[2]}
    </button>`;
}
function renderSidebarNav() {
    const groupsHtml = navGroups.map(group => {
        const visibleItems = group.items.filter(id => canView(id));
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
    }).join('');
    return `${renderNavItem('dashboard')}${groupsHtml}`;
}
let serialPicker = null;
let serialPickerContext = '';
let productPicker = null;
function clearSerialPicker() {
    serialPicker?.destroy();
    serialPicker = null;
    serialPickerContext = '';
}

function clearMovementPickers() {
    productPicker?.destroy();
    productPicker = null;
    clearSerialPicker();
}
function initializeMovementProductSearch() {
    const container = $('#product-search');
    if (!container) return;
    const form = $('#entryform');
    productPicker = NexoSerialPicker.mountProduct(container, {
        products: S.products.filter(product => product.active),
        onChange(code) {
            if (form.elements.code.value !== code) {
                form.elements.code.value = code;
                $('#serial-editor').replaceChildren();
            }
            showAvailable();
        }
    });
}

async function api(path, data) { const r = await fetch('/api/' + path, { method: data ? 'POST' : 'GET', headers: data ? { 'Content-Type': 'application/json' } : {}, body: data ? JSON.stringify(data) : undefined }); const j = await r.json(); if (!r.ok) throw Object.assign(new Error(j.error || 'No se pudo conectar.'), { status: r.status }); return j }
async function load() {
    try {
        S = await api('state');
        render();
    } catch (error) {
        if (error.status === 401) {
            showLogin();
            return;
        }
        $('#app').innerHTML = '<div class="login"><div class="login-card"><div class="brand"><b>n</b> nexo</div><h1>No se pudo abrir el sistema</h1><p>' + esc(error.message) + '</p><button class="button" onclick="load()">Reintentar</button></div></div>';
    }
}

function showLogin(message = '') { S = null; $('#app').innerHTML = `<div class="login"><div class="login-card"><div class="brand"><b>n</b> nexo</div><h1>Tu inventario, conectado.</h1><p>Inicia sesión con el usuario de tu ubicación.</p><form id="loginform" style="display:grid;gap:18px;margin-top:25px"><label>Correo electrónico<input type="email" name="email" required autocomplete="username" maxlength="160"></label><label>Contraseña<input type="password" name="password" required autocomplete="current-password" maxlength="256"></label><div class="error" id="loginerror" role="alert" style="display:${message ? 'block' : 'none'}">${esc(message)}</div><button class="button" type="submit" style="margin-top:0">Iniciar sesión →</button></form><p style="font-size:11px;margin-top:20px">¿Olvidaste tu contraseña? Solicita al administrador que la restablezca.</p></div></div>`; $('#loginform').onsubmit = async e => { e.preventDefault(); const b = e.target.querySelector('button'), error = $('#loginerror'); b.disabled = true; error.style.display = 'none'; try { await api('login', Object.fromEntries(new FormData(e.target))); page = 'dashboard'; await load() } catch (err) { error.textContent = err.message; error.style.display = 'block' } finally { b.disabled = false } } }
async function logout() { try { await api('logout', {}); setMenu(false); showLogin() } catch (e) { toast(e.message) } }
function openPassword() { const m = $('#modal'); m.innerHTML = `<button class="close" aria-label="Cerrar" onclick="$('#modal').close()">×</button><h2>Cambiar contraseña</h2><p>Usa al menos 12 caracteres. Al guardar se cerrarán tus sesiones.</p><form id="passwordform" style="display:grid;gap:18px"><label>Contraseña actual<input name="currentPassword" type="password" autocomplete="current-password" required maxlength="256"></label><label>Nueva contraseña<input name="password" type="password" autocomplete="new-password" required minlength="12" maxlength="256"></label><div class="error" role="alert" id="passworderror"></div><button class="button" type="submit">Guardar contraseña</button></form>`; $('#passwordform').onsubmit = async e => { e.preventDefault(); const b = e.target.querySelector('button'); b.disabled = true; try { await api('password', Object.fromEntries(new FormData(e.target))); m.close(); showLogin('Contraseña actualizada. Inicia sesión nuevamente.') } catch (err) { $('#passworderror').textContent = err.message; $('#passworderror').style.display = 'block' } finally { b.disabled = false } }; m.showModal() }
function toast(t) { const e = $('#toast'); e.textContent = t; e.hidden = false; setTimeout(() => e.hidden = true, 4000) }
const mobileLayout = matchMedia('(max-width: 900px)');
function setMenu(open, returnFocus = false) {
    const toggle = $('#menu-toggle');
    if (!toggle) return;
    const isOpen = mobileLayout.matches && open;
    document.body.classList.toggle('menu-open', isOpen);
    toggle.setAttribute('aria-expanded', String(isOpen));
    $('#app-sidebar').inert = mobileLayout.matches && !isOpen;
    $('#app-main').inert = isOpen;
    if (isOpen) $('#menu-close').focus();
    else if (returnFocus && mobileLayout.matches) toggle.focus();
}
mobileLayout.addEventListener('change', () => setMenu(false));
document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && document.body.classList.contains('menu-open') && !$('#modal').open) {
        setMenu(false, true);
    }
});
function go(destination) {
    if (!canView(destination)) return;
    const mobile = mobileLayout.matches;
    page = destination;
    const parentGroup = navGroups.find(group => group.items.includes(destination));
    if (parentGroup) navGroupsOpen[parentGroup.id] = true;
    query = filter = from = to = '';
    catalogStatus = 'active';
    setMenu(false);
    render();
    if (mobile) $('#content h1')?.focus();
}
function stock(code, loc) {
    const codes = new Set(code ? [code] : S.products.filter(product => product.active).map(product => product.code));
    return S.stock.filter(row => codes.has(row.code) && (!loc || row.location === loc))
        .reduce((total, row) => total + row.quantity, 0);
}
function localDay(d) { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Caracas', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(d)) }
function visibleEvents(kind) { return S.events.filter(e => (!kind || e.kind === kind) && (!filter || e.origin === filter || e.destination === filter) && (!from || localDay(e.date) >= from) && (!to || localDay(e.date) <= to) && (!query || (e.code + ' ' + (e.product_name || P(e.code)) + ' ' + e.supplier).toLowerCase().includes(query.toLowerCase()))) }
function relevantProducts(includeHidden = false) {
    return S.products.filter(product => (includeHidden || product.active)
        && (product.code + ' ' + product.name).toLowerCase().includes(query.toLowerCase()));
}
function dashboardMovementAction() {
    const next = movementActions.find(([kind]) => mayRegister(kind));
    return next ? btn('+ ' + next[1], `openForm('${next[0]}')`) : '';
}
function render() {
    if (!S) return;
    if (!canView(page)) page = 'dashboard';
    const title = navs.find(item => item[0] === page)?.[2] || '';
    const initial = esc(S.user.name.slice(0, 1).toUpperCase());
    $('#app').innerHTML = `
        <div class="mobile-shade" aria-hidden="true" onclick="setMenu(false, true)"></div>
        <aside id="app-sidebar" aria-label="Navegación de Nexo">
          <div class="sidebar-header">
            <div class="brand"><b>n</b><div>nexo<small>INVENTARIO CONECTADO</small></div></div>
            <button id="menu-close" class="menu-close" type="button" aria-label="Cerrar menú" onclick="setMenu(false, true)">×</button>
          </div>
          <div class="nav-label">ESPACIO DE TRABAJO</div>
          <nav aria-label="Secciones">${renderSidebarNav()}</nav>
          <div class="side-bottom">
            <div class="userbox"><span class="avatar">${initial}</span><div>${esc(S.user.name)}<small>${admin() ? 'Administrador' : esc(L(S.user.location))}</small></div></div>
            <button class="inline-link sidebar-action" type="button" onclick="setMenu(false); openPassword()">Cambiar contraseña</button>
            <button class="inline-link sidebar-action" type="button" onclick="logout()">Cerrar sesión</button>
          </div>
        </aside>
        <main id="app-main">
          <header>
            <button id="menu-toggle" class="menu" type="button" aria-label="Abrir menú" aria-expanded="false" aria-controls="app-sidebar" onclick="setMenu(true)"><span aria-hidden="true"></span></button>
            <div class="breadcrumb"><span class="breadcrumb-parent">Mi negocio / </span><strong>${title}</strong></div>
            <div class="header-right"><button class="inline-link" type="button" onclick="load()">↻ Actualizar</button><span class="avatar">${initial}</span></div>
          </header>
          <div id="content"></div>
          <p class="footnote">Nexo · Inventario multisucursal / Horario de Caracas</p>
        </main>`;
    setMenu(false);
    content();
}
function heading(title, subtitle, action = '') { return `<div class="heading"><div><h1 tabindex="-1">${title}</h1><p>${subtitle}</p></div>${action}</div>` }
function btn(label, action, secondary = false) { return `<button class="button ${secondary ? 'secondary' : ''}" onclick="${action}">${label}</button>` }
function locationSelect(id = 'filter', all = true) { return `<select aria-label="Ubicación" id="${id}" onchange="filter=this.value;content()">${all ? '<option value="">Todas las ubicaciones</option>' : ''}${S.locations.filter(l => admin() || l.id === S.user.location).map(l => `<option value="${esc(l.id)}" ${filter === l.id ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select>` }
function toolbar(dates = false) { return `<div class="toolbar"><input class="search" aria-label="Buscar producto" placeholder="⌕  Buscar por nombre o código…" value="${esc(query)}" oninput="query=this.value;updateRows()">${locationSelect()}${dates ? `<label>Desde<input type="date" value="${from}" onchange="from=this.value;content()"></label><label>Hasta<input type="date" value="${to}" onchange="to=this.value;content()"></label>` : ''}<button class="button secondary" onclick="exportCSV()">↓ Exportar CSV</button></div>` }
function eventTable(events, compact = false) {
    const accountsByEvent = new Map((S.financialAccounts || []).filter(a => a.event_id).map(a => [a.event_id, a]));
    return `<div class="table-wrap"><table><thead><tr><th>Producto</th><th>Movimiento</th>${compact ? '' : '<th>Origen → destino</th><th>Proveedor</th>'}<th>Cantidad</th><th>Seriales</th><th>Fecha</th>${compact ? '' : '<th>Cuenta</th>'}</tr></thead><tbody>${events.map(e => {
        const linked = accountsByEvent.get(e.id);
        return `<tr><td><strong>${esc((e.product_name || P(e.code)))}</strong><small>${esc(e.code)}</small></td><td><span class="badge ${e.kind === 'venta' ? 'warn' : ''}">${typeNames[e.kind]}</span></td>${compact ? '' : `<td>${esc(L(e.origin))} → ${esc(L(e.destination))}</td><td>${esc(e.supplier || '—')}</td>`}<td><strong>${num(e.quantity)}</strong> <small>unidades</small></td><td class="serial-cell">${esc((e.current_serials || e.serials)?.join(", ") || "Histórico sin serial")}</td><td>${date(e.date)}</td>${compact ? '' : `<td>${linked ? `<button type="button" class="inline-link" data-id="${esc(linked.id)}" onclick="openAccountDetail(this.dataset.id)">Ver detalle (${linked.status === 'pagada' ? 'Contado/Pagada' : 'Crédito'})</button>` : '—'}</td>`}</tr>`;
    }).join('') || `<tr><td colspan="${compact ? 5 : 8}" class="empty">No hay movimientos para este filtro.</td></tr>`}</tbody></table></div>`;
}
function labelTableCells(scope) {
    for (const table of scope.querySelectorAll('table:not([data-mobile-ready])')) {
        const headings = Array.from(table.tHead?.rows[0]?.cells || [], cell => cell.textContent.trim());
        for (const group of table.tBodies) {
            for (const row of group.rows) {
                if (row.cells.length !== headings.length) continue;
                Array.from(row.cells).forEach((cell, index) => { cell.dataset.label = headings[index]; });
            }
        }
        table.dataset.mobileReady = '';
    }
}
function content() {
    if (!canView(page)) { page = 'dashboard'; render(); return; }
    renderContent();
    if (!S.serialTracking) {
        $('#content').insertAdjacentHTML('afterbegin', '<div class="notice"><p>' +
            (admin() ? 'Para activar los seriales, ejecuta sql/05-seriales-y-sucursales.sql en la base de Nexo. Las consultas siguen disponibles.'
                : 'El registro de motos está pendiente de configuración por el administrador.') + '</p></div>');
    }
    labelTableCells($('#content'));
}
function renderContent() {
    if (page === 'serials') {
        $('#content').innerHTML = serialsPage();
        updateRows();
        return;
    }
    if (page === 'receivables') {
        $('#content').innerHTML = accountsPage('cobrar');
        updateRows();
        return;
    }
    if (page === 'payables') {
        $('#content').innerHTML = accountsPage('pagar');
        updateRows();
        return;
    }
    if (page === 'clients') {
        $('#content').innerHTML = contactsPage('cliente');
        updateRows();
        return;
    }
    if (page === 'suppliers') {
        $('#content').innerHTML = contactsPage('proveedor');
        updateRows();
        return;
    }

    const c = $('#content'); if (page === 'dashboard') { const total = stock(), sales = S.events.filter(e => e.kind === 'venta').reduce((a, e) => a + e.quantity, 0), low = S.products.filter(p => p.active && stock(p.code) <= p.minimum).length, locs = S.locations.filter(l => admin() || l.id === S.user.location), max = Math.max(1, ...locs.map(l => stock(null, l.id))), sold = locs.map(l => S.events.filter(e => e.kind === 'venta' && e.origin === l.id).reduce((a, e) => a + e.quantity, 0)), sum = sold.reduce((a, b) => a + b, 0); let start = 0; const colors = ['#205c46', '#86a987', '#c4d9a5']; const gradient = sold.map((v, i) => { let s = start; start += sum ? v / sum * 100 : 0; return colors[i] + ' ' + s + '% ' + start + '%' }).join(','); c.innerHTML = heading('Vista general', 'Todo tu inventario. Una sola mirada.', dashboardMovementAction()) + (!S.imported && admin() ? `<div class="notice"><div><strong>Tu Excel está listo para importar</strong><p>11 productos · 3 compras · 5 traslados · 9 ventas. Se importará una sola vez.</p></div>${btn('Importar datos del Excel', "importData(this)")}</div>` : '') + `<div class="stats">${[['Existencias totales', total, 'Unidades disponibles', '▦'], ['Unidades vendidas', sales, 'Acumulado de movimientos', '↗'], ['Productos registrados', S.products.filter(p => p.active).length, 'Catálogo de productos', '◇'], ['Stock bajo o agotado', low, 'Productos bajo el mínimo global', '!']].map((x, i) => `<div class="stat ${i === 0 ? 'featured' : ''}"><div class="stat-top">${x[0]}<span class="stat-icon">${x[3]}</span></div><div class="stat-number">${num(x[1])}</div><div class="stat-note">${x[2]}</div></div>`).join('')}</div><div class="grid"><section class="panel"><div class="panel-head"><div><h2>Existencias por ubicación</h2><div class="caption">Distribución actual del inventario</div></div><span class="badge">Unidades</span></div><div class="bars">${locs.map(l => `<div class="bar-group"><strong>${stock(null, l.id)}</strong><div class="bar" style="height:${stock(null, l.id) / max * 145}px"></div></div>`).join('')}</div><div class="bar-labels">${locs.map(l => `<span>${esc(l.name)}</span>`).join('')}</div></section><section class="panel"><div class="panel-head"><div><h2>Ventas por ubicación</h2><div class="caption">Unidades vendidas · acumulado</div></div></div><div class="donut-wrap"><div class="donut" role="img" aria-label="${locs.map((l, i) => l.name + ': ' + sold[i]).join(', ')}" style="background:${sum ? 'conic-gradient(' + gradient + ')' : '#edf1e7'}"><div class="donut-hole"><strong>${num(sum)}</strong><span>unidades vendidas</span></div></div><div class="legend">${locs.map((l, i) => `<div class="legend-row"><i class="dot" style="background:${colors[i]}"></i>${esc(l.name)}<strong>${sold[i]}</strong></div>`).join('')}</div></div></section></div><section class="panel" style="margin-top:24px"><div class="panel-head"><div><h2>Últimos movimientos</h2><div class="caption">El pulso de tu negocio</div></div>${canView('reports') ? '<button class="inline-link" onclick="go(\'reports\')">Ver historial →</button>' : ''}</div>${eventTable(S.events.slice(0, 5), true)}</section>`; return }
    if (['sales', 'purchases', 'transfers'].includes(page)) { const kind = { sales: 'venta', purchases: 'compra', transfers: 'traslado' }[page]; c.innerHTML = heading({ sales: 'Ventas', purchases: 'Entradas y compras', transfers: 'Traslados entre ubicaciones' }[page], { sales: 'Cada venta actualiza las existencias de su ubicación.', purchases: 'Registra mercancía recibida y su proveedor.', transfers: 'Mueve inventario con origen, destino y cantidad.' }[page], mayRegister(kind) ? btn('+ ' + { sales: 'Registrar venta', purchases: 'Registrar entrada', transfers: 'Nuevo traslado' }[page], `openForm('${kind}')`) : '') + `<section class="panel">${toolbar(true)}<div id="rows"></div></section>`; updateRows(); return }
    if (page === 'inventory') { c.innerHTML = heading('Inventario', 'Existencias disponibles por producto y ubicación.', mayRegister('compra') ? btn('+ Añadir inventario', "openForm('compra')") : '') + `<section class="panel">${toolbar()}<div id="rows"></div></section>`; updateRows(); return }
    if (page === 'products') {
        c.innerHTML = heading('Productos', 'Consulta y actualiza el catálogo.', admin() ? btn('+ Nuevo producto', "openForm('product')") : '') +
            `<section class="panel"><div class="toolbar">
                <input class="search" placeholder="Buscar producto…" aria-label="Buscar producto" value="${esc(query)}" oninput="query=this.value;updateRows()">
                ${admin() ? `<select aria-label="Estado del producto" onchange="catalogStatus=this.value;updateRows()">
                    <option value="active" ${catalogStatus === 'active' ? 'selected' : ''}>Visibles</option>
                    <option value="hidden" ${catalogStatus === 'hidden' ? 'selected' : ''}>Ocultos</option>
                    <option value="all" ${catalogStatus === 'all' ? 'selected' : ''}>Todos</option>
                </select>` : ''}
            </div><div id="rows"></div></section>`;
        updateRows();
        return;
    }
    if (page === 'reports') { c.innerHTML = heading('Reportes', 'Resumen de ventas, existencias e historial de operaciones.') + `<section class="panel">${toolbar(true)}<div id="rows"></div></section>`; updateRows(); return }
    if (page === 'users' && admin()) c.innerHTML = usersPage();
}
function usersPage() {
    const rows = S.users.map(user => {
        const isAdmin = user.role === 'admin';
        const permissions = isAdmin ? 'Acceso completo' : accountPermissions
            .filter(([action]) => user.permissions.includes(action)).map(([, label]) => label).join(', ') || 'Solo consulta';
        const status = user.active ? 'Activo' : 'Inactivo';
        return `<tr>
            <td><strong>${esc(user.name)}</strong><small>${esc(user.email)}</small></td>
            <td>${isAdmin ? 'Administrador' : 'Operador'}</td>
            <td>${isAdmin ? 'Todas' : esc(L(user.location))}</td>
            <td class="permission-cell">${esc(permissions)}</td>
            <td><span class="badge ${user.active ? '' : 'red'}">${status}</span></td>
            <td><div class="row-actions">
                <button class="inline-link" data-key="${esc(user.email)}" onclick="openForm('user',this.dataset.key)">Editar</button>
                ${user.email !== S.user.email ? statusButton('user', user.email, user.active) : ''}
            </div></td>
        </tr>`;
    }).join('');
    return heading('Usuarios y accesos', 'Asigna el rol y las acciones de cada cuenta.', btn('+ Crear usuario', "openForm('user')")) +
        `<section class="panel"><div class="table-wrap"><table>
            <thead><tr><th>Usuario</th><th>Rol</th><th>Ubicación</th><th>Permisos</th><th>Estado</th><th>Acciones</th></tr></thead>
            <tbody>${rows}</tbody></table></div></section>`;
}
function productsTable() {
    const products = relevantProducts(admin()).filter(product =>
        catalogStatus === 'all' || !!product.active === (catalogStatus === 'active'));
    const rows = products.map(product => `<tr>
        <td><strong>${esc(product.name)}</strong><small>${esc(product.code)}</small></td>
        <td>${product.minimum}</td><td>${stock(product.code)}</td>
        ${admin() ? `<td><span class="badge ${product.active ? '' : 'red'}">${product.active ? 'Visible' : 'Oculto'}</span></td>
        <td><div class="row-actions">
            <button class="inline-link" data-key="${esc(product.code)}" onclick="openForm('product',this.dataset.key)">Editar</button>
            ${statusButton('product', product.code, product.active)}
        </div></td>` : ''}
    </tr>`).join('');
    return `<div class="table-wrap"><table>
        <thead><tr><th>Producto</th><th>Mínimo de referencia</th><th>Existencias</th>${admin() ? '<th>Estado</th><th>Acciones</th>' : ''}</tr></thead>
        <tbody>${rows || '<tr><td class="empty">No se encontraron productos.</td></tr>'}</tbody></table></div>`;
}
function serialsPage() {
    const intro = heading('Seriales de las motos', 'Consulta unidades disponibles y vendidas y corrige sus seriales.');
    if (!S.serialCorrectionEnabled) {
        return intro + '<div class="notice"><p>Activa esta función ejecutando sql/07-correccion-seriales.sql en la base de Nexo.</p></div>';
    }
    return intro + `<section class="panel"><div class="toolbar">
        <input class="search" type="search" aria-label="Buscar moto para corregir serial" placeholder="Buscar serial, modelo o código…"
            value="${esc(query)}" oninput="query=this.value;updateRows()">
        </div><div id="rows"></div></section>`;
}
function serialManagementRows() {
    const search = query.toLowerCase().trim();
    const units = S.serialUnits.filter(unit => (unit.code + ' ' + unit.product_name + ' ' + (unit.serial || '')).toLowerCase().includes(search));
    const unitRows = units.map(unit => `<tr>
        <td><strong>${esc(unit.product_name)}</strong><small>${esc(unit.code)}</small></td>
        <td class="serial-cell">${esc(unit.serial || 'Pendiente de identificar')}</td>
        <td>${unit.sold ? 'Vendida' : esc(L(unit.location))}</td>
        <td>${unit.serial ? `<button type="button" class="inline-link" data-id="${esc(unit.id)}" onclick="openSerialCorrection(this.dataset.id)">Corregir serial</button>` : ''}</td>
    </tr>`).join('');
    const corrections = S.serialCorrections.filter(item => !search
        || (item.previous_serial + ' ' + item.new_serial).toLowerCase().includes(search));
    return `<div class="table-wrap"><table><thead><tr><th>Moto</th><th>Serial actual</th><th>Ubicación / estado</th><th>Acción</th></tr></thead>
        <tbody>${unitRows || '<tr><td class="empty">No se encontraron motos.</td></tr>'}</tbody></table></div>
        <h2 style="margin-top:24px">Historial de correcciones</h2><p class="caption">Hasta 200 correcciones recientes.</p>
        <div class="table-wrap"><table><thead><tr><th>Serial anterior</th><th>Serial nuevo</th><th>Motivo</th><th>Administrador</th><th>Fecha</th></tr></thead>
        <tbody>${corrections.map(item => `<tr><td>${esc(item.previous_serial)}</td><td>${esc(item.new_serial)}</td>
            <td class="serial-cell">${esc(item.reason)}</td><td>${esc(item.actor)}</td><td>${date(item.corrected_at)}</td></tr>`).join('')
            || '<tr><td class="empty">No hay correcciones para esta búsqueda.</td></tr>'}</tbody></table></div>`;
}
function openSerialCorrection(unitId) {
    if (!admin() || !S.serialCorrectionEnabled) return;
    const unit = S.serialUnits.find(item => String(item.id) === String(unitId));
    if (!unit?.serial) return;
    clearMovementPickers();
    formId = crypto.randomUUID();
    const modal = $('#modal');
    modal.innerHTML = `<button class="close" type="button" aria-label="Cerrar" onclick="$('#modal').close()">×</button>
        <h2>Corregir serial</h2><p>${esc(unit.product_name)} · ${unit.sold ? 'Moto vendida' : esc(L(unit.location))}</p>
        <form id="entryform"><div class="form-grid">
            <input type="hidden" name="unitId" value="${esc(unit.id)}">
            <label class="full">Serial actual<input name="previousSerial" value="${esc(unit.serial)}" readonly></label>
            <label class="full">Serial correcto<input name="newSerial" required maxlength="80" autocomplete="off"></label>
            <label class="full">Motivo de la corrección<textarea name="reason" required minlength="3" maxlength="400" rows="3"></textarea></label>
        </div><div class="error" id="formerror" role="alert"></div>
        <div class="form-footer"><button class="button secondary" type="button" onclick="$('#modal').close()">Cancelar</button>
            <button class="button" type="submit">Guardar corrección</button></div></form>`;
    $('#entryform').onsubmit = event => submit(event,'serial-correction');
    modal.showModal();
}
function statusButton(kind, key, active) {
    const label = kind === 'product' ? (active ? 'Ocultar' : 'Mostrar') : (active ? 'Desactivar' : 'Reactivar');
    return `<button class="inline-link" data-key="${esc(key)}" data-active="${active ? 0 : 1}" onclick="changeStatus('${kind}',this)">${label}</button>`;
}
function inventorySummary() { const locs = S.locations.filter(l => (admin() || l.id === S.user.location) && (!filter || filter === l.id)); return `<div class="table-wrap"><table><thead><tr><th>Producto</th>${locs.map(l => '<th>' + esc(l.name) + '</th>').join('')}<th>Total</th><th>Estado</th></tr></thead><tbody>${relevantProducts().map(p => { const total = locs.reduce((a, l) => a + stock(p.code, l.id), 0); return `<tr><td><div class="cell-product"><span class="product-mark">◇</span><div><strong>${esc(p.name)}</strong><small>${esc(p.code)}</small></div></div></td>${locs.map(l => `<td>${stock(p.code, l.id)}</td>`).join('')}<td><strong>${total}</strong></td><td><span class="badge ${total === 0 ? 'red' : total <= p.minimum ? 'warn' : ''}">${total === 0 ? 'Agotado' : total <= p.minimum ? 'Stock bajo' : 'Disponible'}</span></td></tr>` }).join('') || '<tr><td class="empty">No se encontraron productos.</td></tr>'}</tbody></table></div>` }
function inventoryTable() {
    const units = S.units.filter(unit => (!filter || unit.location === filter)
        && (unit.code + ' ' + P(unit.code) + ' ' + (unit.serial || '')).toLowerCase().includes(query.toLowerCase()));
    const pendingGroups = new Set();
    const rows = units.map(unit => {
        const group = JSON.stringify([unit.code,unit.location]);
        const identify = !unit.serial && !pendingGroups.has(group) && mayRegister('compra');
        if (identify) pendingGroups.add(group);
        return `<tr><td><strong>${esc(P(unit.code))}</strong><small>${esc(unit.code)}</small></td>
            <td>${esc(unit.serial || 'Pendiente de identificar')}</td><td>${esc(L(unit.location))}</td>
            <td>${identify ? `<button type="button" class="inline-link" data-code="${esc(unit.code)}" data-location="${esc(unit.location)}" onclick="openIdentify(this.dataset.code,this.dataset.location)">Completar seriales</button>` : ''}</td></tr>`;
    }).join('');
    return inventorySummary() + `<h2 style="margin:24px 0 16px">Motos por serial</h2>
        <div class="table-wrap"><table><thead><tr><th>Producto</th><th>Serial</th><th>Ubicación</th><th>Acción</th></tr></thead>
        <tbody>${rows || '<tr><td class="empty">No hay unidades disponibles.</td></tr>'}</tbody></table></div>`;
}
function openIdentify(code, location) {
    if (!mayRegister('compra')) return;
    clearMovementPickers();
    const count = S.units.filter(unit => unit.code === code && unit.location === location && !unit.serial).length;
    const modal = $('#modal');
    formId = crypto.randomUUID();
    modal.innerHTML = `<button class="close" aria-label="Cerrar" onclick="$('#modal').close()">×</button>
        <h2>Completar seriales</h2><p>${esc(P(code))} · ${esc(L(location))}. Hay ${count} unidades antiguas por identificar. Esto conserva las existencias actuales.</p>
        <form id="entryform"><input name="code" type="hidden" value="${esc(code)}">
            <input name="location" type="hidden" value="${esc(location)}"><input name="kind" type="hidden" value="compra">
            <label>Cantidad a identificar<input name="quantity" type="number" min="1" max="${Math.min(count,100)}" value="1" required oninput="updateSerialFields()"></label>
            <div id="serial-editor"></div><div class="error" id="formerror" role="alert"></div>
            <div class="form-footer"><button class="button secondary" type="button" onclick="$('#modal').close()">Cancelar</button><button class="button" type="submit">Guardar seriales</button></div>
        </form>`;
    $('#entryform').onsubmit = event => submit(event,'serials');
    updateSerialFields();
    modal.showModal();
}
function updateRows() {
    renderRows();
    const rows = $('#rows');
    if (rows) labelTableCells(rows);
}
function renderRows() { const r = $('#rows'); if (!r) return; if (page === 'serials' && admin()) r.innerHTML = serialManagementRows(); else if (page === 'receivables') r.innerHTML = accountsRows('cobrar'); else if (page === 'payables') r.innerHTML = accountsRows('pagar'); else if (page === 'clients') r.innerHTML = contactsTable('cliente'); else if (page === 'suppliers') r.innerHTML = contactsTable('proveedor'); else if (page === 'inventory') r.innerHTML = inventoryTable(); else if (page === 'products') r.innerHTML = productsTable(); else if (page === 'reports') { const ev = visibleEvents(), sold = ev.filter(e => e.kind === 'venta').reduce((a, e) => a + e.quantity, 0); r.innerHTML = `<div class="notice"><p><strong>${sold}</strong> unidades vendidas en el período · <strong>${ev.length}</strong> movimientos · <strong>${stock(null, filter)}</strong> unidades disponibles actualmente</p></div><h2 style="margin-bottom:16px">Resumen de ventas por producto</h2><div class="table-wrap"><table><thead><tr><th>Producto</th><th>Unidades vendidas</th></tr></thead><tbody>${relevantProducts().map(p => ({ p, q: ev.filter(e => e.kind === 'venta' && e.code === p.code).reduce((a, e) => a + e.quantity, 0) })).filter(x => x.q).map(x => `<tr><td>${esc(x.p.name)}</td><td>${x.q}</td></tr>`).join('') || '<tr><td class="empty">Sin ventas en el período.</td></tr>'}</tbody></table></div><h2 style="margin:24px 0 16px">Resumen de existencias actuales</h2>${inventoryTable()}<h2 style="margin:24px 0 16px">Historial de movimientos</h2>${eventTable(ev)}`; } else r.innerHTML = eventTable(visibleEvents({ sales: 'venta', purchases: 'compra', transfers: 'traslado' }[page])) }
function options(locs, value) { return locs.map(l => `<option value="${esc(l.id)}" ${value === l.id ? 'selected' : ''}>${esc(l.name)}</option>`).join('') }
function openForm(kind, key) {
    if (['venta','compra','traslado'].includes(kind) && !mayRegister(kind)) return;
    if (['user','product'].includes(kind) && !admin()) return;
    clearMovementPickers();
    formId = crypto.randomUUID();
    const modal = $('#modal');
    let fields = '', title = '', sub = '';
    if (kind === 'product') {
        const product = S.products.find(item => item.code === key);
        title = product ? 'Editar producto' : 'Nuevo producto';
        fields = `
            <input type="hidden" name="mode" value="${product ? 'edit' : 'create'}">
            <label>Código<input name="code" value="${esc(product?.code)}" ${product ? 'readonly' : ''} required maxlength="40" pattern="[A-Za-z0-9_\\-]+" style="codigo" placeholder="MOT012">
            </label>

            <label>Nombre del producto<input name="name" value="${esc(product?.name)}" required maxlength="160"></label>

            <label>Stock mínimo global<input name="minimum" type="number" min="0" step="1" value="${product?.minimum ?? 2}" required></label>`;
    } else if (kind === 'user') {
        const user = S.users.find(item => item.email === key);
        title = user ? 'Editar usuario' : 'Crear usuario';
        sub = user ? 'Deja la contraseña vacía para conservar la actual.' : 'Elige el rol, la ubicación y los permisos de la cuenta.';
        fields = userFields(user); } else {
        title = { venta: 'Registrar venta', compra: 'Registrar entrada', traslado: 'Nuevo traslado' }[kind];
        sub = kind === 'compra' ? 'Registra el serial individual de cada moto recibida.'
            : 'Busca y añade las motos disponibles. La cantidad se calcula con tu selección.';
        fields = movementFields(kind);
    } modal.innerHTML = `<button class="close" aria-label="Cerrar" onclick="$('#modal').close()">×</button><h2>${title}</h2><p>${sub}</p><form id="entryform"><div class="form-grid">${fields}</div><div class="error" role="alert" id="formerror"></div><div class="form-footer"><button type="button" class="button secondary" onclick="$('#modal').close()">Cancelar</button><button class="button" type="submit">Guardar ${kind === 'product' ? 'producto' : kind === 'user' ? 'usuario' : 'movimiento'}</button></div></form>`; $('#entryform').onsubmit = e => submit(e, kind); if (kind === 'user') updateRoleFields(); if (kind === 'compra' || kind === 'venta') initializeMovementProductSearch(); modal.showModal(); showAvailable() }
function movementFields(kind) {
    const entering = kind === 'compra';
    const searchableProduct = entering || kind === 'venta';
    const own = S.locations.filter(location => admin() || location.id === S.user.location);
    const providers = (S.contacts || []).filter(c => c.active && (c.kind === 'proveedor' || c.kind === 'ambos'));
    const clients = (S.contacts || []).filter(c => c.active && (c.kind === 'cliente' || c.kind === 'ambos'));
    const canLinkAccount = S.accountsEnabled && ((entering && canAccount('pagar')) || (kind === 'venta' && canAccount('cobrar')));
    const supplierBlock = entering
        ? (providers.length
            ? `<label>Proveedor<select name="contactId" onchange="syncMovementSupplier(this)">
                <option value="">Escribir nombre manualmente…</option>
                ${providers.map(c => `<option value="${esc(c.id)}" data-name="${esc(c.name)}">${esc(c.name)}${c.document_id ? ' · ' + esc(c.document_id) : ''}</option>`).join('')}
            </select></label>
            <label id="manual-supplier-wrap">Nombre del proveedor<input name="supplier" required maxlength="160" placeholder="Nombre del proveedor"></label>`
            : '<label class="full">Proveedor<input name="supplier" required maxlength="160" placeholder="Nombre del proveedor"></label>')
        : '';
    const clientBlock = kind === 'venta' && canLinkAccount && clients.length
        ? `<label class="full">Cliente (opcional para cuenta por cobrar)<select name="contactId">
            <option value="">Sin cliente registrado</option>
            ${clients.map(c => `<option value="${esc(c.id)}">${esc(c.name)}${c.document_id ? ' · ' + esc(c.document_id) : ''}</option>`).join('')}
        </select></label>`
        : '';
    const financeBlock = canLinkAccount
        ? `<fieldset class="full permission-options" style="margin-top:4px">
            <legend>Condición financiera (${entering ? 'Cuenta por pagar' : 'Cuenta por cobrar'})</legend>
            <div class="form-grid">
                <label class="full">Condición de pago<select name="paymentCondition" onchange="updateMovementFinanceFields()">
                    <option value="">Solo inventario (sin monto)</option>
                    <option value="contado">Al contado</option>
                    <option value="credito">A crédito</option>
                </select></label>
                <div id="movement-finance-fields" class="full form-grid" hidden>
                    <label>Moneda<select name="currency" onchange="updateCurrencyConversion()">
                        ${accountCurrencies.map(c => `<option value="${c}">${c}</option>`).join('')}
                    </select></label>
                    <label>Unidades por 1 USD<input name="exchangeRate" type="number" step="0.0001" min="0.0001" value="1" oninput="updateCurrencyConversion()"></label>
                    <label>Monto total<input name="originalAmount" type="number" step="0.01" min="0.01" placeholder="Ej. 1500.00" oninput="updateCurrencyConversion()"></label>
                    <label id="finance-method-wrap">Método de pago<select name="paymentMethod">
                        ${Object.entries(paymentMethodNames).map(([k, label]) => `<option value="${k}">${label}</option>`).join('')}
                    </select></label>
                    <label id="finance-due-wrap" hidden>Fecha de vencimiento (opcional)<input name="dueDate" type="date"></label>
                    <label id="finance-initial-wrap" hidden>Abono inicial (opcional)<input name="initialPayment" type="number" step="0.01" min="0" placeholder="0.00"></label>
                    <label class="full" id="finance-ref-wrap">Referencia de pago (opcional)<input name="paymentReference" maxlength="80" placeholder="Ej. Recibo / Ref. transferencia"></label>
                    <div class="full conversion-box" id="currency-preview">Equivalente en USD: <strong>USD 0,00</strong></div>
                </div>
            </div>
        </fieldset>`
        : '';
    return `
        <input type="hidden" name="kind" value="${kind}">
        ${supplierBlock}
        ${entering ? `<label class="full">Destino<select name="destination">${options(own)}</select></label>` : ''}
        ${searchableProduct ? '<input name="code" type="hidden" value=""><div id="product-search" class="full"></div>' : `<label class="full">Producto<select name="code" required onchange="showAvailable()">
            <option value="">Selecciona un producto</option>
            ${S.products.filter(product => product.active).map(product => `<option value="${esc(product.code)}">${esc(product.code + ' · ' + product.name)}</option>`).join('')}
        </select></label>`}
        ${entering ? '' : `<label>Origen<select name="origin" onchange="showAvailable()">${options(own)}</select></label>`}
        ${kind === 'traslado' ? `<label>Destino<select name="destination">${options(S.locations, 'Sucursal 1')}</select></label>` : ''}
        <label>${entering ? 'Cantidad' : 'Cantidad seleccionada'}
            <input name="quantity" type="number" min="1" max="100" step="1" value="${entering ? 1 : 0}"
                ${entering ? 'required oninput="updateSerialFields()"' : 'readonly'}>
        </label>
        <div class="full caption" id="available"></div><div class="full" id="serial-editor"></div>
        ${clientBlock}
        ${financeBlock}
        <label class="full">Observaciones (opcional)<textarea name="note" rows="2" maxlength="400"></textarea></label>`;
}
function syncMovementSupplier(select) {
    const form = $('#entryform');
    if (!form) return;
    const option = select.selectedOptions[0];
    const manualWrap = $('#manual-supplier-wrap');
    const supplierInput = form.elements.supplier;
    if (select.value && option?.dataset.name) {
        supplierInput.value = option.dataset.name;
        if (manualWrap) manualWrap.hidden = true;
    } else {
        supplierInput.value = '';
        if (manualWrap) manualWrap.hidden = false;
    }
}
function updateMovementFinanceFields() {
    const form = $('#entryform');
    const box = $('#movement-finance-fields');
    if (!form || !box) return;
    const cond = form.elements.paymentCondition?.value || '';
    const active = cond === 'contado' || cond === 'credito';
    box.hidden = !active;
    const amountInput = form.elements.originalAmount;
    const rateInput = form.elements.exchangeRate;
    if (amountInput) amountInput.required = active;
    if (rateInput) rateInput.required = active;
    const dueWrap = $('#finance-due-wrap');
    const initWrap = $('#finance-initial-wrap');
    if (dueWrap) dueWrap.hidden = cond !== 'credito';
    if (initWrap) initWrap.hidden = cond !== 'credito';
    if (active) updateCurrencyConversion();
}
function userFields(user) {
    const self = user?.email === S.user.email;
    const role = user?.role ?? 'operador';
    return `
        <input type="hidden" name="mode" value="${user ? 'edit' : 'create'}">
        <input type="hidden" name="originalEmail" value="${esc(user?.email)}">
        <label>Nombre<input name="name" value="${esc(user?.name)}" required maxlength="160"></label>
        <label>Correo de acceso<input name="email" type="email" value="${esc(user?.email)}" required maxlength="160"></label>
        <label>Contraseña<input name="password" type="password" minlength="12" maxlength="256" autocomplete="new-password" ${user ? '' : 'required'}></label>
        <label>Rol<select name="role" onchange="updateRoleFields()">
            ${self ? '' : `<option value="operador" ${role === 'operador' ? 'selected' : ''}>Operador</option>`}
            <option value="admin" ${role === 'admin' ? 'selected' : ''}>Administrador</option>
        </select></label>
        <label id="operator-location" class="full">Ubicación<select name="location">${options(S.locations,user?.location)}</select></label>
        <fieldset id="operator-actions" class="full permission-options">
            <legend>Acciones permitidas</legend>
            ${accountPermissions.map(([value, label]) => `<label><input type="checkbox" name="permissions" value="${value}" ${(user ? user.permissions.includes(value) : value === 'venta') ? 'checked' : ''}>${label}</label>`).join('')}
            <p>Sin acciones seleccionadas, la cuenta puede consultar su ubicación.</p>
        </fieldset>
        <p id="admin-actions" class="full caption">El administrador tiene acceso a todas las ubicaciones y puede gestionar usuarios y productos.</p>`;
}
function updateRoleFields() {
    const isAdmin = $('#entryform').elements.role.value === 'admin';
    $('#operator-location').hidden = isAdmin;
    $('#operator-location select').disabled = isAdmin;
    $('#operator-actions').hidden = isAdmin;
    $('#operator-actions').disabled = isAdmin;
    $('#admin-actions').hidden = !isAdmin;
}
function showAvailable() {
    const form = $('#entryform');
    const label = $('#available');
    if (!label) return;
    const code = form.elements.code.value;
    const location = form.elements.origin?.value;
    const pending = S.units.filter(unit => unit.code === code && unit.location === location && !unit.serial).length;
    label.textContent = code && location
        ? 'Disponibles: ' + stock(code, location) + '. Pendientes de identificar: ' + pending + '.'
        : '';
    updateSerialFields();
}
function updateSerialFields() {
    const form = $('#entryform');
    const editor = $('#serial-editor');
    if (!editor) return;
    const code = form.elements.code.value;
    if (form.elements.kind.value !== 'compra') {
        const location = form.elements.origin.value;
        const context = JSON.stringify([code, location]);
        if (serialPicker && context === serialPickerContext) return;
        clearSerialPicker();
        form.elements.quantity.value = '0';
        if (!code) {
            editor.innerHTML = '<p class="caption">Selecciona el producto para buscar sus motos por serial.</p>';
            return;
        }
        serialPickerContext = context;
        serialPicker = NexoSerialPicker.mount(editor, {
            units: S.units.filter(unit => unit.code === code && unit.location === location && unit.serial && !unit.sold),
            productName: P,
            onChange(serials) { form.elements.quantity.value = String(serials.length); }
        });
        return;
    }
    const previous = Array.from(editor.querySelectorAll('[name=serials]'), field => field.value);
    const quantity = Number(form.elements.quantity.value);
    if (!code || !Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
        editor.innerHTML = '<p class="caption">Selecciona el producto y una cantidad de 1 a 100 motos.</p>';
        return;
    }
    editor.innerHTML = `<fieldset class="serial-fields"><legend>Serial de cada moto</legend>
        <div class="form-grid">${Array.from({length:quantity}, (_, index) => `<label>Moto ${index + 1}
            <input name="serials" required maxlength="80" value="${esc(previous[index])}" autocomplete="off" placeholder="Serial único">
        </label>`).join('')}</div></fieldset>`;
}

function visibleAccounts(kind) {
    const search = query.toLowerCase().trim();
    return (S.financialAccounts || []).filter(account => {
        if (kind && account.kind !== kind) return false;
        if (filter && account.location !== filter) return false;
        if (accountStatusFilter === 'open' && !['pendiente', 'parcial'].includes(account.status)) return false;
        if (!['all', 'open'].includes(accountStatusFilter) && account.status !== accountStatusFilter) return false;
        if (search && !(account.contact_name + ' ' + account.concept + ' ' + (account.contact_document || '') + ' ' + (account.note || '')).toLowerCase().includes(search)) return false;
        return true;
    });
}
function accountRef(account, indexFallback = 1) {
    const prefix = account.kind === 'pagar' ? 'CXP-' : 'CXC-';
    const short = String(account.id).replace(/^acc-/, '').slice(0, 6).toUpperCase();
    return prefix + (short || String(indexFallback).padStart(5, '0'));
}
function accountConditionLabel(account) {
    if (String(account.note || '').includes('[Contado]')) return 'Contado';
    if (String(account.note || '').includes('[Crédito]')) return 'Crédito';
    return account.due_date || account.status !== 'pagada' ? 'Crédito' : 'Contado';
}
function accountsPage(kind) {
    const isPayable = kind === 'pagar';
    const title = isPayable ? 'Cuentas por pagar' : 'Cuentas por cobrar';
    const subtitle = isPayable
        ? 'Saldos pendientes con proveedores y registro de pagos multimoneda.'
        : 'Tus cuentas claras. Consulta los saldos pendientes de tus clientes.';
    const introActions = S.accountsEnabled
        ? `<div class="inline-actions">
            ${btn(isPayable ? '+ Nuevo proveedor' : '+ Nuevo cliente', `openContactForm(null,'${isPayable ? 'proveedor' : 'cliente'}')`, true)}
            ${canAccount(kind) ? btn(isPayable ? '+ Nueva cuenta por pagar' : '+ Nueva cuenta por cobrar', `openAccountForm('${kind}')`) : ''}
        </div>`
        : '';
    const intro = heading(title, subtitle, introActions);
    if (!S.accountsEnabled) {
        return intro + '<div class="notice"><p>Activa este módulo ejecutando <strong>sql/08-cuentas-por-cobrar-y-pagar.sql</strong> en tu base de datos PostgreSQL.</p></div>';
    }
    const allKind = (S.financialAccounts || []).filter(a => a.kind === kind);
    const openList = allKind.filter(a => ['pendiente', 'parcial'].includes(a.status));
    const pendingUsd = openList.reduce((sum, a) => sum + (Number(a.total_usd) - Number(a.paid_usd)), 0);
    const stats = `<div class="stats stats-two" style="margin-bottom:24px">
        <div class="stat featured">
            <div class="stat-top">${isPayable ? 'Total por pagar (USD)' : 'Total por cobrar (USD)'}<span class="stat-icon">${isPayable ? '↓' : '↗'}</span></div>
            <div class="stat-number">${money(pendingUsd)}</div>
            <div class="stat-note">${isPayable ? 'Saldo pendiente con proveedores' : 'Saldo pendiente de clientes'}</div>
        </div>
        <div class="stat">
            <div class="stat-top">Cuentas abiertas<span class="stat-icon">◈</span></div>
            <div class="stat-number">${num(openList.length)}</div>
            <div class="stat-note">${isPayable ? 'Compras a crédito por saldar' : 'Ventas a crédito por cobrar'}</div>
        </div>
    </div>`;
    const filters = `<div class="toolbar">
        <input class="search" type="search" aria-label="Buscar cuenta" placeholder="⌕  ${isPayable ? 'Buscar por concepto, documento o proveedor…' : 'Buscar en cuentas por cobrar…'}" value="${esc(query)}" oninput="query=this.value;updateRows()">
        ${locationSelect()}
        <select aria-label="Estado de cuenta" onchange="accountStatusFilter=this.value;updateRows()">
            <option value="open" ${accountStatusFilter === 'open' ? 'selected' : ''}>Abiertas (pendientes y parciales)</option>
            <option value="all" ${accountStatusFilter === 'all' ? 'selected' : ''}>Todas</option>
            <option value="pendiente" ${accountStatusFilter === 'pendiente' ? 'selected' : ''}>Solo pendientes</option>
            <option value="parcial" ${accountStatusFilter === 'parcial' ? 'selected' : ''}>Solo parciales</option>
            <option value="pagada" ${accountStatusFilter === 'pagada' ? 'selected' : ''}>Completadas</option>
            <option value="anulada" ${accountStatusFilter === 'anulada' ? 'selected' : ''}>Anuladas</option>
        </select>
        <button type="button" class="button secondary" onclick="exportCSV()">↓ Exportar CSV</button>
    </div>`;
    return intro + stats + `<section class="panel">${filters}<div id="rows"></div></section>`;
}
function accountsRows(kind) {
    if (!S.accountsEnabled) return '';
    const isPayable = kind === 'pagar';
    const list = visibleAccounts(kind);
    const rows = list.map((account, idx) => {
        const balance = Math.max(0, Number(account.total_usd) - Number(account.paid_usd));
        const age = daysOld(account.issued_at);
        const ref = accountRef(account, idx + 1);
        return `<tr>
            <td><strong>${esc(ref)}</strong><small>${esc(account.concept)}</small></td>
            <td><strong>${esc(account.contact_name)}</strong><small>${esc(L(account.location))}</small></td>
            <td>${esc(account.contact_document || '—')}</td>
            <td>${date(account.issued_at)}</td>
            <td><span class="badge ${account.status === 'anulada' ? 'red' : account.status === 'pagada' ? '' : 'warn'}">${age} días</span></td>
            <td>${money(account.total_usd)}</td>
            <td>${money(account.paid_usd)}</td>
            <td><strong>${money(balance)}</strong></td>
            <td><div class="row-actions">
                <button type="button" class="button secondary small" data-id="${esc(account.id)}" onclick="openAccountDetail(this.dataset.id)">${isPayable ? 'Ver compra' : 'Ver detalle'}</button>
                ${['pendiente', 'parcial'].includes(account.status) ? `<button type="button" class="button small" data-id="${esc(account.id)}" onclick="openPaymentForm(this.dataset.id)">${isPayable ? 'Registrar pago' : 'Registrar cobro'}</button>` : ''}
            </div></td>
        </tr>`;
    }).join('');
    const emptyState = `<div class="empty-box">
        <div class="empty-icon">⌕</div>
        <strong>No hay resultados</strong>
        <p>Prueba otra búsqueda o agrega el primer registro de este módulo.</p>
    </div>`;
    if (!list.length) return `<div class="caption" style="text-align:right;margin-bottom:12px">0 registros</div>${emptyState}`;
    return `<div class="caption" style="text-align:right;margin-bottom:12px">${list.length} ${list.length === 1 ? 'cuenta' : 'cuentas'}</div>
    <div class="table-wrap"><table>
        <thead><tr><th>${isPayable ? 'Compra / Cuenta' : 'Venta / Cuenta'}</th><th>${isPayable ? 'Proveedor' : 'Cliente'}</th><th>Documento</th><th>Fecha</th><th>Antigüedad</th><th>Total USD</th><th>Abonado</th><th>Saldo</th><th>Acciones</th></tr></thead>
        <tbody>${rows}</tbody>
    </table></div>`;
}
function contactsPage(kind) {
    const isClient = kind === 'cliente';
    const intro = heading(
        isClient ? 'Clientes' : 'Proveedores',
        isClient ? 'Directorio de clientes para cuentas por cobrar.' : 'Directorio de proveedores para compras y cuentas por pagar.',
        S.accountsEnabled ? btn(isClient ? '+ Nuevo cliente' : '+ Nuevo proveedor', `openContactForm(null,'${kind}')`) : ''
    );
    if (!S.accountsEnabled) {
        return intro + '<div class="notice"><p>Activa este módulo ejecutando <strong>sql/08-cuentas-por-cobrar-y-pagar.sql</strong> en tu base de datos PostgreSQL.</p></div>';
    }
    return intro + `<section class="panel"><div class="toolbar">
        <input class="search" type="search" aria-label="Buscar contacto" placeholder="⌕  Buscar por nombre, documento o teléfono…" value="${esc(query)}" oninput="query=this.value;updateRows()">
    </div><div id="rows"></div></section>`;
}
function contactsTable(kindFilter = null) {
    const search = query.toLowerCase().trim();
    const list = (S.contacts || []).filter(c =>
        (!kindFilter || c.kind === kindFilter || c.kind === 'ambos')
        && (!search || (c.name + ' ' + c.document_id + ' ' + c.phone).toLowerCase().includes(search))
    );
    const rows = list.map(contact => `<tr>
        <td><strong>${esc(contact.name)}</strong>${contact.note ? `<small>${esc(contact.note)}</small>` : ''}</td>
        <td>${contactKindNames[contact.kind] || esc(contact.kind)}</td>
        <td>${esc(contact.document_id || '—')}</td>
        <td>${esc(contact.phone || '—')}</td>
        <td><span class="badge ${contact.active ? '' : 'red'}">${contact.active ? 'Activo' : 'Inactivo'}</span></td>
        <td><div class="row-actions">
            <button type="button" class="inline-link" data-id="${esc(contact.id)}" onclick="openContactForm(this.dataset.id)">Editar</button>
            ${admin() ? statusButton('contact', contact.id, contact.active) : ''}
        </div></td>
    </tr>`).join('');
    return `<div class="table-wrap"><table>
        <thead><tr><th>Nombre</th><th>Tipo</th><th>Documento / RIF</th><th>Teléfono</th><th>Estado</th><th>Acciones</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="6" class="empty">No hay contactos registrados todavía.</td></tr>'}</tbody>
    </table></div>`;
}
function openContactForm(contactId = null, presetKind = null) {
    if (!S.accountsEnabled) return;
    const contact = contactId ? (S.contacts || []).find(item => String(item.id) === String(contactId)) : null;
    clearMovementPickers();
    formId = crypto.randomUUID();
    const defaultKind = contact?.kind || presetKind || (page === 'payables' || page === 'suppliers' ? 'proveedor' : 'cliente');
    const modal = $('#modal');
    modal.innerHTML = `<button class="close" type="button" aria-label="Cerrar" onclick="$('#modal').close()">×</button>
        <h2>${contact ? 'Editar contacto' : defaultKind === 'proveedor' ? 'Nuevo proveedor' : 'Nuevo cliente'}</h2>
        <p>Registra los datos del contacto para asociar compras, ventas y cuentas.</p>
        <form id="entryform"><div class="form-grid">
            <input type="hidden" name="mode" value="${contact ? 'edit' : 'create'}">
            ${contact ? `<input type="hidden" name="id" value="${esc(contact.id)}">` : ''}
            <label class="full">Nombre o razón social<input name="name" value="${esc(contact?.name)}" required minlength="2" maxlength="160" placeholder="Ej. Carlos Pérez o Inversiones Andes C.A."></label>
            <label>Tipo<select name="kind">
                ${(admin() || canAccount('cobrar')) ? `<option value="cliente" ${defaultKind === 'cliente' ? 'selected' : ''}>Cliente (CxC)</option>` : ''}
                ${(admin() || canAccount('pagar')) ? `<option value="proveedor" ${defaultKind === 'proveedor' ? 'selected' : ''}>Proveedor (CxP)</option>` : ''}
                ${(admin() || (canAccount('cobrar') && canAccount('pagar'))) ? `<option value="ambos" ${defaultKind === 'ambos' ? 'selected' : ''}>Cliente y proveedor</option>` : ''}
            </select></label>
            <label>Cédula / RIF (opcional)<input name="documentId" value="${esc(contact?.document_id)}" maxlength="40" placeholder="V-12345678 / J-12345678"></label>
            <label>Teléfono (opcional)<input name="phone" value="${esc(contact?.phone)}" maxlength="40" placeholder="0414-0000000"></label>
            <label class="full">Observaciones (opcional)<textarea name="note" rows="2" maxlength="400">${esc(contact?.note)}</textarea></label>
        </div><div class="error" id="formerror" role="alert"></div>
        <div class="form-footer"><button class="button secondary" type="button" onclick="$('#modal').close()">Cancelar</button>
            <button class="button" type="submit">Guardar contacto</button></div></form>`;
    $('#entryform').onsubmit = event => submit(event, 'contact');
    modal.showModal();
}
function openAccountForm(kind = 'cobrar') {
    if (!S.accountsEnabled || !canAccount(kind)) return;
    const validContacts = (S.contacts || []).filter(c => c.active && (c.kind === 'ambos' || c.kind === (kind === 'cobrar' ? 'cliente' : 'proveedor')));
    if (!validContacts.length) {
        toast(kind === 'cobrar' ? 'Crea primero un cliente en "Nuevo contacto".' : 'Crea primero un proveedor en "Nuevo contacto".');
        openContactForm();
        return;
    }
    clearMovementPickers();
    formId = crypto.randomUUID();
    const own = S.locations.filter(location => admin() || location.id === S.user.location);
    const relatedEvents = S.events.filter(e => e.kind === (kind === 'cobrar' ? 'venta' : 'compra')).slice(0, 40);
    const modal = $('#modal');
    modal.innerHTML = `<button class="close" type="button" aria-label="Cerrar" onclick="$('#modal').close()">×</button>
        <h2>${kind === 'cobrar' ? 'Nueva cuenta por cobrar' : 'Nueva cuenta por pagar'}</h2>
        <p>Elige la moneda y la tasa (unidades por 1 USD) para calcular el saldo en USD.</p>
        <form id="entryform"><div class="form-grid">
            <input type="hidden" name="kind" value="${kind}">
            <label class="full">${kind === 'cobrar' ? 'Cliente' : 'Proveedor'}<select name="contactId" required>
                <option value="">Selecciona un contacto</option>
                ${validContacts.map(c => `<option value="${esc(c.id)}">${esc(c.name)}${c.document_id ? ' · ' + esc(c.document_id) : ''}</option>`).join('')}
            </select></label>
            <label>Sucursal<select name="location" required>${options(own)}</select></label>
            <label>Fecha de vencimiento (opcional)<input name="dueDate" type="date"></label>
            <label class="full">Concepto<input name="concept" required minlength="2" maxlength="200" placeholder="${kind === 'cobrar' ? 'Ej. Crédito moto MOT001' : 'Ej. Factura proveedor / flete'}"></label>
            <label>Moneda de la cuenta<select name="currency" onchange="updateCurrencyConversion()">
                ${accountCurrencies.map(c => `<option value="${c}">${c}</option>`).join('')}
            </select></label>
            <label>Unidades por 1 USD<input name="exchangeRate" type="number" step="0.0001" min="0.0001" value="1" required oninput="updateCurrencyConversion()"></label>
            <label class="full">Monto en moneda seleccionada<input name="originalAmount" type="number" step="0.01" min="0.01" required placeholder="Ej. 40.00" oninput="updateCurrencyConversion()"></label>
            <div class="full conversion-box" id="currency-preview">Equivalente en USD: <strong>0,00 USD</strong></div>
            <label class="full">Vincular a movimiento de inventario (opcional)<select name="eventId">
                <option value="">Cuenta independiente (sin movimiento vinculado)</option>
                ${relatedEvents.map(e => `<option value="${esc(e.id)}">${esc(date(e.date))} · ${esc(e.product_name || P(e.code))} (${e.quantity} u.)</option>`).join('')}
            </select></label>
            <label class="full">Observaciones (opcional)<textarea name="note" rows="2" maxlength="400"></textarea></label>
        </div><div class="error" id="formerror" role="alert"></div>
        <div class="form-footer"><button class="button secondary" type="button" onclick="$('#modal').close()">Cancelar</button>
            <button class="button" type="submit">Guardar cuenta</button></div></form>`;
    $('#entryform').onsubmit = event => submit(event, 'account');
    updateCurrencyConversion();
    modal.showModal();
}
function openPaymentForm(accountId) {
    const account = (S.financialAccounts || []).find(item => item.id === accountId);
    if (!account) return;
    const balance = Math.max(0, Math.round((Number(account.total_usd) - Number(account.paid_usd)) * 100) / 100);
    clearMovementPickers();
    formId = crypto.randomUUID();
    const modal = $('#modal');
    modal.innerHTML = `<button class="close" type="button" aria-label="Cerrar" onclick="$('#modal').close()">×</button>
        <h2>Registrar abono / pago</h2>
        <p>${esc(account.contact_name)} · ${esc(account.concept)} · Saldo pendiente: <strong>${money(balance)}</strong></p>
        <form id="entryform"><div class="form-grid">
            <input type="hidden" name="accountId" value="${esc(account.id)}">
            <label>Moneda del pago<select name="currency" onchange="updateCurrencyConversion(${balance})">
                ${accountCurrencies.map(c => `<option value="${c}">${c}</option>`).join('')}
            </select></label>
            <label>Unidades por 1 USD<input name="exchangeRate" type="number" step="0.0001" min="0.0001" value="1" required oninput="updateCurrencyConversion(${balance})"></label>
            <label>Monto recibido / pagado<input name="originalAmount" type="number" step="0.01" min="0.01" required placeholder="Ej. 72000" oninput="updateCurrencyConversion(${balance})"></label>
            <label>Método de pago<select name="method" required>
                ${Object.entries(paymentMethodNames).map(([k, label]) => `<option value="${k}">${label}</option>`).join('')}
            </select></label>
            <div class="full conversion-box" id="currency-preview"></div>
            <label>Referencia (opcional)<input name="reference" maxlength="80" placeholder="Ej. Recibo #123 / Ref. banco"></label>
            <label>Observaciones (opcional)<input name="note" maxlength="400" placeholder="Detalle del abono"></label>
        </div><div class="error" id="formerror" role="alert"></div>
        <div class="form-footer"><button class="button secondary" type="button" onclick="$('#modal').close()">Cancelar</button>
            <button class="button" type="submit">Guardar abono</button></div></form>`;
    $('#entryform').onsubmit = event => submit(event, 'account-payment');
    updateCurrencyConversion(balance);
    modal.showModal();
}
function updateCurrencyConversion(maxUsd = null) {
    const form = $('#entryform');
    const preview = $('#currency-preview');
    if (!form || !preview) return;
    const currency = form.elements.currency.value;
    const rateInput = form.elements.exchangeRate;
    if (currency === 'USD') {
        rateInput.value = '1';
        rateInput.readOnly = true;
    } else {
        rateInput.readOnly = false;
    }
    const rate = Number(rateInput.value);
    const amount = Number(form.elements.originalAmount.value);
    const usd = (rate > 0 && amount > 0) ? Math.round((amount / rate) * 100) / 100 : 0;
    const fullBtn = maxUsd !== null && rate > 0
        ? `<button type="button" class="button secondary small" onclick="fillFullBalance(${maxUsd})">Pagar saldo completo (${money(Math.round(maxUsd * rate * 100) / 100, currency)})</button>`
        : '';
    const detail = (rate > 0 && amount > 0 && currency !== 'USD')
        ? ` (${money(amount, currency)} ÷ ${num(rate)})`
        : '';
    const warn = (maxUsd !== null && usd > maxUsd)
        ? ` <span class="badge red">Supera el saldo (${money(maxUsd)})</span>`
        : '';
    preview.innerHTML = `<span>Equivalente en USD: <strong>${money(usd)}</strong>${detail}${warn}</span>${fullBtn}`;
}
function fillFullBalance(maxUsd) {
    const form = $('#entryform');
    if (!form) return;
    const rate = Number(form.elements.exchangeRate.value);
    if (!(rate > 0)) return;
    form.elements.originalAmount.value = (Math.round(maxUsd * rate * 100) / 100).toFixed(2);
    updateCurrencyConversion(maxUsd);
}
function openAccountDetail(accountId) {
    const account = (S.financialAccounts || []).find(item => item.id === accountId);
    if (!account) return;
    const isPayable = account.kind === 'pagar';
    const payments = (S.accountPayments || []).filter(p => p.account_id === accountId);
    const linkedEvent = account.event_id ? (S.events || []).find(e => e.id === account.event_id) : null;
    const balance = Math.max(0, Number(account.total_usd) - Number(account.paid_usd));
    const condition = accountConditionLabel(account);
    const unitCost = linkedEvent && linkedEvent.quantity ? Number(account.total_usd) / linkedEvent.quantity : Number(account.total_usd);
    const itemTable = linkedEvent
        ? `<div class="table-wrap" style="margin:18px 0"><table>
            <thead><tr><th>Moto / Producto</th><th>Cantidad</th><th>Seriales</th><th>Costo unit. USD</th><th>Subtotal USD</th></tr></thead>
            <tbody><tr>
                <td><strong>${esc(linkedEvent.product_name || P(linkedEvent.code))}</strong><small>${esc(linkedEvent.code)}</small></td>
                <td>${num(linkedEvent.quantity)}</td>
                <td class="serial-cell">${esc((linkedEvent.current_serials || linkedEvent.serials)?.join(', ') || '—')}</td>
                <td>${money(unitCost)}</td>
                <td><strong>${money(account.total_usd)}</strong></td>
            </tr></tbody>
        </table></div>`
        : `<div class="table-wrap" style="margin:18px 0"><table>
            <thead><tr><th>Concepto</th><th>Moneda original</th><th>Tasa</th><th>Subtotal USD</th></tr></thead>
            <tbody><tr>
                <td><strong>${esc(account.concept)}</strong></td>
                <td>${money(account.original_amount, account.currency)}</td>
                <td>${Number(account.exchange_rate).toFixed(4)}</td>
                <td><strong>${money(account.total_usd)}</strong></td>
            </tr></tbody>
        </table></div>`;
    const paymentsList = payments.length
        ? payments.map(p => `<div class="payment-item">
            <span>${date(p.paid_at)} · <strong>${esc(paymentMethodNames[p.method] || p.method)}</strong> · ${money(p.original_amount, p.currency)} · Tasa ${Number(p.exchange_rate).toFixed(4)} · <strong>Equivalente ${money(p.amount_usd)}</strong>${p.reference ? ' · Ref: ' + esc(p.reference) : ''}</span>
        </div>`).join('')
        : '<p class="caption">No hay pagos registrados todavía.</p>';
    const modal = $('#modal');
    modal.innerHTML = `<button class="close" type="button" aria-label="Cerrar" onclick="$('#modal').close()">×</button>
        <h2>${isPayable ? 'Detalle de compra / cuenta por pagar' : 'Detalle de venta / cuenta por cobrar'}</h2>
        <div class="detail-meta">
            <div><small>${isPayable ? 'Compra / Cuenta' : 'Venta / Cuenta'}</small><strong>${esc(accountRef(account))}</strong></div>
            <div><small>${isPayable ? 'Proveedor' : 'Cliente'}</small><strong>${esc(account.contact_name)}</strong></div>
            <div><small>Documento</small><strong>${esc(account.contact_document || '—')}</strong></div>
            <div><small>Fecha</small><strong>${date(account.issued_at)}</strong></div>
            <div><small>Registrada por</small><strong>${esc(account.actor || '—')}</strong></div>
            <div><small>Condición</small><strong>${condition}</strong></div>
            <div><small>Estado</small><strong>${accountStatusNames[account.status] || esc(account.status)}</strong></div>
            <div><small>Moneda</small><strong>${esc(account.currency)}</strong></div>
            <div><small>Tasa</small><strong>${Number(account.exchange_rate).toFixed(4)}</strong></div>
        </div>
        ${itemTable}
        <div class="detail-totals">
            <div><span>${isPayable ? 'Total compra / cuenta' : 'Total venta / cuenta'}</span><strong>${money(account.total_usd)}</strong></div>
            <div><span>Pagos registrados</span><strong>${money(account.paid_usd)}</strong></div>
            <div class="detail-balance"><span>Saldo pendiente</span><strong>${money(balance)}</strong></div>
        </div>
        <h2 style="margin:20px 0 10px">${isPayable ? 'Pagos realizados' : 'Cobros realizados'}</h2>
        <div class="payment-list">${paymentsList}</div>
        <div class="form-footer">
            ${admin() && account.status === 'pendiente' && Number(account.paid_usd) === 0 ? `<button type="button" class="button danger" onclick="$('#modal').close();cancelAccount('${esc(account.id)}')">Anular cuenta</button>` : ''}
            ${['pendiente', 'parcial'].includes(account.status) ? `<button type="button" class="button" onclick="$('#modal').close();openPaymentForm('${esc(account.id)}')">${isPayable ? 'Registrar pago' : 'Registrar cobro'}</button>` : ''}
            <button class="button secondary" type="button" onclick="$('#modal').close()">Cerrar</button>
        </div>`;
    modal.showModal();
}
async function cancelAccount(accountId) {
    if (!admin() || !confirm('¿Deseas anular esta cuenta pendiente? Esta acción no se puede deshacer.')) return;
    try {
        await api('account-cancel', { accountId });
        await load();
        toast('Cuenta anulada.');
    } catch (error) {
        toast(error.message);
    }
}

async function submit(event, kind) {
    event.preventDefault();
    const form = event.target;
    const button = form.querySelector('[type=submit]');
    const error = $('#formerror');
    button.disabled = true;
    error.style.display = 'none';
    try {
        const data = new FormData(form);
        const body = Object.fromEntries(data);
        if (kind === 'user') body.permissions = data.getAll('permissions');
        if (['compra', 'venta', 'traslado', 'serials'].includes(kind)) body.serials = data.getAll('serials');
        if (kind === 'venta' || kind === 'traslado') {
            if (!serialPicker?.serials.length) throw new Error('Busca y selecciona al menos una moto por su serial.');
            body.quantity = body.serials.length;
        }
        if (kind !== 'contact') body.id = formId;
        await api(['product', 'user', 'serials', 'serial-correction', 'contact', 'account', 'account-payment'].includes(kind) ? kind : 'event', body);
        $('#modal').close();
        await load();
        toast('Registro guardado correctamente.');
    } catch (failure) {
        error.textContent = failure.message;
        error.style.display = 'block';
    } finally {
        button.disabled = false;
    }
}

async function importData(b) { b.disabled = true; try { await api('import', {}); await load(); toast('Excel importado. Existencias: 11 unidades.') } catch (e) { toast(e.message); b.disabled = false } }
async function changeStatus(kind, button) {
    button.disabled = true;
    const key = kind === 'product' ? 'code' : kind === 'contact' ? 'id' : 'email';
    try {
        await api(kind + '-status', { [key]: button.dataset.key, active: button.dataset.active === '1' });
        await load();
        toast('Estado actualizado.');
    } catch (error) {
        toast(error.message);
        button.disabled = false;
    }
}
function exportCSV() { let rows; if (page === 'receivables' || page === 'payables') { const kind = page === 'payables' ? 'pagar' : 'cobrar'; rows = [['Cuenta', 'Tipo', 'Contacto', 'Documento', 'Sucursal', 'Concepto', 'Condición', 'Moneda', 'Tasa (u/USD)', 'Monto original', 'Total USD', 'Abonado USD', 'Saldo USD', 'Vencimiento', 'Estado', 'Fecha'], ...visibleAccounts(kind).map((a, idx) => [accountRef(a, idx + 1), kind === 'cobrar' ? 'Por cobrar' : 'Por pagar', a.contact_name, a.contact_document, L(a.location), a.concept, accountConditionLabel(a), a.currency, a.exchange_rate, a.original_amount, a.total_usd, a.paid_usd, Math.max(0, Number(a.total_usd) - Number(a.paid_usd)).toFixed(2), a.due_date ? String(a.due_date).slice(0, 10) : '', accountStatusNames[a.status] || a.status, a.issued_at])] } else if (['inventory', 'products'].includes(page)) { const locs = S.locations.filter(l => (admin() || l.id === S.user.location) && (!filter || l.id === filter)); rows = [['Código', 'Producto', ...locs.map(l => l.name), 'Total'], ...relevantProducts().map(p => [p.code, p.name, ...locs.map(l => stock(p.code, l.id)), locs.reduce((a, l) => a + stock(p.code, l.id), 0)])] } else { rows = [['Fecha', 'Tipo', 'Código', 'Producto', 'Cantidad', 'Seriales', 'Origen', 'Destino', 'Proveedor', 'Observaciones', 'Usuario'], ...visibleEvents({ sales: 'venta', purchases: 'compra', transfers: 'traslado' }[page]).map(e => [e.date, typeNames[e.kind], e.code, (e.product_name || P(e.code)), e.quantity, (e.current_serials || e.serials)?.join(', ') || '', L(e.origin), L(e.destination), e.supplier, e.note, e.actor])] } const csv = '\uFEFF' + rows.map(row => row.map(v => '"' + String(v ?? '').replace(/^[=+@-]/, "'$&").replace(/"/g, '""') + '"').join(';')).join('\r\n'); const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); const a = document.createElement('a'); a.href = url; a.download = 'nexo-' + page + '-' + new Date().toISOString().slice(0, 10) + '.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000) }
$('#modal').addEventListener('close', clearMovementPickers);
load();
