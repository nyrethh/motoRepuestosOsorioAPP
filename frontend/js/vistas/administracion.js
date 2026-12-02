/* Vistas de Administración y Contactos: Clientes, Proveedores, Usuarios, Roles (matriz checks), Ubicaciones, Reportes, Auditoría y Configuración */
globalThis.VistasAdmin = (function () {
  // ====================== CLIENTES ======================
  async function renderClientes(main) {
    const res = await ErpApi.get('/clientes');
    const clientes = res.data || [];
    const puedeCrear = tienePermiso('clientes.crear');
    const puedeEditar = tienePermiso('clientes.editar');

    main.innerHTML = `
      <section class="panel">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
          <h3>Clientes (${num(clientes.length)})</h3>
          ${puedeCrear ? `<button type="button" class="button" id="btn-nuevo-cli">+ Nuevo cliente</button>` : ''}
        </div>
        <table data-mobile-ready>
          <thead><tr><th>Nombre</th><th>Documento</th><th>Teléfono</th><th>Correo</th><th>Estado</th><th>Acciones</th></tr></thead>
          <tbody>
            ${clientes.map(c => `
              <tr>
                <td data-label="Nombre"><strong>${esc(c.nombre + ' ' + c.apellidos)}</strong></td>
                <td data-label="Documento">${esc(c.tipo_documento)}: ${esc(c.numero_documento)}</td>
                <td data-label="Teléfono">${esc(c.telefono || '—')}</td>
                <td data-label="Correo">${esc(c.correo || '—')}</td>
                <td data-label="Estado"><span class="${c.estado_cli === 'A' ? 'badge-ok' : 'badge-err'}">${c.estado_cli === 'A' ? 'Activo' : 'Inactivo'}</span></td>
                <td data-label="Acciones" style="display:flex;gap:6px">
                  <button type="button" class="secondary" data-hist-cli="${c.id_cliente}">Historial</button>
                  ${puedeEditar ? `<button type="button" class="secondary" data-edit-cli="${c.id_cliente}">Editar</button>` : ''}
                </td>
              </tr>`).join('') || '<tr><td colspan="6" class="empty">Sin clientes registrados.</td></tr>'}
          </tbody>
        </table>
      </section>
    `;

    const abrirFormCli = (cli = null) => {
      openModal(`
        <h2>${cli ? 'Editar cliente' : 'Nuevo cliente'}</h2>
        <form id="form-cli" style="display:grid;gap:12px">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <label>Nombre<input name="nombre" value="${esc(cli?.nombre || '')}" required></label>
            <label>Apellidos<input name="apellidos" value="${esc(cli?.apellidos || '')}" required></label>
          </div>
          <div style="display:grid;grid-template-columns:1fr 2fr;gap:10px">
            <label>Tipo doc.
              <select name="tipo_documento">
                ${['DNI', 'RUC', 'Cedula', 'Pasaporte'].map(t => `<option value="${t}" ${cli?.tipo_documento === t ? 'selected' : ''}>${t}</option>`).join('')}
              </select>
            </label>
            <label>Número documento<input name="numero_documento" value="${esc(cli?.numero_documento || '')}" required></label>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <label>Teléfono<input name="telefono" value="${esc(cli?.telefono || '')}"></label>
            <label>Correo<input type="email" name="correo" value="${esc(cli?.correo || '')}"></label>
          </div>
          <label>Dirección<input name="direccion" value="${esc(cli?.direccion || '')}"></label>
          ${cli ? `<label>Estado<select name="estado_cli"><option value="A" ${cli.estado_cli === 'A' ? 'selected' : ''}>Activo</option><option value="I" ${cli.estado_cli === 'I' ? 'selected' : ''}>Inactivo</option></select></label>` : ''}
          <div class="error" id="cli-err" style="display:none"></div>
          <button type="submit" class="button">Guardar cliente</button>
        </form>
      `);
      $('#form-cli').onsubmit = async (e) => {
        e.preventDefault();
        const body = Object.fromEntries(new FormData(e.target));
        try {
          if (cli) await ErpApi.put(`/clientes/${cli.id_cliente}`, body);
          else await ErpApi.post('/clientes', body);
          closeModal();
          toast('Cliente guardado.');
          await renderCurrentPage();
        } catch (err) {
          $('#cli-err').textContent = err.message;
          $('#cli-err').style.display = 'block';
        }
      };
    };

    if (puedeCrear) $('#btn-nuevo-cli').onclick = () => abrirFormCli(null);
    main.querySelectorAll('[data-edit-cli]').forEach(b => {
      b.onclick = () => abrirFormCli(clientes.find(c => c.id_cliente === Number(b.dataset.editCli)));
    });
    main.querySelectorAll('[data-hist-cli]').forEach(b => {
      b.onclick = async () => {
        const r = await ErpApi.get(`/clientes/${b.dataset.histCli}/historial`);
        const { cliente, ventas } = r.data;
        openModal(`
          <h2>Historial · ${esc(cliente.nombre + ' ' + cliente.apellidos)}</h2>
          <table>
            <thead><tr><th>Venta</th><th>Fecha</th><th>Total</th><th>Abonado</th><th>Seriales adquiridos</th></tr></thead>
            <tbody>
              ${(ventas || []).map(v => `<tr><td>${esc(v.numero_venta)}</td><td>${date(v.fecha)}</td><td>${money(v.total_base)}</td><td>${money(v.abonado_base)}</td><td class="codigo">${esc((v.seriales_motos || []).join(', ') || '—')}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Sin compras registradas.</td></tr>'}
            </tbody>
          </table>
        `);
      };
    });
  }

  // ====================== PROVEEDORES ======================
  async function renderProveedores(main) {
    const res = await ErpApi.get('/proveedores');
    const proveedores = res.data || [];
    const puedeCrear = tienePermiso('proveedores.crear');
    const puedeEditar = tienePermiso('proveedores.editar');

    main.innerHTML = `
      <section class="panel">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
          <h3>Proveedores (${num(proveedores.length)})</h3>
          ${puedeCrear ? `<button type="button" class="button" id="btn-nuevo-prov">+ Nuevo proveedor</button>` : ''}
        </div>
        <table data-mobile-ready>
          <thead><tr><th>Empresa / Nombre</th><th>Contacto</th><th>Documento</th><th>Teléfono</th><th>Estado</th><th>Acciones</th></tr></thead>
          <tbody>
            ${proveedores.map(p => `
              <tr>
                <td data-label="Empresa"><strong>${esc(p.nombre_o_empresa)}</strong></td>
                <td data-label="Contacto">${esc(p.contacto || '—')}</td>
                <td data-label="Documento">${esc(p.tipo_documento)}: ${esc(p.numero_documento)}</td>
                <td data-label="Teléfono">${esc(p.telefono || '—')}</td>
                <td data-label="Estado"><span class="${p.estado_prov === 'A' ? 'badge-ok' : 'badge-err'}">${p.estado_prov === 'A' ? 'Activo' : 'Inactivo'}</span></td>
                <td data-label="Acciones">${puedeEditar ? `<button type="button" class="secondary" data-edit-prov="${p.id_proveedor}">Editar</button>` : '—'}</td>
              </tr>`).join('') || '<tr><td colspan="6" class="empty">Sin proveedores registrados.</td></tr>'}
          </tbody>
        </table>
      </section>
    `;

    const abrirFormProv = (prov = null) => {
      openModal(`
        <h2>${prov ? 'Editar proveedor' : 'Nuevo proveedor'}</h2>
        <form id="form-prov" style="display:grid;gap:12px">
          <label>Nombre o empresa<input name="nombre_o_empresa" value="${esc(prov?.nombre_o_empresa || '')}" required></label>
          <label>Contacto<input name="contacto" value="${esc(prov?.contacto || '')}"></label>
          <div style="display:grid;grid-template-columns:1fr 2fr;gap:10px">
            <label>Tipo doc.
              <select name="tipo_documento">
                ${['RUC', 'DNI', 'Cedula', 'Pasaporte'].map(t => `<option value="${t}" ${prov?.tipo_documento === t ? 'selected' : ''}>${t}</option>`).join('')}
              </select>
            </label>
            <label>Número documento<input name="numero_documento" value="${esc(prov?.numero_documento || '')}" required></label>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <label>Teléfono<input name="telefono" value="${esc(prov?.telefono || '')}"></label>
            <label>Correo<input type="email" name="correo" value="${esc(prov?.correo || '')}"></label>
          </div>
          <label>Dirección<input name="direccion" value="${esc(prov?.direccion || '')}"></label>
          ${prov ? `<label>Estado<select name="estado_prov"><option value="A" ${prov.estado_prov === 'A' ? 'selected' : ''}>Activo</option><option value="I" ${prov.estado_prov === 'I' ? 'selected' : ''}>Inactivo</option></select></label>` : ''}
          <div class="error" id="prov-err" style="display:none"></div>
          <button type="submit" class="button">Guardar proveedor</button>
        </form>
      `);
      $('#form-prov').onsubmit = async (e) => {
        e.preventDefault();
        const body = Object.fromEntries(new FormData(e.target));
        try {
          if (prov) await ErpApi.put(`/proveedores/${prov.id_proveedor}`, body);
          else await ErpApi.post('/proveedores', body);
          closeModal();
          toast('Proveedor guardado.');
          await renderCurrentPage();
        } catch (err) {
          $('#prov-err').textContent = err.message;
          $('#prov-err').style.display = 'block';
        }
      };
    };

    if (puedeCrear) $('#btn-nuevo-prov').onclick = () => abrirFormProv(null);
    main.querySelectorAll('[data-edit-prov]').forEach(b => {
      b.onclick = () => abrirFormProv(proveedores.find(p => p.id_proveedor === Number(b.dataset.editProv)));
    });
  }

  // ====================== ROLES (MATRIZ DE CHECKS) ======================
  async function renderRoles(main) {
    const [rolesRes, permRes] = await Promise.all([
      ErpApi.get('/roles'),
      ErpApi.get('/permisos')
    ]);
    const roles = rolesRes.data || [];
    const porModulo = permRes.data?.por_modulo || {};
    const puedeCrear = tienePermiso('roles.crear');
    const puedeEditar = tienePermiso('roles.editar');

    main.innerHTML = `
      <section class="panel">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
          <h3>Roles y permisos granulares (${num(roles.length)})</h3>
          ${puedeCrear ? `<button type="button" class="button" id="btn-nuevo-rol">+ Nuevo rol</button>` : ''}
        </div>
        <table data-mobile-ready>
          <thead><tr><th>Rol</th><th>Descripción</th><th>Permisos</th><th>Usuarios</th><th>Estado</th><th>Acciones</th></tr></thead>
          <tbody>
            ${roles.map(r => `
              <tr>
                <td data-label="Rol"><strong>${esc(r.nombre)}</strong></td>
                <td data-label="Descripción">${esc(r.descripcion)}</td>
                <td data-label="Permisos"><span class="badge-ok">${num(r.cantidad_permisos)}</span></td>
                <td data-label="Usuarios">${num(r.usuarios_activos)} activo(s)</td>
                <td data-label="Estado"><span class="${r.estado_rol === 'A' ? 'badge-ok' : 'badge-err'}">${r.estado_rol === 'A' ? 'Activo' : 'Inactivo'}</span></td>
                <td data-label="Acciones">${puedeEditar ? `<button type="button" class="secondary" data-edit-rol="${r.id_rol}">Editar permisos</button>` : '—'}</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </section>
    `;

    const abrirFormRol = (rol = null) => {
      const marcados = new Set(rol?.permisos_nombres || []);
      const modulosHtml = Object.entries(porModulo).map(([mod, lista]) => `
        <div class="perm-module" data-mod="${esc(mod)}">
          <div class="perm-module-head">
            <span>${esc(mod)}</span>
            <label style="font-size:11px;font-weight:500;cursor:pointer;display:flex;align-items:center;gap:4px">
              <input type="checkbox" class="mod-all" data-mod="${esc(mod)}" style="width:auto;margin:0"> Todos
            </label>
          </div>
          ${lista.map(p => `
            <label class="perm-check" title="${esc(p.descripcion || '')}">
              <input type="checkbox" name="permisos" value="${esc(p.nombre)}" data-mod-item="${esc(mod)}" ${marcados.has(p.nombre) ? 'checked' : ''}>
              <span>${esc(p.nombre)}</span>
            </label>`).join('')}
        </div>`).join('');

      openModal(`
        <h2>${rol ? 'Editar rol: ' + esc(rol.nombre) : 'Crear nuevo rol'}</h2>
        <form id="form-rol" style="display:grid;gap:12px">
          <div style="display:grid;grid-template-columns:1fr 2fr;gap:10px">
            <label>Nombre del rol<input name="nombre" value="${esc(rol?.nombre || '')}" required maxlength="50"></label>
            <label>Descripción<input name="descripcion" value="${esc(rol?.descripcion || '')}" required maxlength="150"></label>
          </div>
          ${rol ? `<label>Estado<select name="estado_rol"><option value="A" ${rol.estado_rol === 'A' ? 'selected' : ''}>Activo</option><option value="I" ${rol.estado_rol === 'I' ? 'selected' : ''}>Inactivo</option></select></label>` : ''}
          <div>
            <strong>Matriz de permisos por módulo</strong>
            <div class="perm-matrix">${modulosHtml}</div>
          </div>
          <div class="error" id="rol-err" style="display:none"></div>
          <button type="submit" class="button">Guardar rol y sincronizar permisos</button>
        </form>
      `);

      // Sincronizar "Marcar todos" por módulo
      document.querySelectorAll('.mod-all').forEach(chkAll => {
        const mod = chkAll.dataset.mod;
        const items = Array.from(document.querySelectorAll(`[data-mod-item="${mod}"]`));
        chkAll.checked = items.length > 0 && items.every(i => i.checked);
        chkAll.onchange = () => items.forEach(i => { i.checked = chkAll.checked; });
        items.forEach(i => {
          i.onchange = () => { chkAll.checked = items.every(x => x.checked); };
        });
      });

      $('#form-rol').onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const permisos = Array.from(document.querySelectorAll('#form-rol input[name="permisos"]:checked')).map(i => i.value);
        const body = {
          nombre: String(fd.get('nombre')).trim(),
          descripcion: String(fd.get('descripcion')).trim(),
          estado_rol: fd.get('estado_rol') || 'A',
          permisos
        };
        try {
          if (rol) await ErpApi.put(`/roles/${rol.id_rol}`, body);
          else await ErpApi.post('/roles', body);
          closeModal();
          toast('Rol y permisos guardados correctamente.');
          await renderCurrentPage();
        } catch (err) {
          $('#rol-err').textContent = err.message;
          $('#rol-err').style.display = 'block';
        }
      };
    };

    if (puedeCrear) $('#btn-nuevo-rol').onclick = () => abrirFormRol(null);
    main.querySelectorAll('[data-edit-rol]').forEach(b => {
      b.onclick = () => abrirFormRol(roles.find(r => r.id_rol === Number(b.dataset.editRol)));
    });
  }

  // ====================== USUARIOS ======================
  async function renderUsuarios(main) {
    const [usuRes, rolesRes, ubicRes] = await Promise.all([
      ErpApi.get('/usuarios'),
      ErpApi.get('/roles'),
      ErpApi.get('/ubicaciones')
    ]);
    const usuarios = usuRes.data || [];
    const roles = rolesRes.data || [];
    const ubicaciones = ubicRes.data || [];
    const puedeCrear = tienePermiso('usuarios.crear');
    const puedeEditar = tienePermiso('usuarios.editar');

    main.innerHTML = `
      <section class="panel">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
          <h3>Usuarios (${num(usuarios.length)})</h3>
          ${puedeCrear ? `<button type="button" class="button" id="btn-nuevo-usu">+ Nuevo usuario</button>` : ''}
        </div>
        <table data-mobile-ready>
          <thead><tr><th>Nombre</th><th>Usuario / Correo</th><th>Rol</th><th>Ubicación</th><th>Último acceso</th><th>Estado</th><th>Acciones</th></tr></thead>
          <tbody>
            ${usuarios.map(u => `
              <tr>
                <td data-label="Nombre"><strong>${esc(u.nombre + ' ' + u.apellidos)}</strong></td>
                <td data-label="Usuario">${esc(u.usuario)}<br><small>${esc(u.correo)}</small></td>
                <td data-label="Rol">${esc(u.rol_nombre)}</td>
                <td data-label="Ubicación">${esc(u.ubicacion_nombre || 'Todas (Admin)')}</td>
                <td data-label="Último acceso">${u.ultimo_acceso ? date(u.ultimo_acceso) : 'Nunca'}</td>
                <td data-label="Estado"><span class="${u.estado_usu === 'A' ? 'badge-ok' : 'badge-err'}">${u.estado_usu === 'A' ? 'Activo' : 'Inactivo'}</span></td>
                <td data-label="Acciones">${puedeEditar ? `<button type="button" class="secondary" data-edit-usu="${u.id_usuario}">Editar</button>` : '—'}</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </section>
    `;

    const abrirFormUsu = (u = null) => {
      openModal(`
        <h2>${u ? 'Editar usuario: ' + esc(u.usuario) : 'Nuevo usuario'}</h2>
        <form id="form-usu" style="display:grid;gap:12px">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <label>Nombre<input name="nombre" value="${esc(u?.nombre || '')}" required></label>
            <label>Apellidos<input name="apellidos" value="${esc(u?.apellidos || '')}" required></label>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <label>Usuario<input name="usuario" value="${esc(u?.usuario || '')}" required></label>
            <label>Correo<input type="email" name="correo" value="${esc(u?.correo || '')}" required></label>
          </div>
          <label>Contraseña ${u ? '(dejar vacía para conservar actual)' : ''}
            <input type="password" name="contrasena" ${u ? '' : 'required'} minlength="6" autocomplete="new-password">
          </label>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <label>Rol
              <select name="fk_rol" id="u-rol-sel" required>
                ${roles.filter(r => r.estado_rol === 'A').map(r => `<option value="${r.id_rol}" ${u?.fk_rol === r.id_rol ? 'selected' : ''}>${esc(r.nombre)}</option>`).join('')}
              </select>
            </label>
            <label>Ubicación (vacío solo para admin)
              <select name="fk_ubicacion">
                <option value="">-- Todas (Administrador) --</option>
                ${ubicaciones.map(ub => `<option value="${esc(ub.id_ubicacion)}" ${u?.fk_ubicacion === ub.id_ubicacion ? 'selected' : ''}>${esc(ub.nombre)}</option>`).join('')}
              </select>
            </label>
          </div>
          ${u ? `<label>Estado<select name="estado_usu"><option value="A" ${u.estado_usu === 'A' ? 'selected' : ''}>Activo</option><option value="I" ${u.estado_usu === 'I' ? 'selected' : ''}>Inactivo</option></select></label>` : ''}
          <div style="padding:10px;border:1px solid var(--line);border-radius:8px;background:#fafbf8">
            <strong style="font-size:12px">Permisos del rol elegido (solo lectura):</strong>
            <div id="u-rol-preview" style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px"></div>
          </div>
          <div class="error" id="usu-err" style="display:none"></div>
          <button type="submit" class="button">Guardar usuario</button>
        </form>
      `);

      const pintarPreviewRol = () => {
        const idRol = Number($('#u-rol-sel').value);
        const r = roles.find(x => x.id_rol === idRol);
        const lista = r?.permisos_nombres || [];
        $('#u-rol-preview').innerHTML = lista.map(p => `<span class="badge-ok">✓ ${esc(p)}</span>`).join('') || '<span class="caption">Este rol no tiene permisos marcados.</span>';
      };
      $('#u-rol-sel').onchange = pintarPreviewRol;
      pintarPreviewRol();

      $('#form-usu').onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const body = {
          nombre: String(fd.get('nombre')).trim(),
          apellidos: String(fd.get('apellidos')).trim(),
          usuario: String(fd.get('usuario')).trim(),
          correo: String(fd.get('correo')).trim(),
          fk_rol: Number(fd.get('fk_rol')),
          fk_ubicacion: fd.get('fk_ubicacion') || null,
          estado_usu: fd.get('estado_usu') || 'A'
        };
        const pass = String(fd.get('contrasena') || '');
        if (pass) body.contrasena = pass;
        try {
          if (u) await ErpApi.put(`/usuarios/${u.id_usuario}`, body);
          else await ErpApi.post('/usuarios', body);
          closeModal();
          toast('Usuario guardado correctamente.');
          await renderCurrentPage();
        } catch (err) {
          $('#usu-err').textContent = err.message;
          $('#usu-err').style.display = 'block';
        }
      };
    };

    if (puedeCrear) $('#btn-nuevo-usu').onclick = () => abrirFormUsu(null);
    main.querySelectorAll('[data-edit-usu]').forEach(b => {
      b.onclick = () => abrirFormUsu(usuarios.find(u => u.id_usuario === Number(b.dataset.editUsu)));
    });
  }

  // ====================== UBICACIONES ======================
  async function renderUbicaciones(main) {
    const res = await ErpApi.get('/ubicaciones');
    const ubicaciones = res.data || [];
    const puedeCrear = tienePermiso('usuarios.crear');

    main.innerHTML = `
      <section class="panel">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
          <h3>Ubicaciones y sucursales (${num(ubicaciones.length)})</h3>
          ${puedeCrear ? `<button type="button" class="button" id="btn-nueva-ubi">+ Nueva ubicación</button>` : ''}
        </div>
        <table data-mobile-ready>
          <thead><tr><th>ID Ubicación</th><th>Nombre</th><th>Motos disponibles</th><th>Stock total</th></tr></thead>
          <tbody>
            ${ubicaciones.map(u => `
              <tr>
                <td data-label="ID"><strong>${esc(u.id_ubicacion)}</strong></td>
                <td data-label="Nombre">${esc(u.nombre)}</td>
                <td data-label="Motos">${num(u.motos_disponibles)}</td>
                <td data-label="Stock">${num(u.stock_total)}</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </section>
    `;

    if (puedeCrear) {
      $('#btn-nueva-ubi').onclick = () => {
        openModal(`
          <h2>Nueva ubicación</h2>
          <form id="form-ubi" style="display:grid;gap:12px">
            <label>Identificador único<input name="id_ubicacion" required placeholder="Sucursal 3"></label>
            <label>Nombre visible<input name="nombre" required placeholder="Sucursal 3 - Centro"></label>
            <div class="error" id="ubi-err" style="display:none"></div>
            <button type="submit" class="button">Crear ubicación</button>
          </form>
        `);
        $('#form-ubi').onsubmit = async (e) => {
          e.preventDefault();
          const body = Object.fromEntries(new FormData(e.target));
          try {
            await ErpApi.post('/ubicaciones', body);
            closeModal();
            toast('Ubicación creada y stock inicializado.');
            await renderCurrentPage();
          } catch (err) {
            $('#ubi-err').textContent = err.message;
            $('#ubi-err').style.display = 'block';
          }
        };
      };
    }
  }

  // ====================== REPORTES ======================
  async function renderReportes(main) {
    const [venRes, cobRes, rentRes, valRes] = await Promise.all([
      ErpApi.get('/reportes/ventas'),
      ErpApi.get('/reportes/cobranzas'),
      ErpApi.get('/reportes/rentabilidad'),
      ErpApi.get('/reportes/valor-inventario')
    ]);
    const ven = venRes.data;
    const cob = cobRes.data || [];
    const rent = rentRes.data || [];
    const val = valRes.data;

    main.innerHTML = `
      <section class="panel" style="margin-bottom:16px">
        <h3>Valor del inventario por ubicación</h3>
        <p class="caption">Total unidades: <strong>${num(val.resumen_total.total_unidades)}</strong> · Valor al costo: <strong>${money(val.resumen_total.valor_costo_base)}</strong> · Valor potencial venta: <strong>${money(val.resumen_total.valor_venta_base)}</strong></p>
        <table data-mobile-ready>
          <thead><tr><th>Ubicación</th><th>Unidades</th><th>Valor costo</th><th>Valor venta</th></tr></thead>
          <tbody>
            ${(val.por_ubicacion || []).map(u => `<tr><td data-label="Ubicación"><strong>${esc(u.ubicacion_nombre)}</strong></td><td data-label="Unidades">${num(u.total_unidades)}</td><td data-label="Costo">${money(u.valor_costo_base)}</td><td data-label="Venta">${money(u.valor_venta_base)}</td></tr>`).join('')}
          </tbody>
        </table>
      </section>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px;margin-bottom:16px">
        <section class="panel">
          <h3>Ventas por ubicación</h3>
          <table>
            <thead><tr><th>Ubicación</th><th>Cant.</th><th>Total</th></tr></thead>
            <tbody>
              ${(ven.por_ubicacion || []).map(r => `<tr><td>${esc(r.ubicacion_nombre)}</td><td>${num(r.cantidad_ventas)}</td><td>${money(r.total_base)}</td></tr>`).join('') || '<tr><td colspan="3" class="empty">Sin datos.</td></tr>'}
            </tbody>
          </table>
        </section>
        <section class="panel">
          <h3>Cobranzas por método y moneda</h3>
          <table>
            <thead><tr><th>Método</th><th>Moneda</th><th>Original</th><th>Equiv. USD</th></tr></thead>
            <tbody>
              ${cob.map(r => `<tr><td>${esc(r.metodo_pago)}</td><td>${esc(r.moneda)}</td><td>${money(r.total_moneda_original, r.moneda)}</td><td>${money(r.total_base)}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">Sin cobros.</td></tr>'}
            </tbody>
          </table>
        </section>
      </div>

      <section class="panel">
        <h3>Rentabilidad por producto (venta − costo)</h3>
        <table data-mobile-ready>
          <thead><tr><th>Producto</th><th>Unidades</th><th>Ingresos</th><th>Costo est.</th><th>Utilidad</th></tr></thead>
          <tbody>
            ${rent.map(r => `<tr><td data-label="Producto"><strong>${esc(r.producto_nombre)}</strong></td><td data-label="Unidades">${num(r.unidades_vendidas)}</td><td data-label="Ingresos">${money(r.ingresos_base)}</td><td data-label="Costo">${money(r.costo_estimado_base)}</td><td data-label="Utilidad"><strong>${money(r.utilidad_base)}</strong></td></tr>`).join('') || '<tr><td colspan="5" class="empty">Sin ventas registradas.</td></tr>'}
          </tbody>
        </table>
      </section>
    `;
  }

  // ====================== AUDITORÍA ======================
  async function renderAuditoria(main) {
    const res = await ErpApi.get('/auditoria?limit=100');
    const registros = res.data || [];

    main.innerHTML = `
      <section class="panel">
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">
          <input type="text" id="aud-tabla" placeholder="Tabla (ej: ventas, roles)" style="width:200px">
          <select id="aud-op" style="width:150px">
            <option value="">Todas ops.</option>
            <option value="INSERT">INSERT</option>
            <option value="UPDATE">UPDATE</option>
            <option value="DELETE">DELETE</option>
          </select>
          <button type="button" class="secondary" id="aud-filtrar">Filtrar</button>
        </div>
        <table data-mobile-ready>
          <thead><tr><th>Fecha</th><th>Tabla</th><th>Operación</th><th>Usuario</th><th>IP</th><th>Detalle</th></tr></thead>
          <tbody id="tbody-aud"></tbody>
        </table>
      </section>
    `;

    const pintar = (lista) => {
      $('#tbody-aud').innerHTML = lista.map(a => `
        <tr>
          <td data-label="Fecha">${date(a.fecha_hora)}</td>
          <td data-label="Tabla"><strong>${esc(a.tabla_afectada)}</strong> #${a.id_registro_afectado}</td>
          <td data-label="Operación"><span class="${a.operacion === 'INSERT' ? 'badge-ok' : a.operacion === 'UPDATE' ? 'badge-warn' : 'badge-err'}">${esc(a.operacion)}</span></td>
          <td data-label="Usuario">${esc(a.usuario_login || 'Sistema')}</td>
          <td data-label="IP">${esc(a.ip_origen || '—')}</td>
          <td data-label="Detalle"><button type="button" class="secondary" data-ver-aud="${a.id_auditoria}">Ver JSON</button></td>
        </tr>`).join('') || '<tr><td colspan="6" class="empty">Sin registros de auditoría.</td></tr>';

      $('#tbody-aud').querySelectorAll('[data-ver-aud]').forEach(b => {
        b.onclick = () => {
          const item = lista.find(x => String(x.id_auditoria) === String(b.dataset.verAud));
          openModal(`
            <h2>Auditoría #${item.id_auditoria} · ${esc(item.tabla_afectada)} (${esc(item.operacion)})</h2>
            <p class="caption">${date(item.fecha_hora)} · Usuario: ${esc(item.usuario_nombre)} · IP: ${esc(item.ip_origen || '—')}</p>
            ${item.datos_anteriores ? `<h4>Datos anteriores</h4><pre class="json-box">${esc(JSON.stringify(item.datos_anteriores, null, 2))}</pre>` : ''}
            ${item.datos_nuevos ? `<h4>Datos nuevos</h4><pre class="json-box">${esc(JSON.stringify(item.datos_nuevos, null, 2))}</pre>` : ''}
          `);
        };
      });
    };

    pintar(registros);

    $('#aud-filtrar').onclick = async () => {
      const qs = new URLSearchParams();
      if ($('#aud-tabla').value.trim()) qs.set('tabla', $('#aud-tabla').value.trim());
      if ($('#aud-op').value) qs.set('operacion', $('#aud-op').value);
      const r = await ErpApi.get('/auditoria?' + qs.toString());
      pintar(r.data || []);
    };
  }

  // ====================== CONFIGURACIÓN ======================
  async function renderConfiguracion(main) {
    const res = await ErpApi.get('/configuracion');
    const cfg = res.data;

    main.innerHTML = `
      <section class="panel" style="max-width:520px">
        <h3>Configuración general del sistema</h3>
        <form id="form-cfg" style="display:grid;gap:14px;margin-top:12px">
          <label>Nombre de la empresa
            <input name="empresa" value="${esc(cfg.empresa || 'Moto Repuestos Osorio')}" required>
          </label>
          <label>Moneda base del sistema
            <select name="moneda_base">
              ${['USD', 'VES', 'COP'].map(m => `<option value="${m}" ${cfg.moneda_base === m ? 'selected' : ''}>${m}</option>`).join('')}
            </select>
          </label>
          <button type="submit" class="button">Guardar configuración</button>
        </form>
      </section>
    `;

    $('#form-cfg').onsubmit = async (e) => {
      e.preventDefault();
      try {
        await ErpApi.put('/configuracion', Object.fromEntries(new FormData(e.target)));
        toast('Configuración guardada correctamente.');
      } catch (err) { toast(err.message, true); }
    };
  }

  return {
    renderClientes,
    renderProveedores,
    renderRoles,
    renderUsuarios,
    renderUbicaciones,
    renderReportes,
    renderAuditoria,
    renderConfiguracion
  };
})();
