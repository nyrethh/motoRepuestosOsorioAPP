/* Vista modular: Clientes (módulo Contactos) */
globalThis.VistaClientes = (function () {
  async function render(main) {
    const html = await loadView('/views/contactos/clientes.html');
    main.innerHTML = html;

    const puedeCrear = tienePermiso('clientes.crear');
    const puedeEditar = tienePermiso('clientes.editar');

    const btnNuevo = $('#btn-nuevo-cli', main);
    if (btnNuevo && puedeCrear) btnNuevo.hidden = false;

    const res = await ErpApi.get('/clientes');
    const clientesBase = res.data || [];
    let clientesFiltrados = clientesBase;

    const pintar = (lista) => {
      const tb = $('#tbody-clientes', main);
      if (!tb) return;
      tb.innerHTML =
        lista
          .map(
            (c) => `
          <tr>
            <td data-label="Cliente">
              <strong>${esc(c.nombre + ' ' + c.apellidos)}</strong>
              ${c.direccion ? `<small>${esc(c.direccion)}</small>` : ''}
            </td>
            <td data-label="Documento">${esc(ErpUI.formatTipoDoc(c.tipo_documento))}: <span class="codigo">${esc(c.numero_documento)}</span></td>
            <td data-label="Teléfono">${esc(c.telefono || '—')}</td>
            <td data-label="Correo">${esc(c.correo || '—')}</td>
            <td data-label="Estado"><span class="${c.estado_cli === 'A' ? 'badge-ok' : 'badge-err'}">${c.estado_cli === 'A' ? 'Activo' : 'Inactivo'}</span></td>
            <td data-label="Acciones" class="row-actions">
              <button type="button" class="button secondary small" data-hist-cli="${c.id_cliente}">Historial</button>
              ${puedeEditar ? `<button type="button" class="button secondary small" data-edit-cli="${c.id_cliente}">Editar</button>` : ''}
            </td>
          </tr>`
          )
          .join('') || '<tr><td colspan="6" class="empty">Sin clientes registrados con estos filtros.</td></tr>';

      tb.querySelectorAll('[data-edit-cli]').forEach((b) => {
        b.onclick = () => abrirModalCliente(clientesBase.find((c) => c.id_cliente === Number(b.dataset.editCli)));
      });
      tb.querySelectorAll('[data-hist-cli]').forEach((b) => {
        b.onclick = () => abrirHistorialCliente(b.dataset.histCli);
      });
    };

    const pagClientes = ErpPaginacion.crearPaginadorLocal($('#cli-pag', main), pintar, { limit: 10 });

    const aplicarFiltros = () => {
      const q = ($('#cli-q', main)?.value || '').trim().toLowerCase();
      const estado = $('#cli-estado', main)?.value || '';
      const lista = clientesBase.filter((c) => {
        if (estado && c.estado_cli !== estado) return false;
        if (q) {
          const hay = [c.nombre, c.apellidos, c.numero_documento, c.telefono, c.correo, c.direccion]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
      clientesFiltrados = lista;
      pagClientes.setLista(lista);
    };

    aplicarFiltros();

    $('#cli-q', main).addEventListener('input', aplicarFiltros);
    $('#cli-estado', main).addEventListener('change', aplicarFiltros);

    $('#btn-csv-cli', main).onclick = () => {
      exportCSV(
        'clientes.csv',
        ['Nombre', 'Apellidos', 'Tipo Doc.', 'Documento', 'Teléfono', 'Correo', 'Dirección', 'Estado'],
        clientesFiltrados.map((c) => [
          c.nombre,
          c.apellidos,
          c.tipo_documento,
          c.numero_documento,
          c.telefono || '',
          c.correo || '',
          c.direccion || '',
          c.estado_cli === 'A' ? 'Activo' : 'Inactivo'
        ])
      );
    };

    if (btnNuevo && puedeCrear) {
      btnNuevo.onclick = () => abrirModalCliente(null);
    }
  }

  function abrirModalCliente(cli = null) {
    openModal(
      `
      <h2>${cli ? 'Editar cliente' : 'Nuevo cliente'}</h2>
      <p>${cli ? 'Actualiza los datos de contacto y estado del cliente.' : 'Registra un cliente para ventas de contado o crédito.'}</p>

      <form id="form-cli" class="modal-form">
        <div class="form-grid">
          <label>Nombre
            <input type="text" name="nombre" value="${esc(cli?.nombre || '')}" required maxlength="80">
          </label>
          <label>Apellidos
            <input type="text" name="apellidos" value="${esc(cli?.apellidos || '')}" required maxlength="80">
          </label>
        </div>

        <div class="form-grid">
          <label>Tipo documento
            <select name="tipo_documento">
              ${ErpUI.opcionesTipoDocHtml(cli?.tipo_documento || 'Cedula')}
            </select>
          </label>
          <label>Número de documento
            <input type="text" name="numero_documento" value="${esc(cli?.numero_documento || '')}" required maxlength="30">
          </label>
        </div>

        <div class="form-grid">
          <label>Teléfono (opcional)
            <input type="tel" name="telefono" value="${esc(cli?.telefono || '')}" maxlength="30">
          </label>
          <label>Correo (opcional)
            <input type="email" name="correo" value="${esc(cli?.correo || '')}" maxlength="100">
          </label>
        </div>

        <label>Dirección (opcional)
          <input type="text" name="direccion" value="${esc(cli?.direccion || '')}" maxlength="160">
        </label>

        ${
          cli
            ? `<label>Estado
                <select name="estado_cli">
                  <option value="A" ${cli.estado_cli === 'A' ? 'selected' : ''}>Activo</option>
                  <option value="I" ${cli.estado_cli === 'I' ? 'selected' : ''}>Inactivo</option>
                </select>
              </label>`
            : ''
        }

        <div class="error" id="cli-err" role="alert"></div>

        <div class="form-footer pos-footer">
          <button type="button" class="button secondary" onclick="closeModal()">Cancelar</button>
          <button type="submit" class="button" id="btn-save-cli">Guardar cliente</button>
        </div>
      </form>
    `,
      { maxWidth: '580px' }
    );

    $('#form-cli').onsubmit = async (e) => {
      e.preventDefault();
      const errBox = $('#cli-err');
      errBox.style.display = 'none';
      const body = Object.fromEntries(new FormData(e.target));
      const btn = $('#btn-save-cli');
      btn.disabled = true;
      try {
        if (cli) await ErpApi.put(`/clientes/${cli.id_cliente}`, body);
        else await ErpApi.post('/clientes', body);
        closeModal();
        toast('Cliente guardado correctamente.');
        await renderCurrentPage();
      } catch (err) {
        errBox.textContent = err.message;
        errBox.style.display = 'block';
      } finally {
        btn.disabled = false;
      }
    };
  }

  async function abrirHistorialCliente(idCliente) {
    const r = await ErpApi.get(`/clientes/${idCliente}/historial`);
    const { cliente, ventas } = r.data;
    openModal(
      `
      <h2>Historial de compras</h2>
      <p><strong>${esc(cliente.nombre + ' ' + cliente.apellidos)}</strong> · ${esc(ErpUI.formatTipoDoc(cliente.tipo_documento))}: ${esc(cliente.numero_documento)}</p>

      <div class="table-wrap">
        <table data-mobile-ready>
          <thead>
            <tr><th>Venta</th><th>Fecha</th><th>Total</th><th>Abonado</th><th>Seriales adquiridos</th></tr>
          </thead>
          <tbody>
            ${
              (ventas || [])
                .map(
                  (v) => `
                <tr>
                  <td data-label="Venta"><strong>${esc(v.numero_venta)}</strong></td>
                  <td data-label="Fecha">${date(v.fecha)}</td>
                  <td data-label="Total"><strong>${money(v.total_base)}</strong></td>
                  <td data-label="Abonado">${money(v.abonado_base)}</td>
                  <td data-label="Seriales" class="serial-cell codigo">${esc((v.seriales_motos || []).join(', ') || '—')}</td>
                </tr>`
                )
                .join('') || '<tr><td colspan="5" class="empty">Sin compras registradas.</td></tr>'
            }
          </tbody>
        </table>
      </div>

      <div class="form-footer">
        <button type="button" class="button secondary" onclick="closeModal()">Cerrar</button>
      </div>
    `,
      { maxWidth: '660px' }
    );
  }

  return { render };
})();
