/* Vista modular: Proveedores (módulo Contactos) */
globalThis.VistaProveedores = (function () {
  async function render(main) {
    const html = await loadView('/views/contactos/proveedores.html');
    main.innerHTML = html;

    const puedeCrear = tienePermiso('proveedores.crear');
    const puedeEditar = tienePermiso('proveedores.editar');
    const puedeVerCxp = tienePermiso('cxp.ver');

    const btnNuevo = $('#btn-nuevo-prov', main);
    if (btnNuevo && puedeCrear) btnNuevo.hidden = false;

    const res = await ErpApi.get('/proveedores');
    const proveedoresBase = res.data || [];
    let proveedoresFiltrados = proveedoresBase;

    const pintar = (lista) => {
      const tb = $('#tbody-proveedores', main);
      if (!tb) return;
      tb.innerHTML =
        lista
          .map(
            (p) => `
          <tr>
            <td data-label="Empresa">
              <strong>${esc(p.nombre_o_empresa)}</strong>
              ${p.correo ? `<small>${esc(p.correo)}</small>` : ''}
            </td>
            <td data-label="Contacto">${esc(p.contacto || '—')}</td>
            <td data-label="Documento">${esc(ErpUI.formatTipoDoc(p.tipo_documento))}: <span class="codigo">${esc(p.numero_documento)}</span></td>
            <td data-label="Teléfono">${esc(p.telefono || '—')}</td>
            <td data-label="Estado"><span class="${p.estado_prov === 'A' ? 'badge-ok' : 'badge-err'}">${p.estado_prov === 'A' ? 'Activo' : 'Inactivo'}</span></td>
            <td data-label="Acciones" class="row-actions">
              ${puedeVerCxp ? `<button type="button" class="button secondary small" data-ec-prov="${p.id_proveedor}">Estado cuenta</button>` : ''}
              ${puedeEditar ? `<button type="button" class="button secondary small" data-edit-prov="${p.id_proveedor}">Editar</button>` : ''}
            </td>
          </tr>`
          )
          .join('') || '<tr><td colspan="6" class="empty">Sin proveedores registrados con estos filtros.</td></tr>';

      tb.querySelectorAll('[data-edit-prov]').forEach((b) => {
        b.onclick = () =>
          abrirModalProveedor(proveedoresBase.find((p) => p.id_proveedor === Number(b.dataset.editProv)));
      });
      tb.querySelectorAll('[data-ec-prov]').forEach((b) => {
        b.onclick = () => VistaCxP.abrirEstadoCuentaProveedor(b.dataset.ecProv);
      });
    };

    const pagProveedores = ErpPaginacion.crearPaginadorLocal($('#prov-pag', main), pintar, { limit: 10 });

    const aplicarFiltros = () => {
      const q = ($('#prov-q', main)?.value || '').trim().toLowerCase();
      const estado = $('#prov-estado', main)?.value || '';
      const lista = proveedoresBase.filter((p) => {
        if (estado && p.estado_prov !== estado) return false;
        if (q) {
          const hay = [p.nombre_o_empresa, p.contacto, p.numero_documento, p.telefono, p.correo, p.direccion]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
      proveedoresFiltrados = lista;
      pagProveedores.setLista(lista);
    };

    aplicarFiltros();

    $('#prov-q', main).addEventListener('input', aplicarFiltros);
    $('#prov-estado', main).addEventListener('change', aplicarFiltros);

    $('#btn-csv-prov', main).onclick = () => {
      exportCSV(
        'proveedores.csv',
        ['Empresa / Nombre', 'Contacto', 'Tipo Doc.', 'Documento', 'Teléfono', 'Correo', 'Dirección', 'Estado'],
        proveedoresFiltrados.map((p) => [
          p.nombre_o_empresa,
          p.contacto || '',
          p.tipo_documento,
          p.numero_documento,
          p.telefono || '',
          p.correo || '',
          p.direccion || '',
          p.estado_prov === 'A' ? 'Activo' : 'Inactivo'
        ])
      );
    };

    if (btnNuevo && puedeCrear) {
      btnNuevo.onclick = () => abrirModalProveedor(null);
    }
  }

  function abrirModalProveedor(prov = null) {
    openModal(
      `
      <h2>${prov ? 'Editar proveedor' : 'Nuevo proveedor'}</h2>
      <p>${prov ? 'Actualiza la información comercial del proveedor.' : 'Registra un proveedor para compras y entradas de mercancía.'}</p>

      <form id="form-prov" class="modal-form">
        <label>Nombre o empresa
          <input type="text" name="nombre_o_empresa" value="${esc(prov?.nombre_o_empresa || '')}" required maxlength="120">
        </label>

        <label>Persona de contacto (opcional)
          <input type="text" name="contacto" value="${esc(prov?.contacto || '')}" maxlength="80">
        </label>

        <div class="form-grid">
          <label>Tipo documento
            <select name="tipo_documento">
              ${ErpUI.opcionesTipoDocHtml(prov?.tipo_documento || 'RUC')}
            </select>
          </label>
          <label>Número de documento
            <input type="text" name="numero_documento" value="${esc(prov?.numero_documento || '')}" required maxlength="30">
          </label>
        </div>

        <div class="form-grid">
          <label>Teléfono (opcional)
            <input type="tel" name="telefono" value="${esc(prov?.telefono || '')}" maxlength="30">
          </label>
          <label>Correo (opcional)
            <input type="email" name="correo" value="${esc(prov?.correo || '')}" maxlength="100">
          </label>
        </div>

        <label>Dirección (opcional)
          <input type="text" name="direccion" value="${esc(prov?.direccion || '')}" maxlength="160">
        </label>

        ${
          prov
            ? `<label>Estado
                <select name="estado_prov">
                  <option value="A" ${prov.estado_prov === 'A' ? 'selected' : ''}>Activo</option>
                  <option value="I" ${prov.estado_prov === 'I' ? 'selected' : ''}>Inactivo</option>
                </select>
              </label>`
            : ''
        }

        <div class="error" id="prov-err" role="alert"></div>

        <div class="form-footer pos-footer">
          <button type="button" class="button secondary" onclick="closeModal()">Cancelar</button>
          <button type="submit" class="button" id="btn-save-prov">Guardar proveedor</button>
        </div>
      </form>
    `,
      { maxWidth: '580px' }
    );

    $('#form-prov').onsubmit = async (e) => {
      e.preventDefault();
      const errBox = $('#prov-err');
      errBox.style.display = 'none';
      const body = Object.fromEntries(new FormData(e.target));
      const btn = $('#btn-save-prov');
      btn.disabled = true;
      try {
        if (prov) await ErpApi.put(`/proveedores/${prov.id_proveedor}`, body);
        else await ErpApi.post('/proveedores', body);
        closeModal();
        toast('Proveedor guardado correctamente.');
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
