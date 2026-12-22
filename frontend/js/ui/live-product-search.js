/* Buscador en vivo de productos/variantes con chip verde seleccionado y botón Quitar */
globalThis.LiveProductSearch = (function () {
  function normalizar(texto) {
    return String(texto || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  function describirVariante(v) {
    return [v.cilindrada, v.color, v.anio_modelo].filter(Boolean).join(' · ');
  }

  function tituloVariante(v) {
    const desc = describirVariante(v);
    return desc ? `${v.producto_nombre} (${desc})` : v.producto_nombre;
  }

  function mount(container, {
    items = [],
    label = 'Buscar producto por nombre, modelo o código',
    placeholder = 'Escribe el nombre, modelo o código…',
    emptyHint = 'Escribe y elige un producto de las sugerencias.',
    selectedHint = 'Producto seleccionado.',
    onSelect = () => {},
    onClear = () => {},
    onCreateNew = null,
    createLabel = 'Crear producto nuevo'
  } = {}) {
    let selected = null;
    let activeIndex = -1;
    let currentMatches = [];
    const uid = 'lps-' + Math.random().toString(36).slice(2, 8);

    container.innerHTML = `
      <div class="live-search" id="${uid}">
        <label class="live-search-label" for="${uid}-input">${esc(label)}</label>
        <div class="live-search-control">
          <input
            type="search"
            id="${uid}-input"
            class="live-search-input"
            placeholder="${esc(placeholder)}"
            autocomplete="off"
            aria-autocomplete="list"
            aria-expanded="false"
            aria-controls="${uid}-list"
          >
          <div id="${uid}-list" class="live-search-results" role="listbox" hidden></div>
        </div>
        <div id="${uid}-hint" class="live-search-hint">${esc(emptyHint)}</div>
        <div id="${uid}-chip" class="selected-product-chip" hidden></div>
      </div>
    `;

    const root = container.querySelector(`#${uid}`);
    const input = root.querySelector(`#${uid}-input`);
    const list = root.querySelector(`#${uid}-list`);
    const hint = root.querySelector(`#${uid}-hint`);
    const chip = root.querySelector(`#${uid}-chip`);

    function hideList() {
      list.hidden = true;
      input.setAttribute('aria-expanded', 'false');
      activeIndex = -1;
    }

    function renderSelectedChip() {
      if (!selected) {
        chip.hidden = true;
        chip.innerHTML = '';
        hint.textContent = emptyHint;
        return;
      }
      const desc = describirVariante(selected);
      const labelMain = desc
        ? `${esc(selected.producto_nombre)} (${esc(desc)}) · ${esc(selected.fk_producto)}`
        : `${esc(selected.producto_nombre)} · ${esc(selected.fk_producto)}`;

      hint.textContent = selectedHint;
      chip.innerHTML = `
        <div class="selected-product-info">
          <strong>${labelMain}</strong>
          <small>${selected.es_servicio ? 'Servicio / Venta genérica (sin inventario)' : selected.requiere_serial ? 'Moto (requiere serial)' : 'Accesorio / Repuesto'}</small>
        </div>
        <button type="button" class="selected-product-remove" aria-label="Quitar producto seleccionado">
          Quitar <span aria-hidden="true">×</span>
        </button>
      `;
      chip.hidden = false;
      chip.querySelector('.selected-product-remove').onclick = () => {
        clear({ focus: true });
      };
    }

    function selectItem(item) {
      selected = item;
      input.value = '';
      hideList();
      renderSelectedChip();
      onSelect(item);
    }

    function clear({ focus = false, silent = false } = {}) {
      selected = null;
      input.value = '';
      hideList();
      renderSelectedChip();
      if (!silent) onClear();
      if (focus) input.focus();
    }

    function filterItems(query) {
      const q = normalizar(query);
      if (!q) return items.slice(0, 12);
      const terms = q.split(/\s+/).filter(Boolean);
      return items
        .filter((v) => {
          const haystack = normalizar(
            `${v.producto_nombre} ${v.fk_producto} ${v.cilindrada || ''} ${v.color || ''} ${v.anio_modelo || ''} ${v.codigo_barras || ''}`
          );
          return terms.every((t) => haystack.includes(t));
        })
        .slice(0, 15);
    }

    function renderMatches() {
      currentMatches = filterItems(input.value);
      activeIndex = currentMatches.length ? 0 : -1;

      const rawQuery = input.value.trim();
      const createBtnHtml =
        onCreateNew && rawQuery
          ? `<button type="button" class="live-search-item live-search-create" data-create-new="1">
               <div class="live-search-item-main">
                 <strong style="color:#1153ED">+ ${esc(createLabel)}: "${esc(rawQuery)}"</strong>
                 <span>Crear producto y variante sin salir de esta pantalla</span>
               </div>
             </button>`
          : '';

      if (!currentMatches.length) {
        list.innerHTML = createBtnHtml || '<div class="live-search-empty">No se encontraron productos coincidentes.</div>';
        list.hidden = false;
        input.setAttribute('aria-expanded', 'true');
        const btnCr = list.querySelector('[data-create-new]');
        if (btnCr) {
          btnCr.onmousedown = (e) => {
            e.preventDefault();
            const qVal = input.value.trim();
            hideList();
            onCreateNew(qVal);
          };
        }
        return;
      }

      list.innerHTML =
        currentMatches
          .map((v, idx) => {
            const desc = describirVariante(v);
            const badge = v.es_servicio
              ? '<span class="badge-ok">Servicio</span>'
              : v.requiere_serial
                ? '<span class="badge">Moto</span>'
                : '<span class="badge warn">Accesorio</span>';
            const stockTxt = v.es_servicio ? 'Sin inventario' : `Stock: ${num(v.stock_total)}`;
            return `
            <button
              type="button"
              role="option"
              class="live-search-item"
              data-idx="${idx}"
              aria-selected="${idx === activeIndex ? 'true' : 'false'}"
            >
              <div class="live-search-item-main">
                <strong>${esc(v.producto_nombre)}</strong>
                <span>${esc(v.fk_producto)}${desc ? ' · ' + esc(desc) : ''}</span>
              </div>
              <div class="live-search-item-meta">
                ${badge}
                <small>${stockTxt}</small>
              </div>
            </button>
          `;
          })
          .join('') + createBtnHtml;

      list.hidden = false;
      input.setAttribute('aria-expanded', 'true');

      list.querySelectorAll('.live-search-item[data-idx]').forEach((btn) => {
        btn.onmousedown = (e) => {
          e.preventDefault();
          const item = currentMatches[Number(btn.dataset.idx)];
          if (item) selectItem(item);
        };
      });

      const btnCr = list.querySelector('[data-create-new]');
      if (btnCr) {
        btnCr.onmousedown = (e) => {
          e.preventDefault();
          const qVal = input.value.trim();
          hideList();
          onCreateNew(qVal);
        };
      }
    }

    function updateHighlight() {
      list.querySelectorAll('.live-search-item').forEach((btn, idx) => {
        const isSel = idx === activeIndex;
        btn.setAttribute('aria-selected', isSel ? 'true' : 'false');
        if (isSel) btn.scrollIntoView({ block: 'nearest' });
      });
    }

    input.addEventListener('input', () => {
      if (!input.value.trim()) {
        hideList();
        return;
      }
      renderMatches();
    });

    input.addEventListener('focus', () => {
      if (input.value.trim()) {
        renderMatches();
      }
    });

    input.addEventListener('keydown', (e) => {
      if (list.hidden) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          renderMatches();
        }
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (currentMatches.length) {
          activeIndex = (activeIndex + 1) % currentMatches.length;
          updateHighlight();
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (currentMatches.length) {
          activeIndex = (activeIndex - 1 + currentMatches.length) % currentMatches.length;
          updateHighlight();
        }
      } else if (e.key === 'Enter') {
        if (activeIndex >= 0 && currentMatches[activeIndex]) {
          e.preventDefault();
          selectItem(currentMatches[activeIndex]);
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        hideList();
      }
    });

    const onOutsideClick = (e) => {
      if (!root.contains(e.target)) hideList();
    };
    document.addEventListener('mousedown', onOutsideClick);

    return {
      getSelected: () => selected,
      setSelected: (item) => (item ? selectItem(item) : clear({ silent: true })),
      clear,
      focus: () => input.focus(),
      destroy: () => {
        document.removeEventListener('mousedown', onOutsideClick);
      },
      tituloVariante
    };
  }

  return { mount, describirVariante, tituloVariante };
})();

/* Buscador en vivo reutilizable para Proveedores (reemplaza <select> largos) */
globalThis.LiveProviderSearch = (function () {
  function normalizar(texto) {
    return String(texto || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  function mount(container, {
    items = [],
    selectedId = null,
    name = 'fk_proveedor',
    label = '',
    placeholder = 'Buscar proveedor por nombre o RIF…',
    disabled = false,
    onSelect = () => {},
    onClear = () => {}
  } = {}) {
    let lista = Array.isArray(items) ? [...items] : [];
    let selected = null;
    let isDisabled = Boolean(disabled);
    let activeIndex = -1;
    let currentMatches = [];
    const uid = 'lprs-' + Math.random().toString(36).slice(2, 8);

    container.innerHTML = `
      <div class="live-search" id="${uid}">
        ${label ? `<label class="live-search-label" for="${uid}-input">${esc(label)}</label>` : ''}
        <input type="hidden" name="${esc(name)}" id="${uid}-hidden" value="">
        <div class="live-search-control" id="${uid}-ctrl">
          <input
            type="search"
            id="${uid}-input"
            class="live-search-input"
            placeholder="${esc(placeholder)}"
            autocomplete="off"
            aria-autocomplete="list"
            aria-expanded="false"
            aria-controls="${uid}-list"
          >
          <div id="${uid}-list" class="live-search-results" role="listbox" hidden></div>
        </div>
        <div id="${uid}-chip" class="selected-product-chip" hidden></div>
      </div>
    `;

    const root = container.querySelector(`#${uid}`);
    const hiddenInput = root.querySelector(`#${uid}-hidden`);
    const ctrl = root.querySelector(`#${uid}-ctrl`);
    const input = root.querySelector(`#${uid}-input`);
    const list = root.querySelector(`#${uid}-list`);
    const chip = root.querySelector(`#${uid}-chip`);

    function hideList() {
      list.hidden = true;
      input.setAttribute('aria-expanded', 'false');
      activeIndex = -1;
    }

    function renderSelected() {
      if (!selected) {
        hiddenInput.value = '';
        chip.hidden = true;
        chip.innerHTML = '';
        ctrl.hidden = false;
        input.disabled = isDisabled;
        return;
      }
      hiddenInput.value = String(selected.id_proveedor);
      ctrl.hidden = true;
      const docTxt = selected.numero_documento
        ? `${ErpUI?.formatTipoDoc ? ErpUI.formatTipoDoc(selected.tipo_documento) + ': ' : ''}${selected.numero_documento}`
        : 'Sin documento';
      chip.innerHTML = `
        <div class="selected-product-info">
          <strong>${esc(selected.nombre_o_empresa)}</strong>
          <small>${esc(docTxt)}${selected.telefono ? ' · ' + esc(selected.telefono) : ''}</small>
        </div>
        ${
          isDisabled
            ? ''
            : `<button type="button" class="selected-product-remove" aria-label="Cambiar proveedor">
                 Cambiar <span aria-hidden="true">×</span>
               </button>`
        }
      `;
      chip.hidden = false;
      const btnRm = chip.querySelector('.selected-product-remove');
      if (btnRm) {
        btnRm.onclick = () => {
          clear({ focus: true });
        };
      }
    }

    function selectItem(item, { silent = false } = {}) {
      selected = item || null;
      input.value = '';
      hideList();
      renderSelected();
      if (!silent && selected) onSelect(selected);
    }

    function selectById(id, opts = {}) {
      const found = lista.find((p) => Number(p.id_proveedor) === Number(id)) || null;
      selectItem(found, opts);
    }

    function clear({ focus = false, silent = false } = {}) {
      selected = null;
      input.value = '';
      hideList();
      renderSelected();
      if (!silent) onClear();
      if (focus && !isDisabled) input.focus();
    }

    function filterItems(query) {
      const q = normalizar(query);
      if (!q) return lista.slice(0, 12);
      const terms = q.split(/\s+/).filter(Boolean);
      return lista
        .filter((p) => {
          const hay = normalizar(
            `${p.nombre_o_empresa || ''} ${p.numero_documento || ''} ${p.telefono || ''} ${p.email || ''}`
          );
          return terms.every((t) => hay.includes(t));
        })
        .slice(0, 15);
    }

    function renderMatches() {
      if (isDisabled) return;
      currentMatches = filterItems(input.value);
      activeIndex = currentMatches.length ? 0 : -1;

      if (!currentMatches.length) {
        list.innerHTML = '<div class="live-search-empty">No se encontraron proveedores coincidentes.</div>';
        list.hidden = false;
        input.setAttribute('aria-expanded', 'true');
        return;
      }

      list.innerHTML = currentMatches
        .map(
          (p, idx) => `
          <button
            type="button"
            role="option"
            class="live-search-item"
            data-idx="${idx}"
            aria-selected="${idx === activeIndex ? 'true' : 'false'}"
          >
            <div class="live-search-item-main">
              <strong>${esc(p.nombre_o_empresa)}</strong>
              <span>${esc(p.numero_documento || 'Sin documento')}${p.telefono ? ' · ' + esc(p.telefono) : ''}</span>
            </div>
          </button>`
        )
        .join('');

      list.hidden = false;
      input.setAttribute('aria-expanded', 'true');

      list.querySelectorAll('.live-search-item').forEach((btn) => {
        btn.onmousedown = (e) => {
          e.preventDefault();
          const item = currentMatches[Number(btn.dataset.idx)];
          if (item) selectItem(item);
        };
      });
    }

    function updateHighlight() {
      list.querySelectorAll('.live-search-item').forEach((btn, idx) => {
        const isSel = idx === activeIndex;
        btn.setAttribute('aria-selected', isSel ? 'true' : 'false');
        if (isSel) btn.scrollIntoView({ block: 'nearest' });
      });
    }

    input.addEventListener('input', () => renderMatches());
    input.addEventListener('click', () => renderMatches());
    input.addEventListener('keydown', (e) => {
      if (list.hidden && e.key === 'ArrowDown') {
        e.preventDefault();
        renderMatches();
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (currentMatches.length) {
          activeIndex = (activeIndex + 1) % currentMatches.length;
          updateHighlight();
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (currentMatches.length) {
          activeIndex = (activeIndex - 1 + currentMatches.length) % currentMatches.length;
          updateHighlight();
        }
      } else if (e.key === 'Enter') {
        if (!list.hidden && activeIndex >= 0 && currentMatches[activeIndex]) {
          e.preventDefault();
          selectItem(currentMatches[activeIndex]);
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        hideList();
      }
    });

    const onOutsideClick = (e) => {
      if (!root.contains(e.target)) hideList();
    };
    document.addEventListener('mousedown', onOutsideClick);

    if (selectedId) {
      selectById(selectedId, { silent: true });
    } else {
      renderSelected();
    }

    return {
      getSelected: () => selected,
      getValue: () => (selected ? Number(selected.id_proveedor) : null),
      setItems: (newItems) => {
        lista = Array.isArray(newItems) ? [...newItems] : [];
      },
      selectById,
      setDisabled: (flag) => {
        isDisabled = Boolean(flag);
        renderSelected();
      },
      clear,
      focus: () => input.focus(),
      destroy: () => document.removeEventListener('mousedown', onOutsideClick)
    };
  }

  return { mount };
})();

/* Buscador en vivo reutilizable para Productos base del catálogo (por código o nombre) */
globalThis.LiveCatalogSearch = (function () {
  function normalizar(texto) {
    return String(texto || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  function mount(container, {
    items = [],
    selectedCode = null,
    label = '',
    placeholder = 'Buscar producto existente por nombre o código…',
    onSelect = () => {},
    onClear = () => {}
  } = {}) {
    let lista = Array.isArray(items) ? [...items] : [];
    let selected = null;
    let activeIndex = -1;
    let currentMatches = [];
    const uid = 'lcs-' + Math.random().toString(36).slice(2, 8);

    container.innerHTML = `
      <div class="live-search" id="${uid}">
        ${label ? `<label class="live-search-label" for="${uid}-input">${esc(label)}</label>` : ''}
        <div class="live-search-control" id="${uid}-ctrl">
          <input
            type="search"
            id="${uid}-input"
            class="live-search-input"
            placeholder="${esc(placeholder)}"
            autocomplete="off"
            aria-autocomplete="list"
            aria-expanded="false"
            aria-controls="${uid}-list"
          >
          <div id="${uid}-list" class="live-search-results" role="listbox" hidden></div>
        </div>
        <div id="${uid}-chip" class="selected-product-chip" hidden></div>
      </div>
    `;

    const root = container.querySelector(`#${uid}`);
    const ctrl = root.querySelector(`#${uid}-ctrl`);
    const input = root.querySelector(`#${uid}-input`);
    const list = root.querySelector(`#${uid}-list`);
    const chip = root.querySelector(`#${uid}-chip`);

    function hideList() {
      list.hidden = true;
      input.setAttribute('aria-expanded', 'false');
      activeIndex = -1;
    }

    function renderSelected() {
      if (!selected) {
        chip.hidden = true;
        chip.innerHTML = '';
        ctrl.hidden = false;
        return;
      }
      ctrl.hidden = true;
      chip.innerHTML = `
        <div class="selected-product-info">
          <strong>${esc(selected.nombre)}</strong>
          <small><span class="codigo">${esc(selected.codigo)}</span>${selected.categoria_nombre ? ' · ' + esc(selected.categoria_nombre) : ''}</small>
        </div>
        <button type="button" class="selected-product-remove" aria-label="Cambiar producto">
          Cambiar <span aria-hidden="true">×</span>
        </button>
      `;
      chip.hidden = false;
      chip.querySelector('.selected-product-remove').onclick = () => clear({ focus: true });
    }

    function selectItem(item, { silent = false } = {}) {
      selected = item || null;
      input.value = '';
      hideList();
      renderSelected();
      if (!silent && selected) onSelect(selected);
    }

    function selectByCode(code, opts = {}) {
      const found = lista.find((p) => String(p.codigo) === String(code)) || null;
      selectItem(found, opts);
    }

    function clear({ focus = false, silent = false } = {}) {
      selected = null;
      input.value = '';
      hideList();
      renderSelected();
      if (!silent) onClear();
      if (focus) input.focus();
    }

    function filterItems(query) {
      const q = normalizar(query);
      if (!q) return lista.slice(0, 12);
      const terms = q.split(/\s+/).filter(Boolean);
      return lista
        .filter((p) => {
          const hay = normalizar(`${p.nombre || ''} ${p.codigo || ''} ${p.categoria_nombre || ''}`);
          return terms.every((t) => hay.includes(t));
        })
        .slice(0, 15);
    }

    function renderMatches() {
      currentMatches = filterItems(input.value);
      activeIndex = currentMatches.length ? 0 : -1;

      if (!currentMatches.length) {
        list.innerHTML = '<div class="live-search-empty">No se encontraron productos coincidentes.</div>';
        list.hidden = false;
        input.setAttribute('aria-expanded', 'true');
        return;
      }

      list.innerHTML = currentMatches
        .map(
          (p, idx) => `
          <button
            type="button"
            role="option"
            class="live-search-item"
            data-idx="${idx}"
            aria-selected="${idx === activeIndex ? 'true' : 'false'}"
          >
            <div class="live-search-item-main">
              <strong>${esc(p.nombre)}</strong>
              <span>${esc(p.codigo)}${p.categoria_nombre ? ' · ' + esc(p.categoria_nombre) : ''}</span>
            </div>
            <div class="live-search-item-meta">
              <span class="${p.requiere_serial ? 'badge' : 'badge warn'}">${p.requiere_serial ? 'Moto' : 'Accesorio'}</span>
            </div>
          </button>`
        )
        .join('');

      list.hidden = false;
      input.setAttribute('aria-expanded', 'true');

      list.querySelectorAll('.live-search-item').forEach((btn) => {
        btn.onmousedown = (e) => {
          e.preventDefault();
          const item = currentMatches[Number(btn.dataset.idx)];
          if (item) selectItem(item);
        };
      });
    }

    function updateHighlight() {
      list.querySelectorAll('.live-search-item').forEach((btn, idx) => {
        const isSel = idx === activeIndex;
        btn.setAttribute('aria-selected', isSel ? 'true' : 'false');
        if (isSel) btn.scrollIntoView({ block: 'nearest' });
      });
    }

    input.addEventListener('input', () => renderMatches());
    input.addEventListener('click', () => renderMatches());
    input.addEventListener('keydown', (e) => {
      if (list.hidden && e.key === 'ArrowDown') {
        e.preventDefault();
        renderMatches();
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (currentMatches.length) {
          activeIndex = (activeIndex + 1) % currentMatches.length;
          updateHighlight();
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (currentMatches.length) {
          activeIndex = (activeIndex - 1 + currentMatches.length) % currentMatches.length;
          updateHighlight();
        }
      } else if (e.key === 'Enter') {
        if (!list.hidden && activeIndex >= 0 && currentMatches[activeIndex]) {
          e.preventDefault();
          selectItem(currentMatches[activeIndex]);
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        hideList();
      }
    });

    const onOutsideClick = (e) => {
      if (!root.contains(e.target)) hideList();
    };
    document.addEventListener('mousedown', onOutsideClick);

    if (selectedCode) {
      selectByCode(selectedCode, { silent: true });
    } else {
      renderSelected();
    }

    return {
      getSelected: () => selected,
      getValue: () => (selected ? String(selected.codigo) : ''),
      setItems: (newItems) => {
        lista = Array.isArray(newItems) ? [...newItems] : [];
      },
      selectByCode,
      clear,
      focus: () => input.focus(),
      destroy: () => document.removeEventListener('mousedown', onOutsideClick)
    };
  }

  return { mount };
})();
