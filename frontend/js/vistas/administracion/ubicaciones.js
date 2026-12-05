/* Vista modular: Ubicaciones y sucursales (módulo Administración) */
globalThis.VistaUbicaciones = (function () {
  async function render(main) {
    const html = await loadView('/views/administracion/ubicaciones.html');
    main.innerHTML = html;

    const puedeCrear = tienePermiso('usuarios.crear');
    const puedeEditar = tienePermiso('usuarios.editar');
    const btnNueva = $('#btn-nueva-ubi', main);
    if (btnNueva && puedeCrear) btnNueva.hidden = false;

    const res = await ErpApi.get('/ubicaciones');
    const ubicaciones = res.data || [];

    const totalMotos = ubicaciones.reduce((acc, u) => acc + Number(u.motos_disponibles || 0), 0);
    const totalStock = ubicaciones.reduce((acc, u) => acc + Number(u.stock_total || 0), 0);

    $('#ubi-kpi-total', main).textContent = num(ubicaciones.length);
    $('#ubi-kpi-motos', main).textContent = num(totalMotos);
    $('#ubi-kpi-stock', main).textContent = `Stock total: ${num(totalStock)} unidades`;

    const pintar = (lista) => {
      const tb = $('#tbody-ubicaciones', main);
      if (!tb) return;
      tb.innerHTML =
        lista
          .map(
            (u) => `
          <tr>
            <td data-label="ID"><strong>${esc(u.id_ubicacion)}</strong></td>
            <td data-label="Nombre">${esc(u.nombre)}</td>
            <td data-label="Motos disp."><span class="badge">${num(u.motos_disponibles)}</span></td>
            <td data-label="Stock total"><strong>${num(u.stock_total)}</strong></td>
            <td data-label="Acciones">
              ${puedeEditar ? `<button type="button" class="button secondary small" data-edit-ubi="${esc(u.id_ubicacion)}">Editar</button>` : '—'}
            </td>
          </tr>`
          )
          .join('') || '<tr><td colspan="5" class="empty">Sin ubicaciones registradas.</td></tr>';

      if (puedeEditar) {
        tb.querySelectorAll('[data-edit-ubi]').forEach((b) => {
          b.onclick = () =>
            abrirModalUbicacion(ubicaciones.find((u) => u.id_ubicacion === b.dataset.editUbi));
        });
      }
    };

    const pagUbicaciones = ErpPaginacion.crearPaginadorLocal($('#ubi-pag', main), pintar, { limit: 10 });
    pagUbicaciones.setLista(ubicaciones);

    if (btnNueva && puedeCrear) {
      btnNueva.onclick = () => abrirModalUbicacion(null);
    }
  }

  function abrirModalUbicacion(ubi = null) {
    const esEdicion = !!ubi;
    openModal(
      `
      <h2>${esEdicion ? 'Editar ubicación' : 'Nueva ubicación'}</h2>
      <p>${esEdicion ? 'Actualiza el nombre visible de la sucursal o depósito.' : 'Al crear la sede, la base de datos inicializa su stock en 0 para todas las variantes existentes.'}</p>

      <form id="form-ubi" class="modal-form">
        <label>Identificador único
          <input type="text" name="id_ubicacion" value="${esc(ubi?.id_ubicacion || '')}" ${esEdicion ? 'readonly' : 'required'} maxlength="50">
        </label>
        <label>Nombre visible
          <input type="text" name="nombre" value="${esc(ubi?.nombre || '')}" required maxlength="100">
        </label>

        <div class="error" id="ubi-err" role="alert"></div>

        <div class="form-footer pos-footer">
          <button type="button" class="button secondary" onclick="closeModal()">Cancelar</button>
          <button type="submit" class="button" id="btn-save-ubi">${esEdicion ? 'Guardar cambios' : 'Crear ubicación'}</button>
        </div>
      </form>
    `,
      { maxWidth: '500px' }
    );

    $('#form-ubi').onsubmit = async (e) => {
      e.preventDefault();
      const errBox = $('#ubi-err');
      errBox.style.display = 'none';
      const body = Object.fromEntries(new FormData(e.target));
      const btn = $('#btn-save-ubi');
      btn.disabled = true;
      try {
        if (esEdicion) {
          await ErpApi.put('/ubicaciones/' + encodeURIComponent(ubi.id_ubicacion), { nombre: body.nombre });
          toast('Ubicación actualizada correctamente.');
        } else {
          await ErpApi.post('/ubicaciones', body);
          toast('Ubicación creada y stock inicializado.');
        }
        closeModal();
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
