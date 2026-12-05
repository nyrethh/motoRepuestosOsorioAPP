/* Vista modular: Seriales, trazabilidad e identificación de motos (módulo Inventario) */
globalThis.VistaSeriales = (function () {
  async function render(main) {
    const html = await loadView('/views/inventario/seriales.html');
    main.innerHTML = html;

    const puedeIdentificar = tienePermiso('inventario.identificar');

    const pagState = { page: 1, limit: 25 };
    let serDebounce = null;
    const pagWrap = $('#ser-pag', main);

    const [unidRes, pendRes, ubicRes] = await Promise.all([
      ErpApi.get(`/inventario/unidades?vendida=false&page=1&limit=${pagState.limit}`).catch(() => ({ data: [] })),
      ErpApi.get('/inventario/pendientes').catch(() => ({ data: [] })),
      ErpApi.get('/ubicaciones').catch(() => ({ data: [] }))
    ]);

    const unidadesBase = unidRes.data || [];
    const pendientes = pendRes.data || [];
    const ubicaciones = ubicRes.data || [];
    let unidadesFiltradas = unidadesBase;

    $('#count-unidades', main).textContent = num(unidRes.paginacion?.total ?? unidadesBase.length);

    // Poblar selector de ubicaciones
    const ubicFija = S?.user?.fk_ubicacion || null;
    const selUbic = $('#ser-ubicacion', main);
    if (selUbic) {
      if (ubicFija) {
        const mia = ubicaciones.find((u) => u.id_ubicacion === ubicFija);
        selUbic.innerHTML = `<option value="${esc(ubicFija)}" selected>${esc(mia?.nombre || ubicFija)}</option>`;
        selUbic.disabled = true;
      } else {
        selUbic.innerHTML = `
          <option value="">Todas las ubicaciones</option>
          ${ubicaciones.map((u) => `<option value="${esc(u.id_ubicacion)}">${esc(u.nombre)}</option>`).join('')}
        `;
      }
    }

    // Panel de unidades pendientes (solo si existen)
    if (pendientes.length) {
      $('#panel-pendientes', main).hidden = false;
      $('#tbody-pendientes', main).innerHTML = pendientes
        .map((p) => {
          const varDesc = [p.cilindrada, p.color, p.anio_modelo].filter(Boolean).join(' · ');
          return `
            <tr>
              <td data-label="Ubicación"><strong>${esc(p.ubicacion_nombre)}</strong></td>
              <td data-label="Producto">
                <strong>${esc(p.producto_nombre)}</strong>
                <small>${esc(varDesc || 'Única')}</small>
              </td>
              <td data-label="Pendientes"><span class="badge-warn">${num(p.cantidad_pendiente)} sin serial</span></td>
              <td data-label="Acción">
                ${
                  puedeIdentificar
                    ? `<button type="button" class="button small" data-identificar="${p.fk_variante}" data-ubi="${esc(p.fk_ubicacion)}" data-ubi-nom="${esc(p.ubicacion_nombre)}" data-cant="${p.cantidad_pendiente}" data-nom="${esc(p.producto_nombre)}">Asignar seriales</button>`
                    : '—'
                }
              </td>
            </tr>`;
        })
        .join('');

      main.querySelectorAll('[data-identificar]').forEach((b) => {
        b.onclick = () =>
          abrirModalIdentificar({
            fk_variante: Number(b.dataset.identificar),
            fk_ubicacion: b.dataset.ubi,
            ubicacion_nombre: b.dataset.ubiNom,
            max: Number(b.dataset.cant),
            producto_nombre: b.dataset.nom
          });
      });
    }

    // Función para consultar historial por serial
    const consultarSerial = async (serial) => {
      const clean = String(serial || '').trim().toUpperCase().replace(/\s+/g, '');
      if (!clean) return;
      $('#inp-serial-buscar', main).value = clean;
      const box = $('#res-serial-historial', main);
      box.innerHTML = '<p class="caption">Consultando trazabilidad…</p>';
      try {
        const r = await ErpApi.get('/inventario/unidades/' + encodeURIComponent(clean));
        const { unidad, historial } = r.data;
        const varDesc = [unidad.cilindrada, unidad.color, unidad.anio_modelo].filter(Boolean).join(' · ');
        box.innerHTML = `
          <div class="serial-trace-card">
            <div class="detail-meta" style="margin-top:0;margin-bottom:14px">
              <div>
                <small>Serial</small>
                <strong class="codigo">${esc(unidad.serial)}</strong>
              </div>
              <div>
                <small>Producto / Variante</small>
                <strong>${esc(unidad.producto_nombre)}</strong>${varDesc ? `<div class="caption">${esc(varDesc)}</div>` : ''}
              </div>
              <div>
                <small>Estado actual</small>
                ${
                  unidad.vendida
                    ? '<span class="badge-err">Vendida</span>'
                    : `<span class="badge-ok">Disponible en ${esc(unidad.ubicacion_nombre || unidad.fk_ubicacion)}</span>`
                }
              </div>
            </div>
            <div class="table-wrap">
              <table>
                <thead><tr><th>Fecha</th><th>Movimiento</th><th>Origen → Destino</th><th>Observaciones</th><th>Actor</th></tr></thead>
                <tbody>
                  ${
                    (historial || [])
                      .map((h) => {
                        const badgeCls = h.tipo === 'compra' ? 'badge' : h.tipo === 'venta' ? 'badge red' : 'badge warn';
                        const label = h.tipo === 'compra' ? 'Entrada' : h.tipo === 'venta' ? 'Venta' : 'Traslado';
                        return `
                          <tr>
                            <td>${date(h.fecha)}</td>
                            <td><span class="${badgeCls}">${label}</span></td>
                            <td>${esc(h.origen_nombre || h.origen || 'Proveedor')} → <strong>${esc(h.destino_nombre || h.destino || 'Cliente')}</strong></td>
                            <td>${esc(h.nota || '—')}</td>
                            <td>${esc(h.actor || '—')}</td>
                          </tr>`;
                      })
                      .join('') || '<tr><td colspan="5" class="empty">Sin movimientos asociados.</td></tr>'
                  }
                </tbody>
              </table>
            </div>
          </div>`;
      } catch (err) {
        box.innerHTML = `<div class="error" style="display:block;margin-top:0">${esc(err.message)}</div>`;
      }
    };

    $('#form-buscar-serial', main).onsubmit = (e) => {
      e.preventDefault();
      consultarSerial($('#inp-serial-buscar', main).value);
    };

    const pintarUnidades = (lista) => {
      unidadesFiltradas = lista;
      const tb = $('#tbody-unidades', main);
      if (!tb) return;
      tb.innerHTML =
        lista
          .map((u) => {
            const varDesc = [u.cilindrada, u.color, u.anio_modelo].filter(Boolean).join(' · ') || '—';
            return `
              <tr>
                <td data-label="Serial" class="codigo"><strong>${esc(u.serial || 'PENDIENTE')}</strong></td>
                <td data-label="Producto"><strong>${esc(u.producto_nombre)}</strong><small>${esc(u.fk_producto || '')}</small></td>
                <td data-label="Variante">${esc(varDesc)}</td>
                <td data-label="Ubicación">${esc(u.ubicacion_nombre || u.fk_ubicacion || '—')}</td>
                <td data-label="Estado">
                  <span class="${u.serial ? 'badge-ok' : 'badge-warn'}">${u.serial ? 'Disponible' : 'Sin serial'}</span>
                </td>
                <td data-label="Trazabilidad">
                  ${u.serial ? `<button type="button" class="inline-link" data-trace-serial="${esc(u.serial)}">Ver historial →</button>` : '—'}
                </td>
              </tr>`;
          })
          .join('') || '<tr><td colspan="6" class="empty">No hay unidades registradas con estos filtros.</td></tr>';

      tb.querySelectorAll('[data-trace-serial]').forEach((btn) => {
        btn.onclick = () => {
          consultarSerial(btn.dataset.traceSerial);
          $('#panel-trazabilidad', main)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        };
      });
    };

    const cargarUnidadesPaginadas = async () => {
      const qs = new URLSearchParams({
        vendida: 'false',
        page: String(pagState.page),
        limit: String(pagState.limit)
      });
      const q = ($('#ser-q', main)?.value || '').trim();
      const ubi = $('#ser-ubicacion', main)?.value || '';
      if (q) qs.set('busqueda', q);
      if (ubi) qs.set('ubicacion', ubi);
      try {
        const r = await ErpApi.get('/inventario/unidades?' + qs.toString());
        const lista = r.data || [];
        $('#count-unidades', main).textContent = num(r.paginacion?.total ?? lista.length);
        pintarUnidades(lista);
        ErpPaginacion.render(pagWrap, r.paginacion, ({ page, limit }) => {
          pagState.page = page;
          pagState.limit = limit;
          cargarUnidadesPaginadas();
        });
      } catch (err) {
        toast(err.message, true);
      }
    };

    pintarUnidades(unidadesBase);
    ErpPaginacion.render(pagWrap, unidRes.paginacion, ({ page, limit }) => {
      pagState.page = page;
      pagState.limit = limit;
      cargarUnidadesPaginadas();
    });

    $('#ser-q', main).addEventListener('input', () => {
      clearTimeout(serDebounce);
      serDebounce = setTimeout(() => {
        pagState.page = 1;
        cargarUnidadesPaginadas();
      }, 250);
    });
    $('#ser-ubicacion', main).addEventListener('change', () => {
      pagState.page = 1;
      cargarUnidadesPaginadas();
    });

    $('#btn-csv-seriales', main).onclick = () => {
      exportCSV(
        'seriales_disponibles.csv',
        ['Serial', 'Producto', 'Variante', 'Ubicación', 'Estado'],
        unidadesFiltradas.map((u) => [
          u.serial || 'PENDIENTE',
          u.producto_nombre,
          [u.cilindrada, u.color, u.anio_modelo].filter(Boolean).join(' / ') || '',
          u.ubicacion_nombre || u.fk_ubicacion || '',
          u.serial ? 'Disponible' : 'Sin serial'
        ])
      );
    };
  }

  function abrirModalIdentificar({ fk_variante, fk_ubicacion, ubicacion_nombre, max, producto_nombre }) {
    openModal(
      `
      <h2>Asignar seriales pendientes</h2>
      <p>${esc(producto_nombre)} en <strong>${esc(ubicacion_nombre || fk_ubicacion)}</strong> (${num(max)} pendiente${max === 1 ? '' : 's'}).</p>

      <form id="form-identificar" class="modal-form" novalidate>
        <label>¿Cuántas motos vas a identificar ahora? (máximo ${num(max)})
          <input type="number" id="id-cant" min="1" max="${max}" value="${Math.min(max, 5)}" required>
        </label>

        <div id="id-seriales-wrap"></div>

        <div class="error" id="id-err" role="alert"></div>

        <div class="form-footer">
          <button type="button" class="button secondary" onclick="closeModal()">Cancelar</button>
          <button type="submit" class="button" id="btn-save-identificar">Asignar seriales</button>
        </div>
      </form>
    `,
      { maxWidth: '580px' }
    );

    const inpCant = $('#id-cant');
    const wrap = $('#id-seriales-wrap');
    const errBox = $('#id-err');

    const renderInputs = () => {
      const prev = Array.from(wrap.querySelectorAll('.id-serial-input')).map((el) => el.value);
      let cant = parseInt(inpCant.value || '1', 10);
      if (!Number.isFinite(cant) || cant < 1) cant = 1;
      if (cant > max) {
        cant = max;
        inpCant.value = String(max);
      }
      wrap.innerHTML = `
        <fieldset class="serial-fields" style="margin-top:0">
          <legend>Serial de cada moto (${cant})</legend>
          <div class="serial-grid">
            ${Array.from({ length: cant }, (_, i) => `
              <label class="serial-item-label">
                <span>Moto ${i + 1}</span>
                <input
                  type="text"
                  class="codigo id-serial-input"
                  value="${esc(prev[i] || '')}"
                  maxlength="80"
                  autocomplete="off"
                >
              </label>
            `).join('')}
          </div>
        </fieldset>
      `;
    };

    renderInputs();
    inpCant.addEventListener('input', renderInputs);

    $('#form-identificar').onsubmit = async (e) => {
      e.preventDefault();
      errBox.style.display = 'none';
      const seriales = Array.from(wrap.querySelectorAll('.id-serial-input')).map((el) =>
        el.value.trim().toUpperCase().replace(/\s+/g, '')
      );
      if (!seriales.length || seriales.some((s) => !s)) {
        errBox.textContent = 'Completa todos los campos de serial antes de guardar.';
        errBox.style.display = 'block';
        return;
      }
      if (new Set(seriales).size !== seriales.length) {
        errBox.textContent = 'Hay seriales repetidos. Cada moto debe tener un serial único.';
        errBox.style.display = 'block';
        return;
      }

      const btn = $('#btn-save-identificar');
      btn.disabled = true;
      try {
        await ErpApi.post('/inventario/identificar', {
          fk_variante,
          fk_ubicacion,
          seriales
        });
        closeModal();
        toast('Unidades identificadas correctamente.');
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
