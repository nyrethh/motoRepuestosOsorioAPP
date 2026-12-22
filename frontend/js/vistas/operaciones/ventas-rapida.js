/* Submódulo de Ventas: Venta rápida (Repuestos / Servicio sin inventario) */
globalThis.VentasRapida = (function () {
  async function abrirModal(ubicacionesParam = null) {
    const [ubicRes, tasasRes] = await Promise.all([
      ubicacionesParam ? Promise.resolve({ data: ubicacionesParam }) : ErpApi.get('/ubicaciones'),
      ErpApi.get('/cxc/ultima-tasa', { silent403: true }).catch(() => ({ data: {} }))
    ]);

    const ubicaciones = ubicRes.data || [];
    const ultimasTasas = tasasRes.data || {};
    const ubicFija = S?.user?.fk_ubicacion || null;
    const ubicInicial = ubicFija || ubicaciones[0]?.id_ubicacion || '';

    openModal(
      `
      <h2>Venta rápida (Repuestos / Servicio)</h2>
      <p>Registra el cobro en 1 paso sin tocar inventario. El monto suma al instante en Caja y Reportes.</p>

      <form id="form-venta-rapida" class="modal-form">
        <label>Sucursal
          <select id="vr-ubicacion" ${ubicFija ? 'disabled' : 'required'}>
            ${ubicaciones
              .map(
                (u) =>
                  `<option value="${esc(u.id_ubicacion)}" ${u.id_ubicacion === ubicInicial ? 'selected' : ''}>${esc(u.nombre)}</option>`
              )
              .join('')}
          </select>
        </label>

        <div class="form-grid" style="gap:10px">
          <label>Moneda de cobro
            <select id="vr-moneda">
              ${ErpMoneda.opcionesMonedaHtml('USD')}
            </select>
          </label>
          <label id="vr-tasa-wrap" hidden>Unidades por 1 USD
            <input type="text" id="vr-tasa" value="1" inputmode="decimal" autocomplete="off">
          </label>
        </div>

        <div class="form-grid" style="gap:10px">
          <label>Método de pago
            <select id="vr-metodo">
              ${ErpMoneda.opcionesMetodoHtml('efectivo')}
            </select>
          </label>
          <label><span id="vr-monto-lbl">Monto cobrado (USD)</span>
            <input type="text" id="vr-monto" required inputmode="decimal" autocomplete="off">
          </label>
        </div>

        <div class="conversion-box" id="vr-equiv-box" hidden></div>
        <div id="vr-tasa-alert" hidden></div>

        <label id="vr-ref-wrap" hidden>Referencia bancaria (obligatoria en electrónicos)
          <input type="text" id="vr-ref" maxlength="80">
        </label>

        <label>Detalle / Nota (opcional)
          <input type="text" id="vr-concepto" maxlength="200">
        </label>

        <div class="error" id="vr-err" role="alert"></div>

        <div class="form-footer">
          <button type="button" class="button secondary" onclick="closeModal()">Cancelar</button>
          <button type="submit" class="button" id="btn-save-vr">Registrar cobro</button>
        </div>
      </form>
    `,
      { maxWidth: '480px' }
    );

    const selUbi = $('#vr-ubicacion');
    const selMon = $('#vr-moneda');
    const tasaWrap = $('#vr-tasa-wrap');
    const inpTasa = $('#vr-tasa');
    const selMet = $('#vr-metodo');
    const lblMonto = $('#vr-monto-lbl');
    const inpMonto = $('#vr-monto');
    const equivBox = $('#vr-equiv-box');
    const refWrap = $('#vr-ref-wrap');
    const inpRef = $('#vr-ref');
    const inpConcepto = $('#vr-concepto');
    const errBox = $('#vr-err');

    vincularInputNumerico(inpTasa);
    vincularInputNumerico(inpMonto);

    const refrescar = () => {
      const m = selMon.value;
      const esUsd = m === 'USD';
      tasaWrap.hidden = esUsd;
      lblMonto.textContent = `Monto cobrado (${m})`;

      const metodo = selMet.value;
      const esElectronico = metodo !== 'efectivo' && metodo !== 'otro';
      refWrap.hidden = !esElectronico;
      inpRef.required = esElectronico;

      const tasa = esUsd ? 1 : parseNumero(inpTasa.value);
      const monto = parseNumero(inpMonto.value);
      ErpAlert.mostrarAlertaTasa($('#vr-tasa-alert'), m, tasa, ErpMoneda.tasaSugerida(m, ultimasTasas));

      if (!esUsd && monto > 0 && tasa > 0) {
        const usd = ErpMoneda.aBase(monto, m, tasa);
        equivBox.innerHTML = `<span>Equivalente registrado en USD</span><strong>${money(usd, 'USD')}</strong>`;
        equivBox.hidden = false;
      } else {
        equivBox.hidden = true;
      }
    };

    selMon.onchange = () => {
      const m = selMon.value;
      if (m === 'USD') {
        inpTasa.value = '1';
      } else {
        const sug = ErpMoneda.tasaSugerida(m, ultimasTasas);
        inpTasa.value = sug ? formatearNumeroInput(sug) : '';
      }
      refrescar();
    };
    selMet.onchange = refrescar;
    inpTasa.oninput = refrescar;
    inpMonto.oninput = refrescar;
    refrescar();
    setTimeout(() => inpMonto.focus(), 60);

    $('#form-venta-rapida').onsubmit = async (e) => {
      e.preventDefault();
      errBox.style.display = 'none';
      const m = selMon.value;
      const tasa = m === 'USD' ? 1 : parseNumero(inpTasa.value);
      const monto = parseNumero(inpMonto.value);

      if (!Number.isFinite(monto) || monto <= 0) {
        errBox.textContent = 'Ingresa un monto válido mayor a 0.';
        errBox.style.display = 'block';
        return;
      }
      if (m !== 'USD' && (!Number.isFinite(tasa) || tasa <= 0)) {
        errBox.textContent = `Ingresa la tasa de cambio (${m} por 1 USD).`;
        errBox.style.display = 'block';
        return;
      }

      const btn = $('#btn-save-vr');
      btn.disabled = true;
      try {
        const res = await ErpApi.post('/ventas/rapida', {
          fk_ubicacion_origen: ubicFija || selUbi.value,
          moneda: m,
          metodo_pago: selMet.value,
          monto_recibido: monto,
          tasa_cambio: tasa,
          referencia: inpRef.value.trim() || null,
          concepto: inpConcepto.value.trim() || null
        });
        closeModal();
        toast(`Venta ${res.data?.numero_venta || ''} registrada en Caja.`);
        await renderCurrentPage();
      } catch (err) {
        errBox.textContent = err.message;
        errBox.style.display = 'block';
      } finally {
        btn.disabled = false;
      }
    };
  }

  return { abrirModal };
})();
