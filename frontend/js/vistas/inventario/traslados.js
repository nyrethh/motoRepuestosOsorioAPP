/* Vista modular: Traslados entre ubicaciones (módulo Inventario) */
globalThis.VistaTraslados = (function () {
  let debounceTimer = null;

  async function render(main) {
    const html = await loadView('/views/inventario/traslados.html');
    main.innerHTML = html;

    const puedeCrear = tienePermiso('traslados.crear');
    const btnNuevo = $('#btn-nuevo-traslado', main);
    if (btnNuevo && puedeCrear) {
      btnNuevo.hidden = false;
    }

    const [ubicRes, trasRes] = await Promise.all([
      ErpApi.get('/ubicaciones'),
      ErpApi.get('/traslados').catch(() => ({ data: [] }))
    ]);

    const ubicaciones = ubicRes.data || [];
    const trasladosBase = trasRes.data || [];
    let trasladosFiltrados = trasladosBase;

    const ubicFija = S?.user?.fk_ubicacion || null;
    const selUbic = $('#tras-ubicacion', main);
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

    const pintar = (lista) => {
      const tb = $('#tbody-traslados', main);
      if (!tb) return;
      tb.innerHTML =
        lista
          .map((t, idx) => {
            const varDesc = [t.cilindrada, t.color, t.anio_modelo].filter(Boolean).join(' · ');
            const subCodigo = [t.fk_producto, varDesc].filter(Boolean).join(' · ');
            const serialesTxt = (t.seriales || []).length ? t.seriales.join(', ') : '—';
            return `
              <tr>
                <td data-label="Producto">
                  <strong>${esc(t.producto_nombre)}</strong>
                  <small>${esc(subCodigo)}</small>
                </td>
                <td data-label="Movimiento"><span class="badge warn">Traslado</span></td>
                <td data-label="Origen → Destino">${esc(t.origen_nombre || t.origen)} → <strong>${esc(t.destino_nombre || t.destino)}</strong></td>
                <td data-label="Cantidad">
                  <strong>${num(t.cantidad)}</strong>
                  <small>${Number(t.cantidad) === 1 ? 'unidad' : 'unidades'}</small>
                </td>
                <td data-label="Seriales" class="serial-cell codigo">${esc(serialesTxt)}</td>
                <td data-label="Observaciones">${esc(t.nota || '—')}<small>${esc(t.actor || '')}</small></td>
                <td data-label="Fecha">${date(t.fecha)}</td>
                <td data-label="Guía" class="row-actions">
                  <div class="icon-action-group">
                    <button type="button" class="icon-action-btn" data-tras-print="${idx}" title="Imprimir guía" aria-label="Imprimir guía">${ErpIcon('printer', 17)}</button>
                    <button type="button" class="icon-action-btn" data-tras-pdf="${idx}" title="Compartir o descargar PDF" aria-label="Compartir PDF">${ErpIcon('share', 17)}</button>
                    <button type="button" class="icon-action-btn wa" data-tras-wa="${idx}" title="Enviar por WhatsApp" aria-label="Enviar por WhatsApp">${ErpIcon('whatsapp', 17)}</button>
                  </div>
                </td>
              </tr>`;
          })
          .join('') || '<tr><td colspan="8" class="empty">No hay traslados registrados.</td></tr>';

      tb.querySelectorAll('[data-tras-print]').forEach((b) => {
        b.onclick = () => {
          const item = lista[Number(b.dataset.trasPrint)];
          if (item) ErpComprobantes.imprimirTraslado(item);
        };
      });
      tb.querySelectorAll('[data-tras-pdf]').forEach((b) => {
        b.onclick = () => {
          const item = lista[Number(b.dataset.trasPdf)];
          if (item) ErpComprobantes.compartirPdfTraslado(item);
        };
      });
      tb.querySelectorAll('[data-tras-wa]').forEach((b) => {
        b.onclick = () => {
          const item = lista[Number(b.dataset.trasWa)];
          if (item) ErpComprobantes.whatsappTraslado(item);
        };
      });
    };

    const pagTraslados = ErpPaginacion.crearPaginadorLocal($('#tras-pag', main), pintar, { limit: 10 });

    const aplicarFiltros = () => {
      const q = ($('#tras-q', main)?.value || '').trim().toLowerCase();
      const ubi = $('#tras-ubicacion', main)?.value || '';
      const desde = $('#tras-desde', main)?.value || '';
      const hasta = $('#tras-hasta', main)?.value || '';

      const lista = trasladosBase.filter((t) => {
        if (ubi && t.origen !== ubi && t.destino !== ubi) return false;
        if (desde && new Date(t.fecha) < new Date(desde + 'T00:00:00')) return false;
        if (hasta && new Date(t.fecha) > new Date(hasta + 'T23:59:59')) return false;
        if (q) {
          const texto = [
            t.producto_nombre,
            t.fk_producto,
            t.cilindrada,
            t.color,
            t.nota,
            t.actor,
            t.origen_nombre,
            t.destino_nombre,
            ...(t.seriales || [])
          ]
            .join(' ')
            .toLowerCase();
          if (!texto.includes(q)) return false;
        }
        return true;
      });
      trasladosFiltrados = lista;
      pagTraslados.setLista(lista);
    };

    pagTraslados.setLista(trasladosBase);

    $('#tras-q', main).addEventListener('input', () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(aplicarFiltros, 180);
    });
    $('#tras-ubicacion', main).addEventListener('change', aplicarFiltros);
    $('#tras-desde', main).addEventListener('change', aplicarFiltros);
    $('#tras-hasta', main).addEventListener('change', aplicarFiltros);

    $('#btn-csv-traslados', main).onclick = () => {
      exportCSV(
        'traslados_inventario.csv',
        ['Producto', 'Código', 'Origen', 'Destino', 'Cantidad', 'Seriales', 'Observaciones', 'Actor', 'Fecha'],
        trasladosFiltrados.map((t) => [
          t.producto_nombre,
          t.fk_producto || '',
          t.origen_nombre || t.origen,
          t.destino_nombre || t.destino,
          t.cantidad,
          (t.seriales || []).join(', '),
          t.nota,
          t.actor,
          t.fecha
        ])
      );
    };

    if (btnNuevo && puedeCrear) {
      btnNuevo.onclick = () => abrirModalRegistrarTraslado(ubicaciones);
    }
  }

  async function abrirModalRegistrarTraslado(ubicacionesParam = null) {
    const [ubicRes, varRes] = await Promise.all([
      ubicacionesParam ? Promise.resolve({ data: ubicacionesParam }) : ErpApi.get('/ubicaciones'),
      ErpApi.get('/variantes?estado=A&excluir_servicios=true')
    ]);
    const ubicaciones = ubicRes.data || [];
    const variantes = varRes.data || [];

    let varianteSeleccionada = null;
    let liveSearch = null;
    let picker = null;
    let serialesElegidos = [];

    const origenDefault = S?.user?.fk_ubicacion || ubicaciones[0]?.id_ubicacion || '';
    const destinoDefault =
      ubicaciones.find((u) => u.id_ubicacion !== origenDefault)?.id_ubicacion || ubicaciones[0]?.id_ubicacion || '';

    openModal(
      `
      <h2>Registrar traslado</h2>
      <p>Traslada motos o accesorios entre ubicaciones manteniendo el historial por serial.</p>

      <form id="form-registrar-traslado" class="modal-form" novalidate>
        <div id="tras-m-product-search"></div>

        <div class="form-grid">
          <label>Origen
            <select id="tras-m-origen" required>
              ${ubicaciones
                .map(
                  (u) =>
                    `<option value="${esc(u.id_ubicacion)}" ${u.id_ubicacion === origenDefault ? 'selected' : ''}>${esc(u.nombre)}</option>`
                )
                .join('')}
            </select>
          </label>
          <label>Destino
            <select id="tras-m-destino" required>
              ${ubicaciones
                .map(
                  (u) =>
                    `<option value="${esc(u.id_ubicacion)}" ${u.id_ubicacion === destinoDefault ? 'selected' : ''}>${esc(u.nombre)}</option>`
                )
                .join('')}
            </select>
          </label>
        </div>

        <div id="tras-m-selector-box">
          <p class="caption" style="margin:0">Selecciona un producto para ver las unidades o stock disponible en origen.</p>
        </div>

        <label>Observaciones / Motivo (obligatorio)
          <textarea id="tras-m-nota" rows="2" maxlength="255" required></textarea>
        </label>

        <div class="error" id="tras-m-error" role="alert"></div>

        <div class="form-footer">
          <button type="button" class="button secondary" onclick="closeModal()">Cancelar</button>
          <button type="submit" class="button" id="btn-guardar-traslado">Guardar traslado</button>
        </div>
      </form>
    `,
      { maxWidth: '600px' }
    );

    const selOrigen = $('#tras-m-origen');
    const selDestino = $('#tras-m-destino');
    const selectorBox = $('#tras-m-selector-box');
    const errBox = $('#tras-m-error');

    const mostrarError = (msg) => {
      errBox.textContent = msg || '';
      errBox.style.display = msg ? 'block' : 'none';
    };

    const cargarDisponibles = async () => {
      picker?.destroy();
      picker = null;
      serialesElegidos = [];
      selectorBox.innerHTML = '';

      if (!varianteSeleccionada) {
        selectorBox.innerHTML = `<p class="caption" style="margin:0">Selecciona un producto para ver las unidades o stock disponible en origen.</p>`;
        return;
      }

      const origen = selOrigen.value;
      if (varianteSeleccionada.requiere_serial) {
        selectorBox.innerHTML = `<p class="caption" style="margin:0">Cargando seriales disponibles…</p>`;
        try {
          const uRes = await ErpApi.get(
            `/inventario/unidades?ubicacion=${encodeURIComponent(origen)}&fk_variante=${varianteSeleccionada.id_variante}&vendida=false`
          );
          const unidades = (uRes.data || []).filter((u) => u.serial);
          selectorBox.innerHTML = '';
          picker = NexoSerialPicker.mount(selectorBox, {
            units: unidades.map((u) => ({ serial: u.serial, code: varianteSeleccionada.fk_producto })),
            productName: () => varianteSeleccionada.producto_nombre,
            onChange: (l) => {
              serialesElegidos = l;
            }
          });
        } catch (err) {
          selectorBox.innerHTML = `<div class="error" style="display:block">${esc(err.message)}</div>`;
        }
      } else {
        const disp = Number(varianteSeleccionada.stock_por_ubicacion?.[origen] || 0);
        selectorBox.innerHTML = `
          <label>Cantidad a trasladar (disponible en origen: <strong>${num(disp)}</strong>)
            <input type="number" id="tras-m-cant" min="1" max="${Math.max(1, disp)}" value="1" required>
          </label>
        `;
      }
    };

    liveSearch = LiveProductSearch.mount($('#tras-m-product-search'), {
      items: variantes,
      label: 'Buscar producto por nombre, modelo o código',
      placeholder: 'Escribe el nombre, modelo o código…',
      onSelect: (v) => {
        varianteSeleccionada = v;
        mostrarError('');
        cargarDisponibles();
      },
      onClear: () => {
        varianteSeleccionada = null;
        cargarDisponibles();
      }
    });

    selOrigen.addEventListener('change', cargarDisponibles);

    $('#form-registrar-traslado').onsubmit = async (e) => {
      e.preventDefault();
      mostrarError('');

      if (!varianteSeleccionada) {
        return mostrarError('Busca y selecciona un producto.');
      }
      const origen = selOrigen.value;
      const destino = selDestino.value;
      if (origen === destino) {
        return mostrarError('La ubicación de origen y destino deben ser distintas.');
      }
      const nota = $('#tras-m-nota').value.trim();
      if (!nota) {
        return mostrarError('Indica el motivo u observación del traslado.');
      }

      let cantidad = 0;
      let seriales = null;
      if (varianteSeleccionada.requiere_serial) {
        if (!serialesElegidos.length) {
          return mostrarError('Selecciona al menos un serial disponible para trasladar.');
        }
        seriales = serialesElegidos;
        cantidad = serialesElegidos.length;
      } else {
        cantidad = parseInt($('#tras-m-cant')?.value || '0', 10);
        if (!Number.isInteger(cantidad) || cantidad <= 0) {
          return mostrarError('La cantidad a trasladar debe ser mayor a 0.');
        }
      }

      const btn = $('#btn-guardar-traslado');
      btn.disabled = true;
      try {
        await ErpApi.post('/traslados', {
          origen,
          destino,
          fk_variante: varianteSeleccionada.id_variante,
          nota,
          seriales,
          cantidad
        });
        picker?.destroy();
        liveSearch?.destroy();
        closeModal();
        toast('Traslado registrado. Stock y ubicación de unidades actualizados.');
        await renderCurrentPage();
      } catch (err) {
        mostrarError(err.message);
      } finally {
        btn.disabled = false;
      }
    };

    const modalEl = $('#modal');
    const onClose = () => {
      picker?.destroy();
      liveSearch?.destroy();
      modalEl.removeEventListener('close', onClose);
    };
    modalEl.addEventListener('close', onClose);
  }

  return {
    render,
    abrirModalRegistrarTraslado
  };
})();
