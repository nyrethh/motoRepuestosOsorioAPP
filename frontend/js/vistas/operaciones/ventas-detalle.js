/* Submódulo de Ventas: Detalle de venta y comprobantes */
globalThis.VentasDetalle = (function () {
  async function abrirModal(idVenta, tasaCopRef = 0) {
    const res = await ErpApi.get(`/ventas/${idVenta}`);
    const v = res.data;
    const equivCop = (usd) => {
      if (!(tasaCopRef > 0) || !(Number(usd) > 0)) return '';
      return ` <small style="color:var(--muted);font-weight:500">(≈ ${money(ErpMoneda.desdeBase(usd, 'COP', tasaCopRef), 'COP')})</small>`;
    };
    openModal(
      `
      <h2>Venta ${esc(v.numero_venta)}</h2>
      <p>Factura <strong>${esc(v.numero_factura || '—')}</strong> · ${date(v.fecha)}</p>

      <div class="detail-meta" style="margin-top:0;margin-bottom:16px">
        <div><small>Sede</small><strong>${esc(v.ubicacion_nombre)}</strong></div>
        <div><small>Cliente</small><strong>${esc(v.cliente_nombre || 'Cliente general')}</strong></div>
        <div><small>Tipo de pago</small><strong>${v.tipo_pago === 'credito' ? 'Crédito (CxC)' : 'Contado'}</strong></div>
      </div>

      <h3 style="font-size:14px;margin:0 0 8px">Productos vendidos</h3>
      <div class="table-wrap">
        <table data-mobile-ready>
          <thead><tr><th>Producto</th><th>Serial</th><th>Cant.</th><th>P. Unit.</th><th>Subtotal</th></tr></thead>
          <tbody>
            ${(v.detalles || [])
              .map(
                (d) => `
              <tr>
                <td data-label="Producto"><strong>${esc(d.producto_nombre)}</strong><small>${esc([d.cilindrada, d.color, d.anio_modelo].filter(Boolean).join(' · '))}</small></td>
                <td data-label="Serial" class="codigo">${esc(d.serial || '—')}</td>
                <td data-label="Cant.">${num(d.cantidad)}</td>
                <td data-label="P. Unit.">${money(d.precio_unitario_base, v.moneda_base)}</td>
                <td data-label="Subtotal"><strong>${money(d.subtotal_base, v.moneda_base)}</strong></td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>

      <div class="detail-totals" style="margin-top:14px">
        <div><span>Subtotal</span><strong>${money(v.subtotal, v.moneda_base)}</strong></div>
        <div><span>Descuento</span><span>− ${money(v.descuento, v.moneda_base)}</span></div>
        <div><span>Impuesto</span><span>+ ${money(v.impuesto, v.moneda_base)}</span></div>
        <div class="detail-balance"><strong>Total</strong><strong>${money(v.total_base, v.moneda_base)}${equivCop(v.total_base)}</strong></div>
        <div><span>Saldo pendiente</span><strong>${money(v.saldo_base, v.moneda_base)}${equivCop(v.saldo_base)}</strong></div>
      </div>

      ${
        (v.pagos || []).length
          ? `
        <h3 style="font-size:14px;margin:18px 0 8px">Pagos aplicados</h3>
        <div class="payment-list">
          ${v.pagos
            .map(
              (p) => `
            <div class="payment-item">
              <strong>${money(p.monto_recibido, p.moneda)}</strong> (${esc(p.metodo_pago)}) · Base: <strong>${money(p.monto_base, v.moneda_base)}</strong>
              <div class="caption">${date(p.fecha_pago)} · Tasa: ${Number(p.tasa_cambio).toFixed(2)}${p.referencia ? ' · Ref: ' + esc(p.referencia) : ''}</div>
            </div>`
            )
            .join('')}
        </div>`
          : ''
      }

      <div class="form-footer" style="flex-wrap:wrap;gap:8px;justify-content:space-between">
        <div class="icon-action-group">
          <button type="button" class="icon-action-btn" id="btn-venta-print" title="Imprimir comprobante">${ErpIcon('printer', 17)}<span>Imprimir</span></button>
          <button type="button" class="icon-action-btn" id="btn-venta-pdf" title="Compartir o descargar PDF">${ErpIcon('share', 17)}<span>PDF</span></button>
          <button type="button" class="icon-action-btn wa" id="btn-venta-wa" title="Enviar por WhatsApp">${ErpIcon('whatsapp', 17)}<span>WhatsApp</span></button>
        </div>
        <button type="button" class="button secondary" onclick="closeModal()">Cerrar</button>
      </div>
    `,
      { maxWidth: '680px' }
    );

    $('#btn-venta-print').onclick = () => ErpComprobantes.imprimirVenta(v);
    $('#btn-venta-pdf').onclick = () => ErpComprobantes.compartirPdfVenta(v);
    $('#btn-venta-wa').onclick = () => ErpComprobantes.whatsappVenta(v);
  }

  return { abrirModal };
})();
