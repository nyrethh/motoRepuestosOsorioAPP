/* Modal reutilizable para registro de abonos/pagos multimoneda (CxC y CxP) — Base USD */
globalThis.ModalPagoMulti = (function () {
  async function abrir({ tipo, idObjetivo, titulo, saldoBase, monedaPactada = 'USD', tasaPactada = 1 }) {
    const tasasRes = await ErpApi.get(tipo === 'cxc' ? '/cxc/ultima-tasa' : '/cxp/ultima-tasa').catch(() => ({
      data: {}
    }));
    const ultimasTasas = tasasRes.data || {};
    const monInicial = String(monedaPactada || 'USD').toUpperCase();
    const tasaInicial = monInicial === 'USD' ? 1 : Number(tasaPactada || 0) > 0 ? Number(tasaPactada) : Number(ErpMoneda.tasaSugerida(monInicial, ultimasTasas) || 0);
    const notaPactadaHtml =
      monInicial !== 'USD' && Number(tasaPactada) > 0
        ? `<p class="caption" style="margin-top:-6px">Deuda pactada originalmente en <strong>${esc(monInicial)}</strong> (Tasa ${formatearNumeroInput(Number(tasaPactada))}). Puedes mantener esta tasa o modificarla.</p>`
        : '';

    openModal(
      `
      <h2>${esc(titulo)}</h2>
      <p id="pm-saldo-sub">Saldo pendiente actual: <strong>${money(saldoBase, 'USD')}</strong></p>
      ${notaPactadaHtml}

      <form id="form-pago-multi" class="modal-form">
        <div class="form-grid">
          <label>Moneda del pago
            <select name="moneda" id="pm-moneda">
              ${ErpMoneda.opcionesMonedaHtml(monInicial)}
            </select>
          </label>
          <label>Método de pago
            <select name="metodo_pago" id="pm-metodo">
              ${ErpMoneda.opcionesMetodoHtml('efectivo')}
            </select>
          </label>
        </div>

        <div class="form-grid">
          <label id="pm-tasa-wrap" ${monInicial === 'USD' ? 'hidden' : ''}>Unidades por 1 USD
            <input type="text" name="tasa_cambio" id="pm-tasa" value="${monInicial === 'USD' ? '1' : tasaInicial > 0 ? formatearNumeroInput(tasaInicial) : ''}" inputmode="decimal" autocomplete="off">
          </label>
          <div>
            <div class="field-header-row" style="margin-bottom:6px">
              <label for="pm-monto" style="margin:0"><span id="pm-monto-lbl">Monto recibido (USD)</span></label>
              <button type="button" class="inline-link" id="pm-btn-llenar-total" style="font-size:12px"></button>
            </div>
            <input type="text" name="monto_recibido" id="pm-monto" inputmode="decimal" autocomplete="off" required>
          </div>
        </div>

        <div class="conversion-box" id="pm-equiv">
          <span>Equivalente en USD</span>
          <strong>USD 0,00</strong>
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
    const saldoSub = $('#pm-saldo-sub');
    const btnLlenarTotal = $('#pm-btn-llenar-total');

    vincularInputNumerico(inpTasa);
    vincularInputNumerico(inpMonto);

    const actualizarEquiv = () => {
      const m = selMoneda.value;
      const esUsd = m === 'USD';
      tasaWrap.hidden = esUsd;
      lblMonto.textContent = `Monto recibido (${m})`;
      const tasa = esUsd ? 1 : parseNumero(inpTasa.value);
      const tasaValida = Number.isFinite(tasa) && tasa > 0;
      const ultimaRef = ErpMoneda.tasaSugerida(m, ultimasTasas);
      ErpAlert.mostrarAlertaTasa(tasaAlertBox, m, tasa, ultimaRef);

      if (!esUsd && !tasaValida) {
        saldoSub.innerHTML = `Saldo pendiente actual: <strong>${money(saldoBase, 'USD')}</strong>`;
        btnLlenarTotal.hidden = true;
        equivBox.innerHTML = `<span>Ingresa unidades de ${esc(m)} por 1 USD</span><strong>—</strong>`;
        return;
      }

      const saldoConv = ErpMoneda.desdeBase(saldoBase, m, tasa);
      saldoSub.innerHTML = esUsd
        ? `Saldo pendiente actual: <strong>${money(saldoBase, 'USD')}</strong>`
        : `Saldo pendiente actual: <strong>${money(saldoBase, 'USD')}</strong> · <strong>${money(saldoConv, m)}</strong>`;
      btnLlenarTotal.hidden = false;
      btnLlenarTotal.textContent = `Pagar total (${money(saldoConv, m)})`;

      const montoIngresado = parseNumero(inpMonto.value);
      const base = ErpMoneda.aBase(montoIngresado, m, tasa);
      const alerta = base > saldoBase + 0.01 ? '<span class="badge-err">Supera el saldo</span>' : '';
      equivBox.innerHTML = `<span>Equivalente en USD ${alerta}</span><strong>${money(base, 'USD')}</strong>`;
    };

    btnLlenarTotal.onclick = () => {
      const m = selMoneda.value;
      const tasa = m === 'USD' ? 1 : parseNumero(inpTasa.value);
      if (m !== 'USD' && (!Number.isFinite(tasa) || tasa <= 0)) return;
      const totalConv = ErpMoneda.desdeBase(saldoBase, m, tasa);
      inpMonto.value = formatearNumeroInput(totalConv, { siempreDecimales: true });
      actualizarEquiv();
    };

    selMoneda.onchange = () => {
      const m = selMoneda.value;
      const sug =
        m === monInicial && Number(tasaPactada) > 0
          ? Number(tasaPactada)
          : ErpMoneda.tasaSugerida(m, ultimasTasas);
      inpTasa.value = m === 'USD' ? '1' : sug ? formatearNumeroInput(sug) : '';
      inpMonto.value = '';
      actualizarEquiv();
      if (m !== 'USD' && !sug) inpTasa.focus();
      else inpMonto.focus();
    };
    inpMonto.oninput = actualizarEquiv;
    inpTasa.oninput = actualizarEquiv;
    actualizarEquiv();
    setTimeout(() => inpMonto.focus(), 60);

    $('#form-pago-multi').onsubmit = async (e) => {
      e.preventDefault();
      const errBox = $('#pm-error');
      errBox.style.display = 'none';
      const fd = new FormData(e.target);
      const moneda = fd.get('moneda');
      const tasa = moneda === 'USD' ? 1 : parseNumero(inpTasa.value);
      const montoRecibido = parseNumero(inpMonto.value);
      if (!Number.isFinite(tasa) || tasa <= 0) {
        errBox.textContent = `Ingresa la tasa de cambio (unidades de ${moneda} por 1 USD).`;
        errBox.style.display = 'block';
        return;
      }
      if (!Number.isFinite(montoRecibido) || montoRecibido <= 0) {
        errBox.textContent = 'Ingresa un monto recibido mayor a 0.';
        errBox.style.display = 'block';
        return;
      }
      const checkTasa = ErpAlert.evaluarTasaAtipica(moneda, tasa, ErpMoneda.tasaSugerida(moneda, ultimasTasas));
      if (checkTasa.atipica) {
        const okTasa = await ErpAlert.confirmar({
          titulo: checkTasa.titulo,
          mensaje: checkTasa.mensaje,
          textoConfirmar: 'Sí, usar esta tasa',
          peligro: false
        });
        if (!okTasa) return;
      }
      const body = {
        moneda,
        metodo_pago: fd.get('metodo_pago'),
        monto_recibido: montoRecibido,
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
