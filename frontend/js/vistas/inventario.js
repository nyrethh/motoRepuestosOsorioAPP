/* Vistas de Inventario: Stock por ubicación + Kardex, Seriales/Identificación y Productos/Variantes */
globalThis.VistasInventario = (function () {
  async function renderInventario(main) {
    const [stockRes, ubicRes, kardexRes] = await Promise.all([
      ErpApi.get('/inventario/stock'),
      ErpApi.get('/ubicaciones'),
      ErpApi.get('/inventario/movimientos?limit=50')
    ]);
    const stock = stockRes.data || [];
    const ubicaciones = ubicRes.data || [];
    const movimientos = kardexRes.data || [];

    main.innerHTML = `
      <div class="tabs-bar">
        <button type="button" class="secondary active" id="tab-inv-stock">Stock por ubicación</button>
        <button type="button" class="secondary" id="tab-inv-kardex">Kardex (solo lectura)</button>
      </div>

      <section class="panel" id="panel-inv-stock">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px">
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <input type="search" id="inv-q" placeholder="Buscar producto, color, código…" style="width:240px">
            <label style="display:flex;align-items:center;gap:6px"><input type="checkbox" id="inv-bajo" style="width:auto"> Solo stock bajo</label>
            <button type="button" class="secondary" id="inv-filtrar">Filtrar</button>
          </div>
          <button type="button" class="secondary" id="inv-csv">Exportar CSV</button>
        </div>
        <table data-mobile-ready>
          <thead>
            <tr>
              <th>Producto / Variante</th>
              <th>Tipo</th>
              ${ubicaciones.map(u => `<th>${esc(u.nombre)}</th>`).join('')}
              <th>Total</th>
              <th>Mín.</th>
              <th>Sin serial</th>
            </tr>
          </thead>
          <tbody id="tbody-inv-stock"></tbody>
        </table>
      </section>

      <section class="panel" id="panel-inv-kardex" hidden>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">
          <select id="k-tipo" style="width:150px">
            <option value="">Todos los tipos</option>
            <option value="compra">Compra</option>
            <option value="venta">Venta</option>
            <option value="traslado">Traslado</option>
          </select>
          <input type="search" id="k-q" placeholder="Buscar serial, producto, nota…" style="width:240px">
          <button type="button" class="secondary" id="k-filtrar">Filtrar</button>
        </div>
        <table data-mobile-ready>
          <thead><tr><th>Fecha</th><th>Tipo</th><th>Producto / Variante</th><th>Origen → Destino</th><th>Cant.</th><th>Seriales</th><th>Nota / Actor</th></tr></thead>
          <tbody id="tbody-kardex"></tbody>
        </table>
      </section>
    `;

    const pintarStock = (lista) => {
      $('#tbody-inv-stock').innerHTML = lista.map(s => `
        <tr>
          <td data-label="Variante"><strong>${esc(s.producto_nombre)}</strong><br><small>${esc(s.fk_producto)} · ${esc([s.cilindrada, s.color, s.anio_modelo].filter(Boolean).join(' / ') || 'Única')}</small></td>
          <td data-label="Tipo">${s.requiere_serial ? 'Moto' : 'Accesorio'}</td>
          ${ubicaciones.map(u => `<td data-label="${esc(u.nombre)}">${num(s.stock_por_ubicacion?.[u.id_ubicacion] || 0)}</td>`).join('')}
          <td data-label="Total">${s.stock_bajo ? `<span class="badge-warn">${num(s.stock_total)}</span>` : `<strong>${num(s.stock_total)}</strong>`}</td>
          <td data-label="Mín.">${num(s.stock_minimo)}</td>
          <td data-label="Sin serial">${s.unidades_pendientes > 0 ? `<span class="badge-warn">${num(s.unidades_pendientes)}</span>` : '0'}</td>
        </tr>`).join('') || `<tr><td colspan="${ubicaciones.length + 5}" class="empty">Sin stock registrado.</td></tr>`;
    };

    const pintarKardex = (lista) => {
      $('#tbody-kardex').innerHTML = lista.map(m => `
        <tr>
          <td data-label="Fecha">${date(m.fecha)}</td>
          <td data-label="Tipo"><span class="${m.tipo === 'compra' ? 'badge-ok' : m.tipo === 'venta' ? 'badge-err' : 'badge-warn'}">${esc(m.tipo)}</span></td>
          <td data-label="Producto"><strong>${esc(m.producto_nombre)}</strong><br><small>${esc([m.cilindrada, m.color].filter(Boolean).join(' · '))}</small></td>
          <td data-label="Ruta">${esc(m.origen_nombre || m.origen || 'Proveedor')} → ${esc(m.destino_nombre || m.destino || 'Cliente')}</td>
          <td data-label="Cant.">${num(m.cantidad)}</td>
          <td data-label="Seriales" class="codigo">${esc((m.seriales || []).join(', ') || '—')}</td>
          <td data-label="Nota">${esc(m.nota)}<br><small>${esc(m.actor)}</small></td>
        </tr>`).join('') || '<tr><td colspan="7" class="empty">Sin movimientos en el kardex.</td></tr>';
    };

    pintarStock(stock);
    pintarKardex(movimientos);

    $('#tab-inv-stock').onclick = () => {
      $('#tab-inv-stock').classList.add('active');
      $('#tab-inv-kardex').classList.remove('active');
      $('#panel-inv-stock').hidden = false;
      $('#panel-inv-kardex').hidden = true;
    };
    $('#tab-inv-kardex').onclick = () => {
      $('#tab-inv-kardex').classList.add('active');
      $('#tab-inv-stock').classList.remove('active');
      $('#panel-inv-kardex').hidden = false;
      $('#panel-inv-stock').hidden = true;
    };

    $('#inv-filtrar').onclick = async () => {
      const qs = new URLSearchParams();
      if ($('#inv-q').value.trim()) qs.set('busqueda', $('#inv-q').value.trim());
      if ($('#inv-bajo').checked) qs.set('solo_bajo', 'true');
      const r = await ErpApi.get('/inventario/stock?' + qs.toString());
      pintarStock(r.data || []);
    };
    $('#inv-csv').onclick = () => exportCSV('stock_ubicaciones.csv', ['Código', 'Producto', 'Total', 'Stock mínimo', 'Pendientes'], stock.map(s => [s.fk_producto, s.producto_nombre, s.stock_total, s.stock_minimo, s.unidades_pendientes]));

    $('#k-filtrar').onclick = async () => {
      const qs = new URLSearchParams();
      if ($('#k-tipo').value) qs.set('tipo', $('#k-tipo').value);
      if ($('#k-q').value.trim()) qs.set('busqueda', $('#k-q').value.trim());
      const r = await ErpApi.get('/inventario/movimientos?' + qs.toString());
      pintarKardex(r.data || []);
    };
  }

  // ====================== SERIALES E IDENTIFICACIÓN ======================
  async function renderSeriales(main) {
    const [unidRes, pendRes] = await Promise.all([
      ErpApi.get('/inventario/unidades?vendida=false').catch(() => ({ data: [] })),
      ErpApi.get('/inventario/pendientes').catch(() => ({ data: [] }))
    ]);
    const unidades = unidRes.data || [];
    const pendientes = pendRes.data || [];
    const puedeIdentificar = tienePermiso('inventario.identificar');

    main.innerHTML = `
      <section class="panel" style="margin-bottom:16px">
        <h3>Buscador de moto por serial (trazabilidad)</h3>
        <form id="form-buscar-serial" style="display:flex;gap:10px;flex-wrap:wrap;margin-top:8px">
          <input type="search" id="inp-serial-buscar" class="codigo" placeholder="Ingresa el serial exacto…" style="max-width:300px" required>
          <button type="submit" class="button">Consultar historial</button>
        </form>
        <div id="res-serial-historial" style="margin-top:12px"></div>
      </section>

      ${pendientes.length ? `
        <section class="panel" style="margin-bottom:16px">
          <h3>Unidades pendientes de identificar (sin serial)</h3>
          <table data-mobile-ready>
            <thead><tr><th>Ubicación</th><th>Producto / Variante</th><th>Pendientes</th><th>Acción</th></tr></thead>
            <tbody>
              ${pendientes.map(p => `
                <tr>
                  <td data-label="Ubicación">${esc(p.ubicacion_nombre)}</td>
                  <td data-label="Variante"><strong>${esc(p.producto_nombre)}</strong> · ${esc([p.cilindrada, p.color, p.anio_modelo].filter(Boolean).join('/'))}</td>
                  <td data-label="Pendientes"><span class="badge-warn">${num(p.cantidad_pendiente)}</span></td>
                  <td data-label="Acción">
                    ${puedeIdentificar ? `<button type="button" class="button" style="padding:6px 10px" data-identificar="${p.fk_variante}" data-ubi="${esc(p.fk_ubicacion)}" data-cant="${p.cantidad_pendiente}" data-nom="${esc(p.producto_nombre)}">Asignar seriales</button>` : '—'}
                  </td>
                </tr>`).join('')}
            </tbody>
          </table>
        </section>` : ''}

      <section class="panel">
        <h3>Unidades disponibles en inventario (${num(unidades.length)})</h3>
        <table data-mobile-ready>
          <thead><tr><th>Serial</th><th>Producto</th><th>Variante</th><th>Ubicación</th><th>Estado</th></tr></thead>
          <tbody>
            ${unidades.map(u => `
              <tr>
                <td data-label="Serial" class="codigo"><strong>${esc(u.serial || 'PENDIENTE')}</strong></td>
                <td data-label="Producto">${esc(u.producto_nombre)}</td>
                <td data-label="Variante">${esc([u.cilindrada, u.color, u.anio_modelo].filter(Boolean).join(' · ') || '—')}</td>
                <td data-label="Ubicación">${esc(u.ubicacion_nombre || u.fk_ubicacion || '—')}</td>
                <td data-label="Estado"><span class="${u.serial ? 'badge-ok' : 'badge-warn'}">${u.serial ? 'Disponible' : 'Sin serial'}</span></td>
              </tr>`).join('') || '<tr><td colspan="5" class="empty">No hay unidades registradas.</td></tr>'}
          </tbody>
        </table>
      </section>
    `;

    $('#form-buscar-serial').onsubmit = async (e) => {
      e.preventDefault();
      const s = $('#inp-serial-buscar').value.trim().toUpperCase().replace(/\s+/g, '');
      const box = $('#res-serial-historial');
      try {
        const r = await ErpApi.get('/inventario/unidades/' + encodeURIComponent(s));
        const { unidad, historial } = r.data;
        box.innerHTML = `
          <div style="padding:12px;border:1px solid var(--line);border-radius:10px;background:#fafbf8">
            <p><strong>Serial:</strong> <span class="codigo">${esc(unidad.serial)}</span> · <strong>Modelo:</strong> ${esc(unidad.producto_nombre)} · <strong>Estado:</strong> ${unidad.vendida ? '<span class="badge-err">Vendida</span>' : `<span class="badge-ok">Disponible en ${esc(unidad.ubicacion_nombre)}</span>`}</p>
            <table>
              <thead><tr><th>Fecha</th><th>Tipo</th><th>Origen → Destino</th><th>Nota</th><th>Actor</th></tr></thead>
              <tbody>
                ${(historial || []).map(h => `<tr><td>${date(h.fecha)}</td><td>${esc(h.tipo)}</td><td>${esc(h.origen_nombre || h.origen || 'Proveedor')} → ${esc(h.destino_nombre || h.destino || 'Cliente')}</td><td>${esc(h.nota)}</td><td>${esc(h.actor)}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Sin movimientos asociados.</td></tr>'}
              </tbody>
            </table>
          </div>`;
      } catch (err) {
        box.innerHTML = `<div class="error" style="display:block">${esc(err.message)}</div>`;
      }
    };

    main.querySelectorAll('[data-identificar]').forEach(b => {
      b.onclick = () => {
        const max = Number(b.dataset.cant);
        openModal(`
          <h2>Identificar unidades pendientes</h2>
          <p class="caption">${esc(b.dataset.nom)} en <strong>${esc(b.dataset.ubi)}</strong> (pendientes: ${max})</p>
          <form id="form-identificar" style="display:grid;gap:12px">
            <label>Seriales (uno por línea, en MAYÚSCULAS, máximo ${max})
              <textarea id="id-seriales-txt" class="codigo" rows="6" required placeholder="SER-0001&#10;SER-0002"></textarea>
            </label>
            <div class="error" id="id-err" style="display:none"></div>
            <button type="submit" class="button">Asignar seriales</button>
          </form>
        `);
        $('#form-identificar').onsubmit = async (e) => {
          e.preventDefault();
          const errBox = $('#id-err');
          errBox.style.display = 'none';
          const seriales = $('#id-seriales-txt').value.split(/\r?\n/).map(x => x.trim().toUpperCase().replace(/\s+/g, '')).filter(Boolean);
          try {
            await ErpApi.post('/inventario/identificar', {
              fk_variante: Number(b.dataset.identificar),
              fk_ubicacion: b.dataset.ubi,
              seriales
            });
            closeModal();
            toast('Unidades identificadas correctamente.');
            await renderCurrentPage();
          } catch (err) {
            errBox.textContent = err.message;
            errBox.style.display = 'block';
          }
        };
      };
    });
  }

  // ====================== PRODUCTOS, CATEGORÍAS Y VARIANTES ======================
  async function renderProductos(main) {
    const [prodRes, varRes, catRes, provRes] = await Promise.all([
      ErpApi.get('/productos'),
      ErpApi.get('/variantes'),
      ErpApi.get('/categorias'),
      ErpApi.get('/proveedores?estado=A').catch(() => ({ data: [] }))
    ]);
    const productos = prodRes.data || [];
    const variantes = varRes.data || [];
    const categorias = catRes.data || [];
    const proveedores = provRes.data || [];
    const puedeCrear = tienePermiso('catalogo.crear');
    const puedeEditar = tienePermiso('catalogo.editar');
    const puedeEliminar = tienePermiso('catalogo.eliminar');

    main.innerHTML = `
      <section class="panel" style="margin-bottom:16px">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px">
          <h3>Productos (${num(productos.length)})</h3>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            ${puedeCrear ? `<button type="button" class="secondary" id="btn-nueva-variante">+ Nueva variante</button>` : ''}
            ${puedeCrear ? `<button type="button" class="button" id="btn-nuevo-producto">+ Nuevo producto</button>` : ''}
          </div>
        </div>
        <table data-mobile-ready>
          <thead><tr><th>Código</th><th>Nombre</th><th>Categoría</th><th>Serial</th><th>P. Compra</th><th>P. Venta</th><th>Estado</th><th>Acciones</th></tr></thead>
          <tbody>
            ${productos.map(p => `
              <tr>
                <td data-label="Código" class="codigo"><strong>${esc(p.codigo)}</strong></td>
                <td data-label="Nombre">${esc(p.nombre)}<br><small>${esc(p.proveedor_nombre)}</small></td>
                <td data-label="Categoría">${esc(p.categoria_nombre)}</td>
                <td data-label="Serial">${p.requiere_serial ? '<span class="badge-ok">Moto (serial)</span>' : 'Accesorio'}</td>
                <td data-label="P. Compra">${money(p.precio_compra_base)}</td>
                <td data-label="P. Venta">${money(p.precio_venta_base)}</td>
                <td data-label="Estado"><span class="${p.estado_prod === 'A' ? 'badge-ok' : 'badge-err'}">${p.estado_prod === 'A' ? 'Activo' : 'Inactivo'}</span></td>
                <td data-label="Acciones" style="display:flex;gap:6px;flex-wrap:wrap">
                  ${puedeEditar ? `<button type="button" class="secondary" data-edit-prod="${esc(p.codigo)}">Editar</button>` : ''}
                  ${puedeEliminar && p.estado_prod === 'A' ? `<button type="button" class="secondary" data-del-prod="${esc(p.codigo)}">Inactivar</button>` : ''}
                </td>
              </tr>`).join('') || '<tr><td colspan="8" class="empty">No hay productos registrados.</td></tr>'}
          </tbody>
        </table>
      </section>

      <section class="panel">
        <h3>Variantes (${num(variantes.length)})</h3>
        <p class="caption">Al crear una variante, la BD inicializa automáticamente su stock en 0 en todas las ubicaciones. El stock inicial se carga mediante una Compra.</p>
        <table data-mobile-ready>
          <thead><tr><th>ID</th><th>Producto</th><th>Cilindrada</th><th>Color</th><th>Año</th><th>Cód. Barras</th><th>Stock Total</th><th>Mín.</th><th>Estado</th></tr></thead>
          <tbody>
            ${variantes.map(v => `
              <tr>
                <td data-label="ID">#${v.id_variante}</td>
                <td data-label="Producto"><strong>${esc(v.producto_nombre)}</strong> (${esc(v.fk_producto)})</td>
                <td data-label="Cilindrada">${esc(v.cilindrada || '—')}</td>
                <td data-label="Color">${esc(v.color || '—')}</td>
                <td data-label="Año">${esc(v.anio_modelo || '—')}</td>
                <td data-label="Cód. Barras" class="codigo">${esc(v.codigo_barras || '—')}</td>
                <td data-label="Stock">${num(v.stock_total)}</td>
                <td data-label="Mín.">${num(v.stock_minimo)}</td>
                <td data-label="Estado"><span class="${v.estado_variante === 'A' ? 'badge-ok' : 'badge-err'}">${v.estado_variante === 'A' ? 'Activa' : 'Inactiva'}</span></td>
              </tr>`).join('') || '<tr><td colspan="9" class="empty">Sin variantes registradas.</td></tr>'}
          </tbody>
        </table>
      </section>
    `;

    const abrirFormProducto = (prod = null) => {
      openModal(`
        <h2>${prod ? 'Editar producto ' + esc(prod.codigo) : 'Nuevo producto'}</h2>
        <form id="form-prod" style="display:grid;gap:12px">
          <div style="display:grid;grid-template-columns:1fr 2fr;gap:10px">
            <label>Código<input name="codigo" class="codigo" value="${esc(prod?.codigo || '')}" ${prod ? 'readonly' : 'required'} maxlength="20"></label>
            <label>Nombre<input name="nombre" value="${esc(prod?.nombre || '')}" required maxlength="100"></label>
          </div>
          <label>Descripción<input name="descripcion" value="${esc(prod?.descripcion || '')}" maxlength="200"></label>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <label>Categoría
              <select name="fk_categoria" required>
                ${categorias.map(c => `<option value="${c.id_categoria}" ${prod?.fk_categoria === c.id_categoria ? 'selected' : ''}>${esc(c.nombre)}</option>`).join('')}
              </select>
            </label>
            <label>Proveedor
              <select name="fk_proveedor" required>
                ${proveedores.map(p => `<option value="${p.id_proveedor}" ${prod?.fk_proveedor === p.id_proveedor ? 'selected' : ''}>${esc(p.nombre_o_empresa)}</option>`).join('')}
              </select>
            </label>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px">
            <label>Precio compra (USD)<input type="number" step="0.01" min="0" name="precio_compra_base" value="${Number(prod?.precio_compra_base || 0)}" required></label>
            <label>Precio venta (USD)<input type="number" step="0.01" min="0" name="precio_venta_base" value="${Number(prod?.precio_venta_base || 0)}" required></label>
            <label>Tipo de control
              <select name="requiere_serial">
                <option value="true" ${prod?.requiere_serial !== false ? 'selected' : ''}>Moto (requiere serial)</option>
                <option value="false" ${prod?.requiere_serial === false ? 'selected' : ''}>Accesorio / Repuesto</option>
              </select>
            </label>
          </div>
          <div class="error" id="prod-err" style="display:none"></div>
          <button type="submit" class="button">Guardar producto</button>
        </form>
      `);
      $('#form-prod').onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const body = {
          codigo: String(fd.get('codigo')).trim().toUpperCase(),
          nombre: String(fd.get('nombre')).trim(),
          descripcion: String(fd.get('descripcion') || '').trim() || null,
          fk_categoria: Number(fd.get('fk_categoria')),
          fk_proveedor: Number(fd.get('fk_proveedor')),
          requiere_serial: fd.get('requiere_serial') === 'true',
          precio_compra_base: Number(fd.get('precio_compra_base')),
          precio_venta_base: Number(fd.get('precio_venta_base'))
        };
        try {
          if (prod) await ErpApi.put('/productos/' + encodeURIComponent(prod.codigo), body);
          else await ErpApi.post('/productos', body);
          closeModal();
          toast('Producto guardado correctamente.');
          await renderCurrentPage();
        } catch (err) {
          $('#prod-err').textContent = err.message;
          $('#prod-err').style.display = 'block';
        }
      };
    };

    if (puedeCrear) {
      $('#btn-nuevo-producto').onclick = () => abrirFormProducto(null);
      $('#btn-nueva-variante').onclick = () => {
        openModal(`
          <h2>Nueva variante de producto</h2>
          <form id="form-var" style="display:grid;gap:12px">
            <label>Producto
              <select name="fk_producto" required>
                ${productos.filter(p => p.estado_prod === 'A').map(p => `<option value="${esc(p.codigo)}">${esc(p.nombre)} (${esc(p.codigo)})</option>`).join('')}
              </select>
            </label>
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px">
              <label>Cilindrada<input name="cilindrada" placeholder="150cc" maxlength="10"></label>
              <label>Color<input name="color" placeholder="Negro" maxlength="30"></label>
              <label>Año modelo<input type="number" name="anio_modelo" placeholder="2026"></label>
            </div>
            <div style="display:grid;grid-template-columns:2fr 1fr;gap:10px">
              <label>Código de barras (opcional)<input name="codigo_barras" maxlength="50"></label>
              <label>Stock mínimo<input type="number" name="stock_minimo" min="0" value="2" required></label>
            </div>
            <div class="error" id="var-err" style="display:none"></div>
            <button type="submit" class="button">Crear variante</button>
          </form>
        `);
        $('#form-var').onsubmit = async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          try {
            await ErpApi.post('/variantes', {
              fk_producto: fd.get('fk_producto'),
              cilindrada: fd.get('cilindrada') || null,
              color: fd.get('color') || null,
              anio_modelo: fd.get('anio_modelo') ? Number(fd.get('anio_modelo')) : null,
              codigo_barras: fd.get('codigo_barras') || null,
              stock_minimo: Number(fd.get('stock_minimo') || 2)
            });
            closeModal();
            toast('Variante creada y stock inicializado en todas las sedes.');
            await renderCurrentPage();
          } catch (err) {
            $('#var-err').textContent = err.message;
            $('#var-err').style.display = 'block';
          }
        };
      };
    }

    main.querySelectorAll('[data-edit-prod]').forEach(b => {
      b.onclick = () => abrirFormProducto(productos.find(p => p.codigo === b.dataset.editProd));
    });
    main.querySelectorAll('[data-del-prod]').forEach(b => {
      b.onclick = async () => {
        if (!confirm(`¿Inactivar producto ${b.dataset.delProd}?`)) return;
        try {
          await ErpApi.del('/productos/' + encodeURIComponent(b.dataset.delProd));
          toast('Producto inactivado.');
          await renderCurrentPage();
        } catch (err) { toast(err.message, true); }
      };
    });
  }

  return {
    renderInventario,
    renderSeriales,
    renderProductos
  };
})();
