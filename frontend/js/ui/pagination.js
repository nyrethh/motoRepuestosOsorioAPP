/* Componente reutilizable de paginación numerada estilo Flowbite (móvil-first) */
globalThis.ErpPaginacion = (function () {
  function calcularPaginas(actual, total) {
    if (total <= 7) {
      return Array.from({ length: total }, (_, i) => i + 1);
    }
    const paginas = [1];
    const inicio = Math.max(2, actual - 1);
    const fin = Math.min(total - 1, actual + 1);

    if (inicio > 2) paginas.push('…');
    for (let p = inicio; p <= fin; p++) paginas.push(p);
    if (fin < total - 1) paginas.push('…');
    paginas.push(total);
    return paginas;
  }

  function render(container, paginacion, onChange) {
    if (!container) return;
    if (!paginacion || Number(paginacion.total || 0) === 0) {
      container.innerHTML = '';
      container.hidden = true;
      return;
    }

    const page = Number(paginacion.page || 1);
    const limit = Number(paginacion.limit || 25);
    const total = Number(paginacion.total || 0);
    const totalPages = Math.max(1, Number(paginacion.total_pages || Math.ceil(total / limit)));
    const desde = (page - 1) * limit + 1;
    const hasta = Math.min(page * limit, total);
    const items = calcularPaginas(page, totalPages);

    const numsHtml = items
      .map((item) => {
        if (item === '…') {
          return `<li><span class="erp-pag-ellipsis" aria-hidden="true">…</span></li>`;
        }
        const activo = item === page;
        return `<li>
          <button type="button" class="erp-pag-btn erp-pag-num ${activo ? 'active' : ''}" ${activo ? 'aria-current="page"' : ''} data-pag-go="${item}">${item}</button>
        </li>`;
      })
      .join('');

    container.hidden = false;
    container.innerHTML = `
      <nav aria-label="Navegación de páginas" class="erp-pag-bar">
        <span class="erp-pag-info">Mostrando <strong>${desde}–${hasta}</strong> de <strong>${num(total)}</strong></span>
        <div class="erp-pag-controls">
          <ul class="erp-pag-list">
            <li>
              <button type="button" class="erp-pag-btn erp-pag-edge-start" data-pag-prev ${page <= 1 ? 'disabled' : ''}>Anterior</button>
            </li>
            ${numsHtml}
            <li>
              <button type="button" class="erp-pag-btn erp-pag-edge-end" data-pag-next ${page >= totalPages ? 'disabled' : ''}>Siguiente</button>
            </li>
          </ul>
          <select class="erp-pag-limit" aria-label="Registros por página">
            <option value="10" ${limit === 10 ? 'selected' : ''}>10 por pág.</option>
            <option value="25" ${limit === 25 ? 'selected' : ''}>25 por pág.</option>
            <option value="50" ${limit === 50 ? 'selected' : ''}>50 por pág.</option>
            <option value="100" ${limit === 100 ? 'selected' : ''}>100 por pág.</option>
          </select>
        </div>
      </nav>
    `;

    const btnPrev = container.querySelector('[data-pag-prev]');
    const btnNext = container.querySelector('[data-pag-next]');
    const selLimit = container.querySelector('.erp-pag-limit');

    if (btnPrev) {
      btnPrev.onclick = () => {
        if (page > 1) onChange({ page: page - 1, limit });
      };
    }
    if (btnNext) {
      btnNext.onclick = () => {
        if (page < totalPages) onChange({ page: page + 1, limit });
      };
    }
    container.querySelectorAll('[data-pag-go]').forEach((btn) => {
      btn.onclick = () => {
        const target = Number(btn.dataset.pagGo);
        if (target && target !== page) onChange({ page: target, limit });
      };
    });
    if (selLimit) {
      selLimit.onchange = () => {
        onChange({ page: 1, limit: Number(selLimit.value) || 25 });
      };
    }
  }

  /**
   * Pagina un arreglo ya cargado en memoria (ideal para catálogos, directorios y tablas moderadas).
   * Mantiene el estado `{ page, limit }` sincronizado y re-ejecuta `renderSlice(slice)` al navegar.
   */
  function crearPaginadorLocal(container, renderSlice, { limit = 10 } = {}) {
    let estado = { page: 1, limit };
    let fuente = [];

    const aplicar = () => {
      const total = fuente.length;
      const totalPages = Math.max(1, Math.ceil(total / estado.limit));
      if (estado.page > totalPages) estado.page = totalPages;
      if (estado.page < 1) estado.page = 1;
      const inicio = (estado.page - 1) * estado.limit;
      const slice = fuente.slice(inicio, inicio + estado.limit);
      renderSlice(slice, fuente);
      render(
        container,
        { page: estado.page, limit: estado.limit, total, total_pages: totalPages },
        ({ page, limit: nuevoLimit }) => {
          estado.page = page;
          estado.limit = nuevoLimit;
          aplicar();
        }
      );
    };

    return {
      setLista(nuevaLista, resetPage = true) {
        fuente = Array.isArray(nuevaLista) ? nuevaLista : [];
        if (resetPage) estado.page = 1;
        aplicar();
      },
      refrescar() {
        aplicar();
      }
    };
  }

  return { render, crearPaginadorLocal };
})();
