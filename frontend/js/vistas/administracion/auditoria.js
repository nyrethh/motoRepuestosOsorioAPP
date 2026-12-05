/* Vista modular: Auditoría del sistema (módulo Administración) */
globalThis.VistaAuditoria = (function () {
  let debounceTimer = null;

  async function render(main) {
    const html = await loadView('/views/administracion/auditoria.html');
    main.innerHTML = html;

    const pagState = { page: 1, limit: 25 };
    let registrosActuales = [];
    const pagWrap = $('#aud-pag', main);

    const pintar = (lista) => {
      registrosActuales = lista;
      const tb = $('#tbody-aud', main);
      if (!tb) return;
      tb.innerHTML =
        lista
          .map(
            (a) => `
          <tr>
            <td data-label="Fecha">${date(a.fecha_hora)}</td>
            <td data-label="Tabla"><strong>${esc(a.tabla_afectada)}</strong> #${a.id_registro_afectado}</td>
            <td data-label="Operación"><span class="${a.operacion === 'INSERT' ? 'badge-ok' : a.operacion === 'UPDATE' ? 'badge-warn' : 'badge-err'}">${esc(a.operacion)}</span></td>
            <td data-label="Usuario">${esc(a.usuario_login || 'Sistema')}</td>
            <td data-label="IP">${esc(a.ip_origen || '—')}</td>
            <td data-label="Detalle"><button type="button" class="button secondary small" data-ver-aud="${a.id_auditoria}">Ver JSON</button></td>
          </tr>`
          )
          .join('') || '<tr><td colspan="6" class="empty">Sin registros de auditoría.</td></tr>';

      tb.querySelectorAll('[data-ver-aud]').forEach((b) => {
        b.onclick = () => {
          const item = lista.find((x) => String(x.id_auditoria) === String(b.dataset.verAud));
          if (!item) return;
          openModal(
            `
            <h2>Auditoría #${item.id_auditoria} · ${esc(item.tabla_afectada)}</h2>
            <p>${date(item.fecha_hora)} · Operación: <strong>${esc(item.operacion)}</strong> · Usuario: <strong>${esc(item.usuario_nombre || item.usuario_login || 'Sistema')}</strong> · IP: ${esc(item.ip_origen || '—')}</p>
            ${item.datos_anteriores ? `<h3 style="font-size:13px;margin:0 0 6px">Datos anteriores</h3><pre class="json-box">${esc(JSON.stringify(item.datos_anteriores, null, 2))}</pre>` : ''}
            ${item.datos_nuevos ? `<h3 style="font-size:13px;margin:12px 0 6px">Datos nuevos</h3><pre class="json-box">${esc(JSON.stringify(item.datos_nuevos, null, 2))}</pre>` : ''}
            <div class="form-footer">
              <button type="button" class="button secondary" onclick="closeModal()">Cerrar</button>
            </div>
          `,
            { maxWidth: '680px' }
          );
        };
      });
    };

    const cargarFiltrado = async () => {
      const qs = new URLSearchParams({ page: String(pagState.page), limit: String(pagState.limit) });
      const tabla = $('#aud-tabla', main)?.value.trim();
      const op = $('#aud-op', main)?.value;
      if (tabla) qs.set('tabla', tabla);
      if (op) qs.set('operacion', op);
      try {
        const r = await ErpApi.get('/auditoria?' + qs.toString());
        pintar(r.data || []);
        ErpPaginacion.render(pagWrap, r.paginacion, ({ page, limit }) => {
          pagState.page = page;
          pagState.limit = limit;
          cargarFiltrado();
        });
      } catch (err) {
        toast(err.message, true);
      }
    };

    await cargarFiltrado();

    $('#aud-tabla', main).addEventListener('input', () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        pagState.page = 1;
        cargarFiltrado();
      }, 250);
    });
    $('#aud-op', main).addEventListener('change', () => {
      pagState.page = 1;
      cargarFiltrado();
    });

    $('#aud-csv', main).onclick = () =>
      exportCSV(
        'auditoria.csv',
        ['ID', 'Fecha', 'Tabla', 'ID Registro', 'Operación', 'Usuario', 'IP'],
        registrosActuales.map((a) => [
          a.id_auditoria,
          a.fecha_hora,
          a.tabla_afectada,
          a.id_registro_afectado,
          a.operacion,
          a.usuario_login || 'Sistema',
          a.ip_origen || ''
        ])
      );
  }

  return { render };
})();
