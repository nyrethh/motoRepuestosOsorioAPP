/* Vista modular: Usuarios con edición directa de permisos por checks (módulo Administración) */
globalThis.VistaUsuarios = (function () {
  async function render(main) {
    const html = await loadView('/views/administracion/usuarios.html');
    main.innerHTML = html;

    const puedeCrear = tienePermiso('usuarios.crear');
    const puedeEditar = tienePermiso('usuarios.editar');

    const btnNuevo = $('#btn-nuevo-usu', main);
    if (btnNuevo && puedeCrear) btnNuevo.hidden = false;

    const [usuRes, rolesRes, ubicRes, permRes] = await Promise.all([
      ErpApi.get('/usuarios'),
      ErpApi.get('/roles'),
      ErpApi.get('/ubicaciones'),
      ErpApi.get('/permisos').catch(() => ({ data: { por_modulo: {} } }))
    ]);

    const usuariosBase = usuRes.data || [];
    const roles = rolesRes.data || [];
    const ubicaciones = ubicRes.data || [];
    const porModulo = permRes.data?.por_modulo || {};

    const selRol = $('#usu-rol', main);
    if (selRol) {
      selRol.innerHTML = `
        <option value="">Todos los roles</option>
        ${roles.map((r) => `<option value="${r.id_rol}">${esc(r.nombre)}</option>`).join('')}
      `;
    }

    const pintar = (lista) => {
      const tb = $('#tbody-usuarios', main);
      if (!tb) return;
      tb.innerHTML =
        lista
          .map(
            (u) => `
          <tr>
            <td data-label="Nombre"><strong>${esc(u.nombre + ' ' + u.apellidos)}</strong></td>
            <td data-label="Usuario">${esc(u.usuario)}<small>${esc(u.correo)}</small></td>
            <td data-label="Rol"><span class="badge">${esc(u.rol_nombre)}</span></td>
            <td data-label="Ubicación">${esc(u.ubicacion_nombre || 'Todas (Admin)')}</td>
            <td data-label="Último acceso">${u.ultimo_acceso ? date(u.ultimo_acceso) : 'Nunca'}</td>
            <td data-label="Estado"><span class="${u.estado_usu === 'A' ? 'badge-ok' : 'badge-err'}">${u.estado_usu === 'A' ? 'Activo' : 'Inactivo'}</span></td>
            <td data-label="Acciones">
              ${puedeEditar ? `<button type="button" class="button secondary small" data-edit-usu="${u.id_usuario}">Editar</button>` : '—'}
            </td>
          </tr>`
          )
          .join('') || '<tr><td colspan="7" class="empty">Sin usuarios con estos filtros.</td></tr>';

      tb.querySelectorAll('[data-edit-usu]').forEach((b) => {
        b.onclick = () =>
          abrirModalUsuario(
            usuariosBase.find((u) => u.id_usuario === Number(b.dataset.editUsu)),
            roles,
            ubicaciones,
            porModulo
          );
      });
    };

    const pagUsuarios = ErpPaginacion.crearPaginadorLocal($('#usu-pag', main), pintar, { limit: 10 });

    const aplicarFiltros = () => {
      const q = ($('#usu-q', main)?.value || '').trim().toLowerCase();
      const idRol = $('#usu-rol', main)?.value || '';
      const estado = $('#usu-estado', main)?.value || '';

      const lista = usuariosBase.filter((u) => {
        if (estado && u.estado_usu !== estado) return false;
        if (idRol && String(u.fk_rol) !== idRol) return false;
        if (q) {
          const hay = [u.nombre, u.apellidos, u.usuario, u.correo, u.rol_nombre, u.ubicacion_nombre]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
      pagUsuarios.setLista(lista);
    };

    aplicarFiltros();

    $('#usu-q', main).addEventListener('input', aplicarFiltros);
    $('#usu-rol', main).addEventListener('change', aplicarFiltros);
    $('#usu-estado', main).addEventListener('change', aplicarFiltros);

    if (btnNuevo && puedeCrear) {
      btnNuevo.onclick = () => abrirModalUsuario(null, roles, ubicaciones, porModulo);
    }
  }

  function conjuntosIguales(a, b) {
    if (a.size !== b.size) return false;
    for (const item of a) {
      if (!b.has(item)) return false;
    }
    return true;
  }

  function abrirModalUsuario(u, roles, ubicaciones, porModulo) {
    const puedeEditarRol = tienePermiso('roles.editar');
    const puedeCrearRol = tienePermiso('roles.crear');
    const puedePersonalizar = (puedeEditarRol || puedeCrearRol) && Object.keys(porModulo || {}).length > 0;

    let editandoPermisos = false;

    openModal(
      `
      <h2>${u ? 'Editar usuario: ' + esc(u.usuario) : 'Nuevo usuario'}</h2>
      <p>${u ? 'Actualiza los datos, rol o permisos de esta cuenta.' : 'Crea una cuenta, elige su rol base y ajusta sus permisos directamente aquí si lo necesitas.'}</p>

      <form id="form-usu" class="modal-form">
        <div class="form-grid">
          <label>Nombre
            <input type="text" name="nombre" id="u-nombre" value="${esc(u?.nombre || '')}" required maxlength="80">
          </label>
          <label>Apellidos
            <input type="text" name="apellidos" value="${esc(u?.apellidos || '')}" required maxlength="80">
          </label>
        </div>

        <div class="form-grid">
          <label>Usuario (login)
            <input type="text" name="usuario" id="u-login" value="${esc(u?.usuario || '')}" required maxlength="50" autocomplete="off">
          </label>
          <label>Correo
            <input type="email" name="correo" value="${esc(u?.correo || '')}" required maxlength="100">
          </label>
        </div>

        <label>Contraseña ${u ? '(dejar vacía para conservar la actual)' : ''}
          <input type="password" name="contrasena" ${u ? '' : 'required'} minlength="6" autocomplete="new-password">
        </label>

        <div class="form-grid">
          <label>Rol base
            <select name="fk_rol" id="u-rol-sel" required>
              ${roles
                .filter((r) => r.estado_rol === 'A' || r.id_rol === u?.fk_rol)
                .map((r) => `<option value="${r.id_rol}" ${u?.fk_rol === r.id_rol ? 'selected' : ''}>${esc(r.nombre)}</option>`)
                .join('')}
            </select>
          </label>
          <label>Ubicación (vacío solo para admin)
            <select name="fk_ubicacion">
              <option value="">Todas (Administrador)</option>
              ${ubicaciones
                .map(
                  (ub) =>
                    `<option value="${esc(ub.id_ubicacion)}" ${u?.fk_ubicacion === ub.id_ubicacion ? 'selected' : ''}>${esc(ub.nombre)}</option>`
                )
                .join('')}
            </select>
          </label>
        </div>

        ${
          u
            ? `<label>Estado
                <select name="estado_usu">
                  <option value="A" ${u.estado_usu === 'A' ? 'selected' : ''}>Activo</option>
                  <option value="I" ${u.estado_usu === 'I' ? 'selected' : ''}>Inactivo</option>
                </select>
              </label>`
            : ''
        }

        <!-- Bloque de permisos del rol con edición directa por checks -->
        <div class="user-perm-card">
          <div class="field-header-row" style="margin-bottom:8px">
            <strong style="font-size:13px;color:#03369D">
              Permisos asignados (<span id="u-perm-count">0</span>)
            </strong>
            <div class="field-header-actions">
              ${
                puedePersonalizar
                  ? `<button type="button" class="pos-add-client-btn" id="btn-toggle-user-perms">✎ Editar permisos</button>`
                  : ''
              }
            </div>
          </div>

          <!-- Vista compacta (chips) -->
          <div id="u-rol-preview" style="display:flex;flex-wrap:wrap;gap:6px"></div>

          <!-- Editor interactivo con checks por módulo -->
          <div id="u-perm-editor" hidden>
            <div class="user-perm-toolbar">
              <span class="caption" id="u-perm-diff-note" style="margin:0">Marca o desmarca lo que puede hacer este usuario.</span>
              <button type="button" class="inline-link" id="btn-reset-user-perms">Restablecer del rol</button>
            </div>

            <div class="perm-matrix" id="u-perm-matrix"></div>

            <!-- Cómo aplicar los cambios si el admin modificó los checks -->
            <div id="u-perm-save-mode" class="user-perm-mode" hidden>
              <strong style="font-size:12px;color:#03369D">¿Cómo deseas guardar los permisos modificados?</strong>
              <div class="user-perm-radios">
                ${
                  puedeCrearRol
                    ? `<label class="perm-radio-opt">
                        <input type="radio" name="perm_mode" value="nuevo">
                        <div>
                          <strong>Crear un rol personalizado solo para este usuario</strong>
                          <small>No modifica a otros usuarios que usen el rol base.</small>
                        </div>
                      </label>`
                    : ''
                }
                ${
                  puedeEditarRol
                    ? `<label class="perm-radio-opt">
                        <input type="radio" name="perm_mode" value="actualizar">
                        <div>
                          <strong id="u-mode-upd-title">Actualizar el rol seleccionado</strong>
                          <small id="u-mode-upd-desc">Se aplicará a todos los usuarios con este rol.</small>
                        </div>
                      </label>`
                    : ''
                }
              </div>
              <div id="u-custom-rol-name-wrap" style="margin-top:8px" hidden>
                <label>Nombre del rol personalizado
                  <input type="text" id="u-custom-rol-name" maxlength="50">
                </label>
              </div>
            </div>
          </div>
        </div>

        <div class="error" id="usu-err" role="alert"></div>

        <div class="form-footer pos-footer">
          <button type="button" class="button secondary" onclick="closeModal()">Cancelar</button>
          <button type="submit" class="button" id="btn-save-usu">Guardar usuario</button>
        </div>
      </form>
    `,
      { maxWidth: '720px' }
    );

    const selRol = $('#u-rol-sel');
    const previewBox = $('#u-rol-preview');
    const editorBox = $('#u-perm-editor');
    const matrixBox = $('#u-perm-matrix');
    const countSpan = $('#u-perm-count');
    const diffNote = $('#u-perm-diff-note');
    const saveModeBox = $('#u-perm-save-mode');
    const customNameWrap = $('#u-custom-rol-name-wrap');
    const inpCustomName = $('#u-custom-rol-name');
    const btnTogglePerms = $('#btn-toggle-user-perms');

    const getRolActual = () => roles.find((x) => x.id_rol === Number(selRol.value)) || null;

    const getCheckedSet = () =>
      new Set(Array.from(matrixBox.querySelectorAll('input[name="u_permisos"]:checked')).map((i) => i.value));

    const getModoSeleccionado = () =>
      document.querySelector('#form-usu input[name="perm_mode"]:checked')?.value ||
      (puedeCrearRol ? 'nuevo' : 'actualizar');

    const sugerirNombreRolPersonalizado = () => {
      const r = getRolActual();
      const nomUsu = ($('#u-nombre')?.value || $('#u-login')?.value || 'Personalizado').trim().split(/\s+/)[0];
      const base = `${r?.nombre || 'Rol'} - ${nomUsu}`;
      return base.slice(0, 50);
    };

    const actualizarEstadoPermisos = () => {
      const r = getRolActual();
      const originales = new Set(r?.permisos_nombres || []);
      const actuales = editandoPermisos ? getCheckedSet() : originales;
      const lista = Array.from(actuales);
      const cambio = editandoPermisos && !conjuntosIguales(originales, actuales);

      countSpan.textContent = num(lista.length);

      previewBox.innerHTML =
        lista.map((p) => `<span class="badge-ok">✓ ${esc(p)}</span>`).join('') ||
        '<span class="caption">Este rol no tiene permisos marcados.</span>';

      if (editandoPermisos) {
        diffNote.textContent = cambio
          ? `Permisos modificados respecto a "${r?.nombre || 'rol base'}".`
          : 'Sin cambios respecto al rol base seleccionado.';

        saveModeBox.hidden = !cambio;
        if (cambio) {
          const otrosUsuarios = Math.max(0, Number(r?.usuarios_activos || 0) - (u && u.fk_rol === r?.id_rol ? 1 : 0));
          const updTitle = $('#u-mode-upd-title');
          const updDesc = $('#u-mode-upd-desc');
          if (updTitle) updTitle.textContent = `Actualizar el rol "${r?.nombre || ''}"`;
          if (updDesc) {
            updDesc.textContent =
              otrosUsuarios > 0
                ? `Atención: también afecta a ${otrosUsuarios} usuario(s) más con este rol.`
                : 'Solo afectará a este rol (sin otros usuarios activos asignados).';
          }

          // Elegir modo por defecto inteligente la primera vez que aparece
          const checkedRadio = document.querySelector('#form-usu input[name="perm_mode"]:checked');
          if (!checkedRadio) {
            const pref = otrosUsuarios > 0 && puedeCrearRol ? 'nuevo' : puedeEditarRol ? 'actualizar' : 'nuevo';
            const target = document.querySelector(`#form-usu input[name="perm_mode"][value="${pref}"]`);
            if (target) target.checked = true;
          }

          const esNuevo = getModoSeleccionado() === 'nuevo';
          customNameWrap.hidden = !esNuevo;
          if (esNuevo && !inpCustomName.value.trim()) {
            inpCustomName.value = sugerirNombreRolPersonalizado();
          }
        }
      }
    };

    const pintarMatrizDesdeRol = () => {
      const r = getRolActual();
      const marcados = new Set(r?.permisos_nombres || []);

      matrixBox.innerHTML = Object.entries(porModulo)
        .map(
          ([mod, lista]) => `
          <div class="perm-module" data-mod="${esc(mod)}">
            <div class="perm-module-head">
              <span>${esc(mod)}</span>
              <label style="font-size:11px;font-weight:500;cursor:pointer;display:flex;align-items:center;gap:6px">
                <input type="checkbox" class="u-mod-all" data-mod="${esc(mod)}"> Todos
              </label>
            </div>
            ${lista
              .map(
                (p) => `
              <label class="perm-check" title="${esc(p.descripcion || '')}">
                <input type="checkbox" name="u_permisos" value="${esc(p.nombre)}" data-u-mod-item="${esc(mod)}" ${marcados.has(p.nombre) ? 'checked' : ''}>
                <span>${esc(p.nombre)}</span>
              </label>`
              )
              .join('')}
          </div>`
        )
        .join('');

      matrixBox.querySelectorAll('.u-mod-all').forEach((chkAll) => {
        const mod = chkAll.dataset.mod;
        const items = Array.from(matrixBox.querySelectorAll(`[data-u-mod-item="${mod}"]`));
        chkAll.checked = items.length > 0 && items.every((i) => i.checked);
        chkAll.onchange = () => {
          items.forEach((i) => {
            i.checked = chkAll.checked;
          });
          actualizarEstadoPermisos();
        };
        items.forEach((i) => {
          i.onchange = () => {
            chkAll.checked = items.every((x) => x.checked);
            actualizarEstadoPermisos();
          };
        });
      });

      // Resetear selección de modo cuando cambia el rol base
      document.querySelectorAll('#form-usu input[name="perm_mode"]').forEach((rdo) => {
        rdo.checked = false;
      });
      if (inpCustomName) inpCustomName.value = '';
      actualizarEstadoPermisos();
    };

    document.querySelectorAll('#form-usu input[name="perm_mode"]').forEach((rdo) => {
      rdo.onchange = actualizarEstadoPermisos;
    });

    if (btnTogglePerms) {
      btnTogglePerms.onclick = () => {
        editandoPermisos = !editandoPermisos;
        previewBox.hidden = editandoPermisos;
        editorBox.hidden = !editandoPermisos;
        btnTogglePerms.textContent = editandoPermisos ? 'Ver resumen' : '✎ Editar permisos';
        if (editandoPermisos) {
          pintarMatrizDesdeRol();
        } else {
          actualizarEstadoPermisos();
        }
      };
    }

    const btnReset = $('#btn-reset-user-perms');
    if (btnReset) {
      btnReset.onclick = () => pintarMatrizDesdeRol();
    }

    selRol.onchange = () => {
      if (editandoPermisos) pintarMatrizDesdeRol();
      else actualizarEstadoPermisos();
    };

    actualizarEstadoPermisos();

    $('#form-usu').onsubmit = async (e) => {
      e.preventDefault();
      const errBox = $('#usu-err');
      errBox.style.display = 'none';
      const fd = new FormData(e.target);

      const rolActual = getRolActual();
      let fkRolFinal = Number(fd.get('fk_rol'));

      const btn = $('#btn-save-usu');
      btn.disabled = true;

      try {
        // Si el admin editó los checks de permisos en el modal, persistir primero el rol/permisos
        if (editandoPermisos && rolActual) {
          const originales = new Set(rolActual.permisos_nombres || []);
          const actuales = getCheckedSet();
          if (!conjuntosIguales(originales, actuales)) {
            const listaPermisos = Array.from(actuales);
            const modo = getModoSeleccionado();

            if (modo === 'nuevo') {
              const nombreCustom = (inpCustomName?.value || '').trim() || sugerirNombreRolPersonalizado();
              const resRol = await ErpApi.post('/roles', {
                nombre: nombreCustom,
                descripcion: `Rol personalizado basado en ${rolActual.nombre}`,
                estado_rol: 'A',
                permisos: listaPermisos
              });
              fkRolFinal = Number(resRol.data.id_rol);
            } else {
              await ErpApi.put(`/roles/${rolActual.id_rol}`, {
                nombre: rolActual.nombre,
                descripcion: rolActual.descripcion || rolActual.nombre,
                estado_rol: rolActual.estado_rol || 'A',
                permisos: listaPermisos
              });
            }
          }
        }

        const body = {
          nombre: String(fd.get('nombre')).trim(),
          apellidos: String(fd.get('apellidos')).trim(),
          usuario: String(fd.get('usuario')).trim(),
          correo: String(fd.get('correo')).trim(),
          fk_rol: fkRolFinal,
          fk_ubicacion: fd.get('fk_ubicacion') || null,
          estado_usu: fd.get('estado_usu') || 'A'
        };
        const pass = String(fd.get('contrasena') || '');
        if (pass) body.contrasena = pass;

        if (u) await ErpApi.put(`/usuarios/${u.id_usuario}`, body);
        else await ErpApi.post('/usuarios', body);

        closeModal();
        toast('Usuario y permisos guardados correctamente.');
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
