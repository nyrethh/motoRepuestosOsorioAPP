/* Vista modular: Configuración general (módulo Administración) */
globalThis.VistaConfiguracion = (function () {
  async function render(main) {
    const html = await loadView('/views/administracion/configuracion.html');
    main.innerHTML = html;

    const res = await ErpApi.get('/configuracion');
    const cfg = res.data || {};
    $('#cfg-empresa', main).value = cfg.empresa || 'Moto Repuestos Osorio';

    $('#form-cfg', main).onsubmit = async (e) => {
      e.preventDefault();
      const errBox = $('#cfg-err', main);
      errBox.style.display = 'none';
      const fd = new FormData(e.target);
      const btn = $('#btn-save-cfg', main);
      btn.disabled = true;
      try {
        const saved = await ErpApi.put('/configuracion', {
          empresa: String(fd.get('empresa') || '').trim()
        });
        if (saved?.data) ErpMoneda.actualizarLocal(saved.data);
        toast('Configuración guardada correctamente.');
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
