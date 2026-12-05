/* Vista modular: Roles y permisos granulares (módulo Administración) */
globalThis.VistaRoles = (function () {
  async function render(main) {
    const html = await loadView('/views/administracion/roles.html');
    main.innerHTML = html;

    const puedeCrear = tienePermiso('roles.crear');
    const puedeEditar = tienePermiso('roles.editar');

    const btnNuevo = $('#btn-nuevo-rol', main);
    if (btnNuevo && puedeCrear) btnNuevo.hidden = false;

    const [rolesRes, permRes] = await Promise.all([
      ErpApi.get('/roles'),
      ErpApi.get('/permisos')
    ]);

    const rolesBase = rolesRes.data || [];
    const porModulo = permRes.data?.por_modulo || {};

    const pintar = (lista) => {
      const tb = $('#tbody-roles', main);
      if (!tb) return;
      tb.innerHTML =
        lista
          .map(
            (r) => `
          <tr>
            <td data-label="Rol"><strong>${esc(r.nombre)}</strong></td>
            <td data-label="Descripción">${esc(r.descripcion || '—')}</td>
            <td data-label="Permisos"><span class="badge-ok">${num(r.cantidad_permisos)}</span></td>
            <td data-label="Usuarios">${num(r.usuarios_activos)} activo(s)</td>
            <td data-label="Estado"><span class="${r.estado_rol === 'A' ? 'badge-ok' : 'badge-err'}">${r.estado_rol === 'A' ? 'Activo' : 'Inactivo'}</span></td>
            <td data-label="Acciones">
              ${puedeEditar ? `<button type="button" class="button secondary small" data-edit-rol="${r.id_rol}">Editar permisos</button>` : '—'}
            </td>
          </tr>`
          )
          .join('') || '<tr><td colspan="6" class="empty">Sin roles coincidentes.</td></tr>';

      tb.querySelectorAll('[data-edit-rol]').forEach((b) => {
        b.onclick = () =>
          abrirModalRol(rolesBase.find((r) => r.id_rol === Number(b.dataset.editRol)), porModulo);
      });
    };

    const pagRoles = ErpPaginacion.crearPaginadorLocal($('#rol-pag', main), pintar, { limit: 10 });
    pagRoles.setLista(rolesBase);

    $('#rol-q', main).addEventListener('input', (e) => {
      const q = e.target.value.trim().toLowerCase();
      const lista = !q
        ? rolesBase
        : rolesBase.filter((r) =>
            [r.nombre, r.descripcion].join(' ').toLowerCase().includes(q)
          );
      pagRoles.setLista(lista);
    });

    if (btnNuevo && puedeCrear) {
      btnNuevo.onclick = () => abrirModalRol(null, porModulo);
    }
  }

  function abrirModalRol(rol, porModulo) {
    const marcados = new Set(rol?.permisos_nombres || []);
    const modulosHtml = Object.entries(porModulo)
      .map(
        ([mod, lista]) => `
        <div class="perm-module" data-mod="${esc(mod)}">
          <div class="perm-module-head">
            <span>${esc(mod)}</span>
            <label style="font-size:11px;font-weight:500;cursor:pointer;display:flex;align-items:center;gap:6px">
              <input type="checkbox" class="mod-all" data-mod="${esc(mod)}"> Todos
            </label>
          </div>
          ${lista
            .map(
              (p) => `
            <label class="perm-check" title="${esc(p.descripcion || '')}">
              <input type="checkbox" name="permisos" value="${esc(p.nombre)}" data-mod-item="${esc(mod)}" ${marcados.has(p.nombre) ? 'checked' : ''}>
              <span>${esc(p.nombre)}</span>
            </label>`
            )
            .join('')}
        </div>`
      )
      .join('');

    openModal(
      `
      <h2>${rol ? 'Editar rol: ' + esc(rol.nombre) : 'Crear nuevo rol'}</h2>
      <p>Marca los módulos y acciones que podrá ejecutar este rol.</p>

      <form id="form-rol" class="modal-form">
        <div class="form-grid">
          <label>Nombre del rol
            <input type="text" name="nombre" value="${esc(rol?.nombre || '')}" required maxlength="50">
          </label>
          <label>Descripción
            <input type="text" name="descripcion" value="${esc(rol?.descripcion || '')}" required maxlength="150">
          </label>
        </div>

        ${
          rol
            ? `<label>Estado
                <select name="estado_rol">
                  <option value="A" ${rol.estado_rol === 'A' ? 'selected' : ''}>Activo</option>
                  <option value="I" ${rol.estado_rol === 'I' ? 'selected' : ''}>Inactivo</option>
                </select>
              </label>`
            : ''
        }

        <div>
          <strong style="font-size:13px">Matriz de permisos por módulo</strong>
          <div class="perm-matrix">${modulosHtml}</div>
        </div>

        <div class="error" id="rol-err" role="alert"></div>

        <div class="form-footer pos-footer">
          <button type="button" class="button secondary" onclick="closeModal()">Cancelar</button>
          <button type="submit" class="button" id="btn-save-rol">Guardar rol</button>
        </div>
      </form>
    `,
      { maxWidth: '720px' }
    );

    // Sincronizar "Todos" por módulo
    document.querySelectorAll('.mod-all').forEach((chkAll) => {
      const mod = chkAll.dataset.mod;
      const items = Array.from(document.querySelectorAll(`[data-mod-item="${mod}"]`));
      chkAll.checked = items.length > 0 && items.every((i) => i.checked);
      chkAll.onchange = () => items.forEach((i) => { i.checked = chkAll.checked; });
      items.forEach((i) => {
        i.onchange = () => { chkAll.checked = items.every((x) => x.checked); };
      });
    });

    $('#form-rol').onsubmit = async (e) => {
      e.preventDefault();
      const errBox = $('#rol-err');
      errBox.style.display = 'none';
      const fd = new FormData(e.target);
      const permisos = Array.from(document.querySelectorAll('#form-rol input[name="permisos"]:checked')).map(
        (i) => i.value
      );
      const body = {
        nombre: String(fd.get('nombre')).trim(),
        descripcion: String(fd.get('descripcion')).trim(),
        estado_rol: fd.get('estado_rol') || 'A',
        permisos
      };

      const btn = $('#btn-save-rol');
      btn.disabled = true;
      try {
        if (rol) await ErpApi.put(`/roles/${rol.id_rol}`, body);
        else await ErpApi.post('/roles', body);
        closeModal();
        toast('Rol y permisos guardados correctamente.');
        await renderCurrentPage();
      } catch (err) {
        errBox.textContent = err.message;
        errBox.style.display = 'block';
      } finally {
        btn.disabled = false;
      }
    };
  }

  return { render };
})();
