/* Vista modular: Manual de usuario y preguntas frecuentes (FAQ) */
globalThis.VistaAyuda = (function () {
  const CATEGORIAS = [
    { id: '', label: 'Todas' },
    { id: 'ventas', label: 'Ventas y Repuestos' },
    { id: 'caja', label: 'Caja y tesorería' },
    { id: 'inventario', label: 'Inventario y Motos' },
    { id: 'creditos', label: 'Créditos (CxC / CxP)' },
    { id: 'admin', label: 'Administración' }
  ];

  const FAQS = [
    {
      cat: 'ventas',
      catLabel: 'Ventas y Repuestos',
      titulo: '¿Cómo registro una venta rápida de repuestos o servicios (sin inventario)?',
      resumen:
        'Para vender repuestos genéricos o servicios sin llevar control de existencias, utiliza el botón Venta rápida (Repuestos) en el módulo de Ventas.',
      pasos: [
        'Ingresa a Ventas y pulsa el botón Venta rápida (Repuestos).',
        'Verifica la sucursal (a los vendedores ya les aparece fija la suya).',
        'Selecciona la moneda de cobro (USD, COP, VES o USDT), la tasa si no es USD y el método de pago.',
        'Escribe el monto cobrado y, si deseas, un detalle opcional (por ejemplo: aceite y bujía).',
        'Pulsa Registrar cobro. La venta queda facturada, no toca el inventario y el dinero entra automáticamente a Caja.'
      ],
      nota: 'No necesitas crear previamente un producto ni variantes para usar Venta rápida; el sistema gestiona el ítem genérico de servicio automáticamente.',
      ruta: 'ventas',
      rutaLabel: 'Ir a Ventas'
    },
    {
      cat: 'ventas',
      catLabel: 'Ventas y Repuestos',
      titulo: '¿Cuándo uso "Venta rápida" y cuándo uso "Nueva venta (Motos / POS)"?',
      resumen:
        'Ambas registran ventas reales y suman a Caja y Reportes, pero cada una está optimizada para un tipo de operación.',
      pasos: [
        'Usa Venta rápida (Repuestos) para cobros de contado de repuestos, accesorios genéricos o servicios que no llevan control de inventario.',
        'Usa + Nueva venta (Motos / POS) para vender motos con serial único, productos con control de stock, ventas con varios ítems, descuentos/impuestos o ventas a crédito asociadas a un cliente.'
      ],
      ruta: 'ventas',
      rutaLabel: 'Ir a Ventas'
    },
    {
      cat: 'ventas',
      catLabel: 'Ventas y Repuestos',
      titulo: '¿Cómo cobro en dólares (USD), pesos (COP) o bolívares (VES)?',
      resumen:
        'La moneda base contable del sistema es USD, pero puedes cobrar y pagar en USD, COP, VES o USDT con conversión automática.',
      pasos: [
        'Selecciona la moneda en la que paga el cliente.',
        'Si eliges COP, VES o USDT, verifica la tasa ("Unidades por 1 USD"). El sistema sugiere la última tasa registrada.',
        'Escribe el monto entregado; verás el equivalente en USD y, si es efectivo, el vuelto automáticamente.',
        'Si el método es electrónico (Pago Móvil, Transferencia, Zelle o Punto), ingresa la referencia bancaria.'
      ],
      nota: 'El saldo en Caja se guarda en la moneda exacta en la que recibiste el dinero (si cobraste en COP, suma en COP; si cobraste en USD, suma en USD).'
    },
    {
      cat: 'ventas',
      catLabel: 'Ventas y Repuestos',
      titulo: '¿Cómo imprimo o envío por WhatsApp una factura o comprobante con QR?',
      resumen:
        'Cada venta, recibo de abono, traslado o movimiento de caja genera un comprobante corporativo con código QR propio.',
      pasos: [
        'En la tabla de Ventas (o en Caja / CxC / Traslados), pulsa el ícono de ojo (Ver) o los íconos de acción de la fila.',
        'Usa Imprimir para sacar el comprobante directo o guardarlo como PDF.',
        'Usa el ícono Compartir para generar el archivo PDF (en móvil abre el menú nativo para enviarlo directo por WhatsApp).',
        'Usa el ícono de WhatsApp para enviar el resumen del comprobante al cliente. Si el número no tiene código de país (+58, +57, etc.), el sistema te permite elegir el país o seleccionar el contacto.'
      ]
    },
    {
      cat: 'ventas',
      catLabel: 'Ventas y Repuestos',
      titulo: '¿Qué pasa cuando anulo una venta o una orden de compra?',
      resumen:
        'Al pulsar el ícono rojo de Anular, el sistema solicita confirmación antes de cambiar el estado del documento a Anulada.',
      pasos: [
        'La venta (y su factura) o la compra queda marcada como Anulada en el historial y registrada en Auditoría.',
        'Los cobros o pagos de ventas/movimientos de caja anulados dejan de sumar en reportes activos y saldos.',
        'Importante: el historial de inventario (Kardex) es inmutable por seguridad, por lo que anular una venta o compra no modifica automáticamente el stock físico; si requieres reponer o ajustar inventario, hazlo mediante el movimiento correspondiente.'
      ]
    },
    {
      cat: 'caja',
      catLabel: 'Caja y tesorería',
      titulo: '¿Cómo entra el dinero a Caja y tesorería? ¿Debo registrarlo dos veces?',
      resumen:
        'No. Nunca debes registrar una venta dos veces. Todo cobro hecho en Ventas o en Cuentas por cobrar entra automáticamente a Caja.',
      pasos: [
        'Cada Venta rápida de repuestos, venta de moto al contado o abono en CxC suma al instante en la caja de la sucursal donde se realizó.',
        'En Caja y tesorería solo registras movimientos de tesorería: gastos de caja chica, retiros hacia Depósito Principal y fondos iniciales.'
      ],
      ruta: 'caja',
      rutaLabel: 'Ir a Caja y tesorería'
    },
    {
      cat: 'caja',
      catLabel: 'Caja y tesorería',
      titulo: '¿Cómo retiro el dinero de una sucursal hacia Depósito Principal (vaciando o dejando cupo)?',
      resumen:
        'Cuando la encargada recoge el dinero de una sucursal (por ejemplo, Sucursal 1), el traslado descuenta en esa sede y suma al instante en Depósito Principal.',
      pasos: [
        'Entra a Caja y tesorería y pulsa Retirar / Trasladar de esta sede en la tarjeta de la sucursal (o el botón superior Retirar dinero a Principal).',
        'Elige la sede de origen, la sede destino (por defecto Depósito Principal), la moneda y el método de pago.',
        'Usa los botones rápidos: "Vaciar todo" para llevar la caja a 0, o escribe un monto en "Dejar cupo" (por ejemplo 50 USD) y pulsa Aplicar para calcular el retiro exacto.',
        'Indica quién retiró el dinero y guarda. El saldo se actualiza de inmediato en ambas sedes y puedes compartir el comprobante.'
      ],
      ruta: 'caja',
      rutaLabel: 'Ir a Caja y tesorería'
    },
    {
      cat: 'caja',
      catLabel: 'Caja y tesorería',
      titulo: '¿Cómo registro un gasto de caja chica (por ejemplo: pago a proveedor o flete)?',
      resumen:
        'Los egresos de caja chica no requieren una sucursal destino y se descuentan directamente de la sede desde donde se pagó.',
      pasos: [
        'En Caja y tesorería, pulsa el botón − Registrar gasto / pago.',
        'Selecciona la sucursal desde donde sale el dinero y la categoría del gasto (Pago a proveedor, Flete / transporte, Gasto operativo, Personal, etc.).',
        'Elige moneda, método de pago, monto y escribe el concepto (por ejemplo: "Pagué a Empire" o "Flete de repuestos").',
        'Guarda el egreso. El saldo de esa sede disminuirá al instante y quedará el comprobante auditable.'
      ],
      ruta: 'caja',
      rutaLabel: 'Ir a Caja y tesorería'
    },
    {
      cat: 'caja',
      catLabel: 'Caja y tesorería',
      titulo: '¿Por qué "Ventas del mes" puede ser diferente al saldo que aparece en Caja?',
      resumen:
        'Ventas del mes refleja todo lo facturado, mientras que Caja refleja el dinero real que queda disponible después de gastos, créditos y monedas.',
      pasos: [
        'Si pagaste un gasto de caja chica (ej. un flete de $30), Ventas del mes no baja, pero Caja sí descuenta esos $30.',
        'Si una venta fue a crédito, suma en Ventas del mes pero solo entra a Caja el monto que el cliente ya haya abonado.',
        'Si cobraste en COP o VES, Ventas del mes lo convierte a USD, mientras que Caja lo muestra en su moneda real (COP o VES).'
      ]
    },
    {
      cat: 'caja',
      catLabel: 'Caja y tesorería',
      titulo: '¿Cómo puedo verificar exactamente de dónde sale el saldo de una sede?',
      resumen:
        'Cada tarjeta de sede en Caja y tesorería cuenta con un botón de auditoría rápida llamado Ver origen.',
      pasos: [
        'Entra a Caja y tesorería y ubica la tarjeta de la sucursal que deseas revisar.',
        'Pulsa el botón Ver origen.',
        'Se abrirá el desglose detallado de todos los cobros de ventas, gastos y traslados que componen cada saldo en USD, COP, VES o USDT.'
      ],
      ruta: 'caja',
      rutaLabel: 'Ir a Caja y tesorería'
    },
    {
      cat: 'caja',
      catLabel: 'Caja y tesorería',
      titulo: '¿Cómo hago el Cierre del día (facturas, ingresos en USD/COP/VES, créditos y arqueo)?',
      resumen:
        'Al terminar la jornada, el Cierre del día resume cuántas facturas se emitieron, cuánto ingresó en cada moneda, qué facturas fueron a crédito y permite registrar el conteo físico.',
      pasos: [
        'Entra a Caja y tesorería y selecciona la pestaña Cierre del día.',
        'Verifica la fecha (por defecto aparece el día de hoy en hora de Venezuela) y la sucursal.',
        'Revisa las tarjetas superiores: cantidad de facturas emitidas (contado, crédito y anuladas) e ingresos cobrados en USD, COP y VES.',
        'Más abajo verás el desglose por método de pago, los gastos del día y la tabla con todas las facturas hechas a crédito en esa fecha.',
        'En el bloque Arqueo físico, escribe cuánto dinero contaste en cada moneda (el sistema calcula automáticamente si quedó Cuadrada, Faltante o Sobrante) y pulsa Guardar cierre del día.',
        'Usa los botones de Imprimir, PDF o WhatsApp para enviar el resumen del cierre a la dueña.'
      ],
      nota: 'Guardar el cierre del día NO borra el saldo acumulado de la caja; deja un acta auditada (CC-000001) en el historial.',
      ruta: 'caja',
      rutaLabel: 'Ir a Caja y tesorería'
    },
    {
      cat: 'caja',
      catLabel: 'Caja y tesorería',
      titulo: '¿Dónde puedo ver el historial de cierres diarios anteriores?',
      resumen:
        'Todos los cierres guardados quedan almacenados de forma permanente para auditoría y reimpresión.',
      pasos: [
        'Entra a Caja y tesorería y abre la pestaña Historial de cierres.',
        'Ubica el cierre por número (CC-000001), fecha o sucursal.',
        'Usa los íconos de acción para ver el detalle completo, imprimir, descargar el PDF con QR o reenviar el resumen por WhatsApp.'
      ],
      ruta: 'caja',
      rutaLabel: 'Ir a Caja y tesorería'
    },
    {
      cat: 'inventario',
      catLabel: 'Inventario y Motos',
      titulo: '¿Qué diferencia hay entre Moto (serial), Accesorio (stock) y Servicio (sin inventario)?',
      resumen:
        'Al crear un producto en el catálogo, defines cómo lo controla el sistema.',
      pasos: [
        'Moto (serial): controla inventario por unidad individual con serial/chasis único y requiere variantes (cilindrada, color, año).',
        'Accesorio / Repuesto (stock): controla inventario por cantidad (unidades) y crea su variante estándar automáticamente.',
        'Servicio / Venta genérica (NO controla inventario): nunca valida stock, no genera Kardex ni alertas de stock bajo y siempre está disponible para facturar en todas las sedes.'
      ],
      ruta: 'productos',
      rutaLabel: 'Ir a Productos'
    },
    {
      cat: 'inventario',
      catLabel: 'Inventario y Motos',
      titulo: '¿Cómo registro la entrada de motos nuevas al inventario?',
      resumen:
        'Todo ingreso de mercancía física se registra desde Entradas / compras para que alimente el stock, los seriales y las Cuentas por pagar.',
      pasos: [
        'Asegúrate de que el producto y su variante (color, cilindrada, año) existan en Productos.',
        'Ve a Entradas / compras y pulsa + Registrar entrada.',
        'Busca el proveedor con el buscador en vivo (o crea uno rápido ahí mismo) y elige Contado o Crédito (CxP).',
        'Busca el producto, selecciona la sede destino, cantidad, costo y escribe o escanea los seriales de cada moto.',
        'Si recibiste varios modelos del mismo proveedor, usa "+ Agregar otro modelo" y al final guarda todo en una sola operación.'
      ],
      ruta: 'compras',
      rutaLabel: 'Ir a Entradas / compras'
    },
    {
      cat: 'inventario',
      catLabel: 'Inventario y Motos',
      titulo: '¿Cómo asigno el serial a una moto que aparece "Pendiente por identificar"?',
      resumen:
        'Si ingresaron motos sin serial asignado, el Dashboard y Stock te avisarán para que las identifiques antes de venderlas.',
      pasos: [
        'Ingresa al módulo Seriales.',
        'Ubica la pestaña o filtro de unidades pendientes de identificar.',
        'Selecciona el modelo y la sede, escribe los seriales reales de chasis/motor y guarda. Quedarán listas para vender o trasladar.'
      ],
      ruta: 'seriales',
      rutaLabel: 'Ir a Seriales'
    },
    {
      cat: 'inventario',
      catLabel: 'Inventario y Motos',
      titulo: '¿Cómo traslado motos o productos de una sede a otra?',
      resumen:
        'Los traslados mueven el inventario entre sucursales dejando rastro inmutable en el Kardex y generando guía de traslado.',
      pasos: [
        'Ve a Traslados y pulsa + Nuevo traslado.',
        'Elige sede de origen y sede de destino.',
        'Selecciona el producto/variante y, si es moto, marca los seriales exactos que se despachan.',
        'Confirma el traslado y usa los botones de Imprimir / PDF / WhatsApp para entregar la guía al transportista.'
      ],
      ruta: 'traslados',
      rutaLabel: 'Ir a Traslados'
    },
    {
      cat: 'creditos',
      catLabel: 'Créditos (CxC / CxP)',
      titulo: '¿Cómo registro una venta a crédito (con o sin inicial) y cómo cobro abonos?',
      resumen:
        'Las ventas a crédito requieren seleccionar o crear un cliente y generan automáticamente una cuenta pendiente en Cuentas por cobrar.',
      pasos: [
        'En Ventas → + Nueva venta (Motos / POS), elige Modalidad: Crédito (CxC) y selecciona el cliente.',
        'En el paso 3 (Cobro), si el cliente deja una inicial, marca "Registrar abono inicial" e ingresa el monto y moneda.',
        'Para cobrar cuotas posteriores, entra a Cuentas por cobrar (CxC), busca la factura pendiente y pulsa Registrar cobro.',
        'Cada abono reduce el saldo del cliente, suma automáticamente en Caja y genera recibo con QR.'
      ],
      ruta: 'cxc',
      rutaLabel: 'Ir a Cuentas por cobrar'
    },
    {
      cat: 'creditos',
      catLabel: 'Créditos (CxC / CxP)',
      titulo: '¿Cómo registro compras a crédito a proveedores y abonos en CxP?',
      resumen:
        'Las entradas registradas como Crédito (CxP) quedan pendientes de pago al proveedor sin afectar el efectivo de la caja de sucursal.',
      pasos: [
        'En Entradas / compras, selecciona Pago: Crédito (CxP) (puedes marcar "Registrar abono inicial" si diste un adelanto).',
        'Para registrar pagos posteriores al proveedor, entra a Cuentas por pagar (CxP), ubica la orden y pulsa Registrar pago.',
        'Puedes consultar el estado de cuenta consolidado de cualquier proveedor desde CxP o desde el módulo Proveedores.'
      ],
      ruta: 'cxp',
      rutaLabel: 'Ir a Cuentas por pagar'
    },
    {
      cat: 'creditos',
      catLabel: 'Créditos (CxC / CxP)',
      titulo: '¿Qué significa la alerta amarilla de "Tasa de cambio atípica"?',
      resumen:
        'Es una protección automática contra errores de dedo al escribir tasas de cambio en COP, VES o USDT.',
      pasos: [
        'Si escribes una tasa que se aleja en 30% o más de la última tasa utilizada (por ejemplo escribir 6500 en lugar de 65.00), el sistema muestra una alerta amarilla antes de guardar.',
        'Revisa el número ingresado; si es correcto porque la tasa real cambió, puedes continuar y guardar normalmente.'
      ]
    },
    {
      cat: 'admin',
      catLabel: 'Administración',
      titulo: '¿Por qué un vendedor solo ve los datos de su sucursal?',
      resumen:
        'Por seguridad operativa, todo usuario con una sucursal asignada trabaja aislado en su propia sede por defecto.',
      pasos: [
        'Solo ve el stock, las ventas, la caja, los créditos y el dashboard de su sucursal.',
        'El administrador (usuario sin sucursal fija) puede consultar todas las sedes de forma consolidada o filtrar una por una.',
        'Si un administrador desea que otro usuario pueda consultar reportes de todas las sucursales, puede asignarle el permiso reportes.sucursales.'
      ],
      ruta: 'usuarios',
      rutaLabel: 'Ir a Usuarios'
    },
    {
      cat: 'admin',
      catLabel: 'Administración',
      titulo: '¿Cómo configuro roles, permisos y reportes por sucursal?',
      resumen:
        'El acceso a cada pantalla y acción se controla mediante la matriz de permisos por módulo.',
      pasos: [
        'En Roles y permisos puedes crear perfiles (ej. Vendedor, Encargado de Caja, Administrador) y marcar exactamente qué módulos y acciones puede usar cada uno.',
        'También puedes personalizar permisos puntuales directamente al editar un usuario en el módulo Usuarios.',
        'En Reportes puedes filtrar por rango de fechas y revisar el rendimiento individual de cada sucursal.'
      ],
      ruta: 'roles',
      rutaLabel: 'Ir a Roles y permisos'
    },
    {
      cat: 'admin',
      catLabel: 'Administración',
      titulo: '¿Cómo creo un nuevo usuario para un vendedor o encargado?',
      resumen:
        'El formulario de creación de usuarios solo pide los datos esenciales de acceso, sin campos innecesarios.',
      pasos: [
        'Ingresa a Usuarios y pulsa + Nuevo usuario.',
        'Escribe el Usuario (login) y una Contraseña (mínimo 6 caracteres). No necesitas ingresar nombre, apellido ni correo.',
        'Elige el Rol base y la Ubicación / Sucursal asignada (déjala en "Todas" solo para administradores).',
        'Si deseas ajustar permisos específicos para esa cuenta, pulsa Editar permisos y marca los checks por módulo antes de guardar.'
      ],
      ruta: 'usuarios',
      rutaLabel: 'Ir a Usuarios'
    },
    {
      cat: 'admin',
      catLabel: 'Administración',
      titulo: '¿Cómo cambio mi contraseña de acceso?',
      resumen:
        'Cada usuario puede actualizar su propia contraseña en cualquier momento desde el menú lateral.',
      pasos: [
        'En la parte inferior izquierda del menú lateral, pulsa el botón Clave.',
        'Ingresa tu contraseña actual y escribe la nueva contraseña dos veces.',
        'Guarda los cambios. Si olvidaste tu contraseña, solicita al administrador que la restablezca desde Usuarios.'
      ]
    }
  ];

  function normalizar(texto) {
    return String(texto || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  async function render(main) {
    const html = await loadView('/views/ayuda/manual.html');
    main.innerHTML = html;

    let catActiva = '';
    let todoAbierto = false;
    const abiertas = new Set([0]);

    const catsWrap = $('#faq-cats', main);
    const listWrap = $('#faq-list', main);
    const inpBuscar = $('#faq-q', main);
    const badgeCount = $('#faq-count', main);
    const btnExpand = $('#btn-faq-expand', main);
    const btnPrint = $('#btn-faq-print', main);

    const renderCats = () => {
      catsWrap.innerHTML = CATEGORIAS.map(
        (c) =>
          `<button type="button" class="rep-branch-pill ${catActiva === c.id ? 'active' : ''}" data-faq-cat="${esc(c.id)}">${esc(c.label)}</button>`
      ).join('');
      catsWrap.querySelectorAll('[data-faq-cat]').forEach((btn) => {
        btn.onclick = () => {
          catActiva = btn.dataset.faqCat || '';
          renderCats();
          renderLista();
        };
      });
    };

    const filtrar = () => {
      const q = normalizar(inpBuscar.value);
      const terms = q ? q.split(/\s+/).filter(Boolean) : [];
      return FAQS.map((item, idx) => ({ ...item, _idx: idx })).filter((item) => {
        if (catActiva && item.cat !== catActiva) return false;
        if (!terms.length) return true;
        const hay = normalizar(
          `${item.titulo} ${item.resumen} ${item.catLabel} ${(item.pasos || []).join(' ')} ${item.nota || ''}`
        );
        return terms.every((t) => hay.includes(t));
      });
    };

    const renderLista = () => {
      const items = filtrar();
      badgeCount.textContent = `${items.length} ${items.length === 1 ? 'pregunta' : 'preguntas'}`;

      if (!items.length) {
        listWrap.innerHTML =
          '<div class="empty">No se encontraron preguntas con esa búsqueda. Prueba con otra palabra clave.</div>';
        return;
      }

      listWrap.innerHTML = items
        .map((item) => {
          const isOpen = todoAbierto || abiertas.has(item._idx);
          const puedeIr = item.ruta && typeof canView === 'function' && canView(item.ruta);
          return `
            <article class="faq-item ${isOpen ? 'open' : ''}" data-faq-idx="${item._idx}">
              <button type="button" class="faq-trigger" aria-expanded="${isOpen}">
                <span class="faq-trigger-main">
                  <span class="faq-tag">${esc(item.catLabel)}</span>
                  <span class="faq-trigger-title">${esc(item.titulo)}</span>
                </span>
                <span class="faq-chevron" aria-hidden="true">${ErpIcon('chevron-down', 18)}</span>
              </button>
              <div class="faq-body" ${isOpen ? '' : 'hidden'}>
                <p class="faq-summary">${esc(item.resumen)}</p>
                ${
                  item.pasos?.length
                    ? `<ol class="faq-steps">${item.pasos.map((p) => `<li>${esc(p)}</li>`).join('')}</ol>`
                    : ''
                }
                ${item.nota ? `<div class="faq-note"><strong>Nota:</strong> ${esc(item.nota)}</div>` : ''}
                ${
                  puedeIr
                    ? `<div class="faq-foot faq-no-print">
                         <button type="button" class="button secondary small" data-faq-go="${esc(item.ruta)}">${esc(item.rutaLabel || 'Abrir módulo')}</button>
                       </div>`
                    : ''
                }
              </div>
            </article>`;
        })
        .join('');

      listWrap.querySelectorAll('.faq-trigger').forEach((btn) => {
        btn.onclick = () => {
          const card = btn.closest('.faq-item');
          const idx = Number(card.dataset.faqIdx);
          const body = card.querySelector('.faq-body');
          const willOpen = !card.classList.contains('open');
          card.classList.toggle('open', willOpen);
          btn.setAttribute('aria-expanded', String(willOpen));
          body.hidden = !willOpen;
          if (willOpen) abiertas.add(idx);
          else {
            abiertas.delete(idx);
            todoAbierto = false;
            btnExpand.textContent = 'Expandir todo';
          }
        };
      });

      listWrap.querySelectorAll('[data-faq-go]').forEach((btn) => {
        btn.onclick = () => go(btn.dataset.faqGo);
      });
    };

    inpBuscar.addEventListener('input', renderLista);

    btnExpand.onclick = () => {
      todoAbierto = !todoAbierto;
      btnExpand.textContent = todoAbierto ? 'Contraer todo' : 'Expandir todo';
      if (!todoAbierto) abiertas.clear();
      renderLista();
    };

    btnPrint.onclick = () => {
      const prev = todoAbierto;
      todoAbierto = true;
      renderLista();
      window.print();
      todoAbierto = prev;
      renderLista();
    };

    const btnWa = $('#btn-faq-soporte-wa', main);
    if (btnWa) {
      const nombreUsuario = [S?.user?.nombre, S?.user?.apellidos].filter(Boolean).join(' ').trim() || S?.user?.usuario || 'Usuario';
      const sedeUsuario = S?.user?.ubicacion_nombre || S?.user?.fk_ubicacion || 'Administración general';
      const textoWa = `Hola Katheryn (Soporte Kiro), soy ${nombreUsuario} (${sedeUsuario}) en Moto Repuestos Osorio y tengo una duda sobre el sistema: `;
      btnWa.href = `https://wa.me/584247843412?text=${encodeURIComponent(textoWa)}`;
      btnWa.innerHTML = `${ErpIcon('whatsapp', 18)}<span>Escribir a Katheryn por WhatsApp</span>`;
    }

    renderCats();
    renderLista();
  }

  return { render };
})();
