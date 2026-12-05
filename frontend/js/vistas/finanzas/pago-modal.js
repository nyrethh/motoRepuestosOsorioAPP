/* Modal reutilizable para registro de abonos/pagos multimoneda (CxC y CxP) — Base USD */
globalThis.ModalPagoMulti = (function () {
  async function abrir({ tipo, idObjetivo, titulo, saldoBase }) {
    const tasasRes = await ErpApi.get(tipo === 'cxc' ? '/cxc/ultima-tasa' : '/cxp/ultima-tasa').catch(() => ({
      data: {}
    }));
    const ultimasTasas = tasasRes.data || {};
    let montoManual = false;

    openModal(
      `
      <h2>${esc(titulo)}</h2>
      <p>Saldo pendiente actual: <strong>${money(saldoBase, 'USD')}</strong></p>

      <form id="form-pago-multi" class="modal-form">
        <div class="form-grid">
          <label>Moneda del pago
            <select name="moneda" id="pm-moneda">
              ${ErpMoneda.opcionesMonedaHtml('USD')}
            </select>
          </label>
          <label>Método de pago
            <select name="metodo_pago" id="pm-metodo">
              ${ErpMoneda.opcionesMetodoHtml('efectivo')}
            </select>
          </label>
        </div>

        <div class="form-grid">
          <label id="pm-tasa-wrap" hidden>Unidades por 1 USD
            <input type="number" step="0.01" min="0.01" name="tasa_cambio" id="pm-tasa" value="1.00" inputmode="decimal">
          </label>
          <label><span id="pm-monto-lbl">Monto recibido (USD)</span>
            <input type="number" step="0.01" min="0.01" name="monto_recibido" id="pm-monto" value="${Number(saldoBase).toFixed(2)}" inputmode="decimal" required>
          </label>
        </div>

        <div class="conversion-box" id="pm-equiv">
          <span>Equivalente en USD</span>
          <strong>${money(saldoBase, 'USD')}</strong>
        </div>
        <div id="pm-tasa-alert" hidden></div>

        <div class="form-grid">
          <label>Referencia (obligatoria en electrónicos)
            <input type="text" name="referencia" id="pm-ref" maxlength="100">
          </label>
          <label>Titular origen (opcional)
            <input type="text" name="titular_origen" maxlength="100">
          </label>
        </div>

        <label>Notas (opcional)
          <input type="text" name="notas" maxlength="255">
        </label>

        <div class="error" id="pm-error" role="alert"></div>

        <div class="form-footer pos-footer">
          <button type="button" class="button secondary" onclick="closeModal()">Cancelar</button>
          <button type="submit" class="button" id="btn-save-pago">Registrar pago</button>
        </div>
      </form>
    `,
      { maxWidth: '560px' }
    );

    const selMoneda = $('#pm-moneda');
    const inpMonto = $('#pm-monto');
    const lblMonto = $('#pm-monto-lbl');
    const inpTasa = $('#pm-tasa');
    const tasaWrap = $('#pm-tasa-wrap');
    const equivBox = $('#pm-equiv');
    const tasaAlertBox = $('#pm-tasa-alert');

    const actualizarEquiv = () => {
      const m = selMoneda.value;
      const esUsd = m === 'USD';
      tasaWrap.hidden = esUsd;
      lblMonto.textContent = `Monto recibido (${m})`;
      const tasa = esUsd ? 1 : Number(inpTasa.value || 0);
      const tasaValida = Number.isFinite(tasa) && tasa > 0;
      const ultimaRef = ErpMoneda.tasaSugerida(m, ultimasTasas);
      ErpAlert.mostrarAlertaTasa(tasaAlertBox, m, tasa, ultimaRef);

      if (!esUsd && !tasaValida) {
        equivBox.innerHTML = `<span>Ingresa unidades de ${esc(m)} por 1 USD</span><strong>—</strong>`;
        return;
      }

      if (!montoManual && tasaValida) {
        inpMonto.value = ErpMoneda.desdeBase(saldoBase, m, tasa).toFixed(2);
      }

      const base = ErpMoneda.aBase(Number(inpMonto.value || 0), m, tasa);
      const alerta = base > saldoBase + 0.01 ? '<span class="badge-err">Supera el saldo</span>' : '';
      equivBox.innerHTML = `<span>Equivalente en USD ${alerta}</span><strong>${money(base, 'USD')}</strong>`;
    };

    selMoneda.onchange = () => {
      const m = selMoneda.value;
      const sug = ErpMoneda.tasaSugerida(m, ultimasTasas);
      inpTasa.value = m === 'USD' ? '1.00' : sug ? sug.toFixed(2) : '';
      montoManual = false;
      actualizarEquiv();
      if (m !== 'USD' && !sug) inpTasa.focus();
    };
    inpMonto.oninput = () => {
      montoManual = true;
      actualizarEquiv();
    };
    inpTasa.oninput = () => {
      montoManual = false;
      actualizarEquiv();
    };
    actualizarEquiv();

    $('#form-pago-multi').onsubmit = async (e) => {
      e.preventDefault();
      const errBox = $('#pm-error');
      errBox.style.display = 'none';
      const fd = new FormData(e.target);
      const moneda = fd.get('moneda');
      const tasa = moneda === 'USD' ? 1 : Number(fd.get('tasa_cambio'));
      if (!Number.isFinite(tasa) || tasa <= 0) {
        errBox.textContent = `Ingresa la tasa de cambio (unidades de ${moneda} por 1 USD).`;
        errBox.style.display = 'block';
        return;
      }
      const checkTasa = ErpAlert.evaluarTasaAtipica(moneda, tasa, ErpMoneda.tasaSugerida(moneda, ultimasTasas));
      if (checkTasa.atipica && !confirm(`${checkTasa.titulo}\n\n${checkTasa.mensaje}\n\n¿Deseas continuar con esta tasa?`)) {
        return;
      }
      const body = {
        moneda,
        metodo_pago: fd.get('metodo_pago'),
        monto_recibido: Number(fd.get('monto_recibido')),
        tasa_cambio: tasa,
        referencia: String(fd.get('referencia') || '').trim() || null,
        titular_origen: String(fd.get('titular_origen') || '').trim() || null,
        notas: String(fd.get('notas') || '').trim() || null
      };

      const btn = $('#btn-save-pago');
      btn.disabled = true;
      try {
        const url = tipo === 'cxc' ? `/cxc/${idObjetivo}/pagos` : `/cxp/${idObjetivo}/pagos`;
        await ErpApi.post(url, body);
        closeModal();
        toast('Pago registrado correctamente.');
        await renderCurrentPage();
      } catch (err) {
        errBox.textContent = err.message;
        errBox.style.display = 'block';
      } finally {
        btn.disabled = false;
      }
    };
  }

  return { abrir };
})();
