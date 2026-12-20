/* Vista modular: Productos y variantes (módulo Inventario) */
globalThis.VistaProductos = (function () {
  let tabActiva = 'productos';

  async function render(main) {
    const html = await loadView('/views/inventario/productos.html');
    main.innerHTML = html;

    const puedeCrear = tienePermiso('catalogo.crear');
    const puedeEditar = tienePermiso('catalogo.editar');
    const puedeEliminar = tienePermiso('catalogo.eliminar');
    const puedeEliminarVar = puedeEliminar || tienePermiso('inventario.eliminar');

    const btnNuevoProd = $('#btn-nuevo-producto', main);
    const btnNuevaVar = $('#btn-nueva-variante', main);
    const btnNuevaCat = $('#btn-nueva-categoria', main);
    if (btnNuevoProd && puedeCrear) btnNuevoProd.hidden = false;
    if (btnNuevaVar && puedeCrear) btnNuevaVar.hidden = false;
    if (btnNuevaCat && puedeCrear) btnNuevaCat.hidden = false;

    const [prodRes, varRes, catRes, provRes] = await Promise.all([
      ErpApi.get('/productos'),
      ErpApi.get('/variantes'),
      ErpApi.get('/categorias'),
      ErpApi.get('/proveedores?estado=A', { silent403: true }).catch(() => ({ data: [] }))
    ]);

    const productosBase = prodRes.data || [];
    const variantesBase = (varRes.data || []).filter((v) => !v.es_servicio);
    const categorias = catRes.data || [];
    const proveedores = provRes.data || [];

    let productosFiltrados = productosBase;
    let variantesFiltradas = variantesBase;

    $('#count-productos', main).textContent = num(productosBase.length);
    $('#count-variantes', main).textContent = num(variantesBase.length);
    $('#count-categorias', main).textContent = num(categorias.length);

    // Tabs Productos / Variantes / Categorías
    const tabs = main.querySelectorAll('#prod-tabs [data-tab]');
    const panelProd = $('#panel-productos', main);
    const panelVar = $('#panel-variantes', main);
    const panelCat = $('#panel-categorias', main);

    const activarTab = (tab) => {
      tabActiva = tab;
      tabs.forEach((t) => t.classList.toggle('active', t.dataset.tab === tab));
      panelProd.hidden = tab !== 'productos';
      panelVar.hidden = tab !== 'variantes';
      panelCat.hidden = tab !== 'categorias';
    };

    tabs.forEach((btn) => {
      btn.onclick = () => activarTab(btn.dataset.tab);
    });
    activarTab(tabActiva);

    const pintarProductos = (lista) => {
      const tb = $('#tbody-productos', main);
      if (!tb) return;
      tb.innerHTML =
        lista
          .map(
            (p) => `
          <tr>
            <td data-label="Producto">
              <strong>${esc(p.nombre)}</strong>
              <small><span class="codigo">${esc(p.codigo)}</span> · ${esc(p.proveedor_nombre || 'Sin proveedor')}</small>
            </td>
            <td data-label="Categoría">${esc(p.categoria_nombre || '—')}</td>
            <td data-label="Control">
              <span class="${p.es_servicio ? 'badge-ok' : p.requiere_serial ? 'badge' : 'badge warn'}">${p.es_servicio ? 'Servicio (sin stock)' : p.requiere_serial ? 'Moto (serial)' : 'Accesorio'}</span>
            </td>
            <td data-label="P. Compra">${money(p.precio_compra_base)}</td>
            <td data-label="P. Venta"><strong>${money(p.precio_venta_base)}</strong></td>
            <td data-label="Estado">
              <span class="${p.estado_prod === 'A' ? 'badge-ok' : 'badge-err'}">${p.estado_prod === 'A' ? 'Activo' : 'Inactivo'}</span>
            </td>
            <td data-label="Acciones" class="row-actions">
              <button type="button" class="button secondary small" data-hist-prod="${esc(p.codigo)}" data-nom="${esc(p.nombre)}">Precios</button>
              ${puedeEditar ? `<button type="button" class="button secondary small" data-edit-prod="${esc(p.codigo)}">Editar</button>` : ''}
              ${puedeEliminar && p.estado_prod === 'A' ? `<button type="button" class="button secondary small" data-del-prod="${esc(p.codigo)}">Inactivar</button>` : ''}
            </td>
          </tr>`
          )
          .join('') || '<tr><td colspan="7" class="empty">No se encontraron productos con estos filtros.</td></tr>';

      tb.querySelectorAll('[data-hist-prod]').forEach((b) => {
        b.onclick = () => abrirHistorialPrecios(b.dataset.histProd, b.dataset.nom);
      });
      tb.querySelectorAll('[data-edit-prod]').forEach((b) => {
        b.onclick = () => abrirModalProducto(productosBase.find((x) => x.codigo === b.dataset.editProd), categorias, proveedores);
      });
      tb.querySelectorAll('[data-del-prod]').forEach((b) => {
        b.onclick = async () => {
          if (!confirm(`¿Inactivar el producto ${b.dataset.delProd}?`)) return;
          try {
            await ErpApi.del('/productos/' + encodeURIComponent(b.dataset.delProd));
            toast('Producto inactivado.');
            await renderCurrentPage();
          } catch (err) {
            toast(err.message, true);
          }
        };
      });
    };

    const pintarVariantes = (lista) => {
      const tb = $('#tbody-variantes', main);
      if (!tb) return;
      tb.innerHTML =
        lista
          .map(
            (v) => `
          <tr>
            <td data-label="Producto">
              <strong>${esc(v.producto_nombre)}</strong>
              <small><span class="codigo">${esc(v.fk_producto)}</span> · ID #${v.id_variante}</small>
            </td>
            <td data-label="Cilindrada">${esc(v.cilindrada || '—')}</td>
            <td data-label="Color">${esc(v.color || '—')}</td>
            <td data-label="Año">${esc(v.anio_modelo || '—')}</td>
            <td data-label="Cód. Barras" class="codigo">${esc(v.codigo_barras || '—')}</td>
            <td data-label="Stock"><strong>${num(v.stock_total)}</strong></td>
            <td data-label="Mín.">${num(v.stock_minimo)}</td>
            <td data-label="Estado">
              <span class="${v.estado_variante === 'A' ? 'badge-ok' : 'badge-err'}">${v.estado_variante === 'A' ? 'Activa' : 'Inactiva'}</span>
            </td>
            <td data-label="Acciones" class="row-actions">
              ${puedeEditar ? `<button type="button" class="button secondary small" data-edit-var="${v.id_variante}">Editar</button>` : ''}
              ${puedeEliminarVar && v.estado_variante === 'A' ? `<button type="button" class="button secondary small" data-del-var="${v.id_variante}">Inactivar</button>` : ''}
              ${puedeEditar && v.estado_variante === 'I' ? `<button type="button" class="button secondary small" data-act-var="${v.id_variante}">Reactivar</button>` : ''}
            </td>
          </tr>`
          )
          .join('') || '<tr><td colspan="9" class="empty">No se encontraron variantes con estos filtros.</td></tr>';

      tb.querySelectorAll('[data-edit-var]').forEach((b) => {
        b.onclick = () =>
          abrirModalVariante(
            productosBase,
            variantesBase.find((x) => x.id_variante === Number(b.dataset.editVar))
          );
      });

      tb.querySelectorAll('[data-del-var]').forEach((b) => {
        b.onclick = async () => {
          const v = variantesBase.find((x) => x.id_variante === Number(b.dataset.delVar));
          const nombre = v ? `${v.producto_nombre} (${[v.cilindrada, v.color, v.anio_modelo].filter(Boolean).join(' / ') || '#' + v.id_variante})` : `#${b.dataset.delVar}`;
          if (!confirm(`¿Inactivar la variante ${nombre}?`)) return;
          try {
            await ErpApi.del('/variantes/' + encodeURIComponent(b.dataset.delVar));
            toast('Variante inactivada correctamente.');
            await renderCurrentPage();
          } catch (err) {
            toast(err.message, true);
          }
        };
      });

      tb.querySelectorAll('[data-act-var]').forEach((b) => {
        b.onclick = async () => {
          try {
            await ErpApi.put('/variantes/' + encodeURIComponent(b.dataset.actVar), { estado_variante: 'A' });
            toast('Variante reactivada correctamente.');
            await renderCurrentPage();
          } catch (err) {
            toast(err.message, true);
          }
        };
      });
    };

    const pagProductos = ErpPaginacion.crearPaginadorLocal($('#prod-pag', main), pintarProductos, { limit: 10 });
    const pagVariantes = ErpPaginacion.crearPaginadorLocal($('#var-pag', main), pintarVariantes, { limit: 10 });

    const aplicarFiltrosProductos = () => {
      const q = ($('#prod-q', main)?.value || '').trim().toLowerCase();
      const tipo = $('#prod-tipo', main)?.value || '';
      const estado = $('#prod-estado', main)?.value || '';

      const lista = productosBase.filter((p) => {
        if (estado && p.estado_prod !== estado) return false;
        if (tipo === 'moto' && !p.requiere_serial) return false;
        if (tipo === 'accesorio' && (p.requiere_serial || p.es_servicio)) return false;
        if (tipo === 'servicio' && !p.es_servicio) return false;
        if (q) {
          const hay = [p.codigo, p.nombre, p.categoria_nombre, p.proveedor_nombre, p.descripcion]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
      productosFiltrados = lista;
      pagProductos.setLista(lista);
    };

    const aplicarFiltrosVariantes = () => {
      const q = ($('#var-q', main)?.value || '').trim().toLowerCase();
      const estado = $('#var-estado', main)?.value || '';
      const lista = variantesBase.filter((v) => {
        if (estado && v.estado_variante !== estado) return false;
        if (q) {
          const hay = [v.producto_nombre, v.fk_producto, v.cilindrada, v.color, v.anio_modelo, v.codigo_barras]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
      variantesFiltradas = lista;
      pagVariantes.setLista(lista);
    };

    const pintarCategorias = (lista) => {
      const tb = $('#tbody-categorias', main);
      if (!tb) return;
      tb.innerHTML =
        lista
          .map(
            (c) => `
          <tr>
            <td data-label="Categoría"><strong>${esc(c.nombre)}</strong><small>ID #${c.id_categoria}</small></td>
            <td data-label="Descripción">${esc(c.descripcion || '—')}</td>
            <td data-label="Estado">
              <span class="${c.estado_cat === 'A' ? 'badge-ok' : 'badge-err'}">${c.estado_cat === 'A' ? 'Activa' : 'Inactiva'}</span>
            </td>
            <td data-label="Acciones" class="row-actions">
              ${puedeEditar ? `<button type="button" class="button secondary small" data-edit-cat="${c.id_categoria}">Editar</button>` : ''}
              ${puedeEliminar && c.estado_cat === 'A' ? `<button type="button" class="button secondary small" data-del-cat="${c.id_categoria}">Inactivar</button>` : ''}
              ${puedeEditar && c.estado_cat === 'I' ? `<button type="button" class="button secondary small" data-act-cat="${c.id_categoria}">Reactivar</button>` : ''}
            </td>
          </tr>`
          )
          .join('') || '<tr><td colspan="4" class="empty">No se encontraron categorías con estos filtros.</td></tr>';

      tb.querySelectorAll('[data-edit-cat]').forEach((b) => {
        b.onclick = () =>
          abrirModalCategoria(categorias.find((x) => x.id_categoria === Number(b.dataset.editCat)));
      });
      tb.querySelectorAll('[data-del-cat]').forEach((b) => {
        b.onclick = async () => {
          const cat = categorias.find((x) => x.id_categoria === Number(b.dataset.delCat));
          if (!confirm(`¿Inactivar la categoría "${cat?.nombre || b.dataset.delCat}"?`)) return;
          try {
            await ErpApi.del('/categorias/' + encodeURIComponent(b.dataset.delCat));
            toast('Categoría inactivada.');
            await renderCurrentPage();
          } catch (err) {
            toast(err.message, true);
          }
        };
      });
      tb.querySelectorAll('[data-act-cat]').forEach((b) => {
        b.onclick = async () => {
          try {
            await ErpApi.put('/categorias/' + encodeURIComponent(b.dataset.actCat), { estado_cat: 'A' });
            toast('Categoría reactivada.');
            await renderCurrentPage();
          } catch (err) {
            toast(err.message, true);
          }
        };
      });
    };

    const pagCategorias = ErpPaginacion.crearPaginadorLocal($('#cat-pag', main), pintarCategorias, { limit: 10 });

    const aplicarFiltrosCategorias = () => {
      const q = ($('#cat-q', main)?.value || '').trim().toLowerCase();
      const estado = $('#cat-estado', main)?.value || '';
      const lista = categorias.filter((c) => {
        if (estado && c.estado_cat !== estado) return false;
        if (q) {
          const hay = [c.nombre, c.descripcion].join(' ').toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
      pagCategorias.setLista(lista);
    };

    aplicarFiltrosProductos();
    aplicarFiltrosVariantes();
    aplicarFiltrosCategorias();

    $('#prod-q', main).addEventListener('input', aplicarFiltrosProductos);
    $('#prod-tipo', main).addEventListener('change', aplicarFiltrosProductos);
    $('#prod-estado', main).addEventListener('change', aplicarFiltrosProductos);
    $('#var-q', main).addEventListener('input', aplicarFiltrosVariantes);
    $('#var-estado', main).addEventListener('change', aplicarFiltrosVariantes);
    $('#cat-q', main).addEventListener('input', aplicarFiltrosCategorias);
    $('#cat-estado', main).addEventListener('change', aplicarFiltrosCategorias);

    $('#btn-csv-productos', main).onclick = () => {
      exportCSV(
        'productos_catalogo.csv',
        ['Código', 'Nombre', 'Categoría', 'Proveedor', 'Control', 'Precio compra', 'Precio venta', 'Estado'],
        productosFiltrados.map((p) => [
          p.codigo,
          p.nombre,
          p.categoria_nombre,
          p.proveedor_nombre,
          p.es_servicio ? 'Servicio (sin stock)' : p.requiere_serial ? 'Moto (serial)' : 'Accesorio',
          p.precio_compra_base,
          p.precio_venta_base,
          p.estado_prod === 'A' ? 'Activo' : 'Inactivo'
        ])
      );
    };

    $('#btn-csv-variantes', main).onclick = () => {
      exportCSV(
        'variantes_catalogo.csv',
        ['ID', 'Código', 'Producto', 'Cilindrada', 'Color', 'Año', 'Código barras', 'Stock total', 'Stock mínimo', 'Estado'],
        variantesFiltradas.map((v) => [
          v.id_variante,
          v.fk_producto,
          v.producto_nombre,
          v.cilindrada || '',
          v.color || '',
          v.anio_modelo || '',
          v.codigo_barras || '',
          v.stock_total,
          v.stock_minimo,
          v.estado_variante === 'A' ? 'Activa' : 'Inactiva'
        ])
      );
    };

    if (puedeCrear) {
      btnNuevoProd.onclick = () => abrirModalProducto(null, categorias, proveedores);
      btnNuevaVar.onclick = () => abrirModalVariante(productosBase, null);
      btnNuevaCat.onclick = () => abrirModalCategoria(null);
    }
  }

  function abrirModalProducto(prod, categorias, proveedores) {
    openModal(
      `
      <h2>${prod ? 'Editar producto ' + esc(prod.codigo) : 'Nuevo producto'}</h2>
      <p>${prod ? 'Actualiza los datos base del producto en el catálogo.' : 'Registra un modelo de moto o accesorio en el catálogo.'}</p>

      <form id="form-prod" class="modal-form">
        <div class="form-grid">
          <label>Código
            <input name="codigo" class="codigo" value="${esc(prod?.codigo || '')}" ${prod ? 'readonly' : 'required'} maxlength="20">
          </label>
          <label>Nombre
            <input name="nombre" value="${esc(prod?.nombre || '')}" required maxlength="100">
          </label>
        </div>

        <label>Descripción (opcional)
          <input name="descripcion" value="${esc(prod?.descripcion || '')}" maxlength="200">
        </label>

        <div class="form-grid">
          <label>Categoría
            <select name="fk_categoria" required>
              ${categorias.map((c) => `<option value="${c.id_categoria}" ${prod?.fk_categoria === c.id_categoria ? 'selected' : ''}>${esc(c.nombre)}</option>`).join('')}
            </select>
          </label>
          <div>
            <div style="font-size:12px;font-weight:600;color:var(--muted);margin-bottom:4px">Proveedor principal</div>
            <div id="prod-prov-search"></div>
          </div>
        </div>

        <div class="form-grid">
          <label>Precio compra base (USD)
            <input type="number" step="0.01" min="0" name="precio_compra_base" value="${Number(prod?.precio_compra_base || 0)}" required>
          </label>
          <label>Precio venta base (USD)
            <input type="number" step="0.01" min="0" name="precio_venta_base" value="${Number(prod?.precio_venta_base || 0)}" required>
          </label>
        </div>

        <label>Tipo de control de inventario
          <select name="tipo_control">
            <option value="moto" ${!prod?.es_servicio && prod?.requiere_serial !== false ? 'selected' : ''}>Moto (requiere serial único por unidad)</option>
            <option value="accesorio" ${!prod?.es_servicio && prod?.requiere_serial === false ? 'selected' : ''}>Accesorio / Repuesto (control por cantidad en stock)</option>
            <option value="servicio" ${prod?.es_servicio ? 'selected' : ''}>Servicio / Venta genérica (NO controla inventario ni stock)</option>
          </select>
        </label>

        <div class="error" id="prod-err" role="alert"></div>

        <div class="form-footer">
          <button type="button" class="button secondary" onclick="closeModal()">Cancelar</button>
          <button type="submit" class="button" id="btn-save-prod">Guardar producto</button>
        </div>
      </form>
    `,
      { maxWidth: '580px' }
    );

    const provSearch = LiveProviderSearch.mount($('#prod-prov-search'), {
      items: proveedores,
      selectedId: prod?.fk_proveedor || null,
      name: 'fk_proveedor',
      placeholder: 'Buscar proveedor por nombre o RIF…'
    });

    $('#form-prod').onsubmit = async (e) => {
      e.preventDefault();
      const errBox = $('#prod-err');
      errBox.style.display = 'none';
      const fd = new FormData(e.target);
      const fk_proveedor = provSearch.getValue();
      if (!fk_proveedor) {
        errBox.textContent = 'Selecciona un proveedor principal.';
        errBox.style.display = 'block';
        provSearch.focus();
        return;
      }
      const tipoControl = String(fd.get('tipo_control') || 'moto');
      const esServicio = tipoControl === 'servicio';
      const body = {
        codigo: String(fd.get('codigo')).trim().toUpperCase(),
        nombre: String(fd.get('nombre')).trim(),
        descripcion: String(fd.get('descripcion') || '').trim() || null,
        fk_categoria: Number(fd.get('fk_categoria')),
        fk_proveedor,
        requiere_serial: tipoControl === 'moto',
        es_servicio: esServicio,
        precio_compra_base: Number(fd.get('precio_compra_base')),
        precio_venta_base: Number(fd.get('precio_venta_base'))
      };

      const btn = $('#btn-save-prod');
      btn.disabled = true;
      try {
        if (prod) await ErpApi.put('/productos/' + encodeURIComponent(prod.codigo), body);
        else await ErpApi.post('/productos', body);
        closeModal();
        toast('Producto guardado correctamente.');
        await renderCurrentPage();
      } catch (err) {
        errBox.textContent = err.message;
        errBox.style.display = 'block';
      } finally {
        btn.disabled = false;
      }
    };
  }

  function abrirModalVariante(productos, variante = null) {
    const activos = productos.filter(
      (p) => !p.es_servicio && (p.estado_prod === 'A' || p.codigo === variante?.fk_producto)
    );
    const esEdicion = !!variante;

    openModal(
      `
      <h2>${esEdicion ? 'Editar variante #' + variante.id_variante : 'Nueva variante de producto'}</h2>
      <p>${esEdicion ? 'Actualiza cilindrada, color, año, código de barras, stock mínimo o estado.' : 'Crea una combinación de cilindrada, color o año. Su stock iniciará en 0 en todas las sedes.'}</p>

      <form id="form-var" class="modal-form">
        <label>Producto
          <select name="fk_producto" ${esEdicion ? 'disabled' : 'required'}>
            ${activos
              .map(
                (p) =>
                  `<option value="${esc(p.codigo)}" ${variante?.fk_producto === p.codigo ? 'selected' : ''}>${esc(p.nombre)} · ${esc(p.codigo)}</option>`
              )
              .join('')}
          </select>
        </label>

        <div class="form-grid-3">
          <label>Cilindrada
            <input type="text" name="cilindrada" value="${esc(variante?.cilindrada || '')}" maxlength="10">
          </label>
          <label>Color
            <input type="text" name="color" value="${esc(variante?.color || '')}" maxlength="30">
          </label>
          <label>Año modelo
            <input type="number" name="anio_modelo" value="${esc(variante?.anio_modelo ?? '')}" min="1950" max="2100">
          </label>
        </div>

        <div class="form-grid">
          <label>Código de barras (opcional)
            <input type="text" name="codigo_barras" value="${esc(variante?.codigo_barras || '')}" maxlength="50">
          </label>
          <label>Stock mínimo de alerta
            <input type="number" name="stock_minimo" min="0" value="${Number(variante?.stock_minimo ?? 2)}" required>
          </label>
        </div>

        ${
          esEdicion
            ? `<label>Estado
                <select name="estado_variante">
                  <option value="A" ${variante.estado_variante === 'A' ? 'selected' : ''}>Activa</option>
                  <option value="I" ${variante.estado_variante === 'I' ? 'selected' : ''}>Inactiva</option>
                </select>
              </label>`
            : ''
        }

        <div class="error" id="var-err" role="alert"></div>

        <div class="form-footer pos-footer">
          <button type="button" class="button secondary" onclick="closeModal()">Cancelar</button>
          <button type="submit" class="button" id="btn-save-var">${esEdicion ? 'Guardar cambios' : 'Crear variante'}</button>
        </div>
      </form>
    `,
      { maxWidth: '580px' }
    );

    $('#form-var').onsubmit = async (e) => {
      e.preventDefault();
      const errBox = $('#var-err');
      errBox.style.display = 'none';
      const fd = new FormData(e.target);
      const btn = $('#btn-save-var');
      btn.disabled = true;
      try {
        const body = {
          cilindrada: String(fd.get('cilindrada') || '').trim() || null,
          color: String(fd.get('color') || '').trim() || null,
          anio_modelo: fd.get('anio_modelo') ? Number(fd.get('anio_modelo')) : null,
          codigo_barras: String(fd.get('codigo_barras') || '').trim() || null,
          stock_minimo: Number(fd.get('stock_minimo') ?? 2)
        };
        if (esEdicion) {
          body.estado_variante = fd.get('estado_variante') || variante.estado_variante;
          await ErpApi.put('/variantes/' + encodeURIComponent(variante.id_variante), body);
          toast('Variante actualizada correctamente.');
        } else {
          body.fk_producto = fd.get('fk_producto');
          await ErpApi.post('/variantes', body);
          toast('Variante creada y stock inicializado en todas las sedes.');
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

  async function abrirHistorialPrecios(codigo, nombre) {
    try {
      const r = await ErpApi.get(`/productos/${encodeURIComponent(codigo)}/historial-precios`);
      const lista = r.data || [];
      openModal(
        `
        <h2>Historial de precios</h2>
        <p><strong>${esc(nombre)}</strong> · <span class="codigo">${esc(codigo)}</span></p>
        <div class="table-wrap">
          <table data-mobile-ready>
            <thead>
              <tr><th>Fecha</th><th>Costo anterior → nuevo</th><th>Venta anterior → nueva</th><th>Usuario</th></tr>
            </thead>
            <tbody>
              ${
                lista
                  .map(
                    (h) => `
                  <tr>
                    <td data-label="Fecha">${date(h.fecha_cambio)}</td>
                    <td data-label="Costo">${money(h.precio_costo_anterior)} → <strong>${money(h.precio_costo_nuevo)}</strong></td>
                    <td data-label="Venta">${money(h.precio_venta_anterior)} → <strong>${money(h.precio_venta_nuevo)}</strong></td>
                    <td data-label="Usuario">${esc(h.usuario_nombre || h.usuario_login || '—')}</td>
                  </tr>`
                  )
                  .join('') || '<tr><td colspan="4" class="empty">Este producto aún no tiene cambios de precio registrados.</td></tr>'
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
    } catch (err) {
      toast(err.message, true);
    }
  }

  function abrirModalCategoria(cat = null) {
    const esEdicion = !!cat;
    openModal(
      `
      <h2>${esEdicion ? 'Editar categoría' : 'Nueva categoría'}</h2>
      <p>${esEdicion ? 'Actualiza el nombre, descripción o estado de la categoría.' : 'Crea una categoría para organizar motos, accesorios o repuestos.'}</p>

      <form id="form-cat" class="modal-form">
        <label>Nombre
          <input type="text" name="nombre" value="${esc(cat?.nombre || '')}" required maxlength="60">
        </label>
        <label>Descripción (opcional)
          <input type="text" name="descripcion" value="${esc(cat?.descripcion || '')}" maxlength="200">
        </label>
        ${
          esEdicion
            ? `<label>Estado
                <select name="estado_cat">
                  <option value="A" ${cat.estado_cat === 'A' ? 'selected' : ''}>Activa</option>
                  <option value="I" ${cat.estado_cat === 'I' ? 'selected' : ''}>Inactiva</option>
                </select>
              </label>`
            : ''
        }
        <div class="error" id="cat-err" role="alert"></div>
        <div class="form-footer pos-footer">
          <button type="button" class="button secondary" onclick="closeModal()">Cancelar</button>
          <button type="submit" class="button" id="btn-save-cat">${esEdicion ? 'Guardar cambios' : 'Crear categoría'}</button>
        </div>
      </form>
    `,
      { maxWidth: '520px' }
    );

    $('#form-cat').onsubmit = async (e) => {
      e.preventDefault();
      const errBox = $('#cat-err');
      errBox.style.display = 'none';
      const fd = new FormData(e.target);
      const body = {
        nombre: String(fd.get('nombre') || '').trim(),
        descripcion: String(fd.get('descripcion') || '').trim() || null
      };
      if (esEdicion) body.estado_cat = fd.get('estado_cat') || cat.estado_cat;

      const btn = $('#btn-save-cat');
      btn.disabled = true;
      try {
        if (esEdicion) await ErpApi.put('/categorias/' + encodeURIComponent(cat.id_categoria), body);
        else await ErpApi.post('/categorias', body);
        closeModal();
        toast(esEdicion ? 'Categoría actualizada.' : 'Categoría creada correctamente.');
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
