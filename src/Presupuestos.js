/**
 * Presupuestos: los mismos renglones que una venta, pero no mueven stock ni plata.
 * Queda pendiente hasta que se vende o se borra; si la venta se anula, vuelve.
 */

/** datos: { op_id, items } con los mismos renglones que api_vender. */
function api_presupuestar(datos) {
  return api_('api_presupuestar', PERMISOS.TODOS, function(usuario) {
    const d = datos || {}, fecha = hoy_(), items = itemsDeVenta_(d.items);
    const total = centavos_(items.reduce(function(s, i) { return s + i.cantidad * i.precio; }, 0));
    return registrarOperacion_(
      { op_id: d.op_id, tipo: 'presupuesto', fecha: fecha, usuario: usuario, datos: { items: items } },
      function() {
        const productos = filas_(HOJAS.PRODUCTOS);
        const conNombre = items.map(function(i) {
          return i.producto_id ? Object.assign({ detalle: buscarProducto_(productos, i.producto_id).fila.nombre }, i) : i;
        });
        return {
          pedidos: [pedidoAgregar_(HOJAS.PRESUPUESTOS,
            [{ op_id: d.op_id, fecha: fecha, items: JSON.stringify(conNombre), total: total, usuario: usuario.mail }])],
          resultado: { op_id: d.op_id, total: total }
        };
      });
  });
}

function api_borrarPresupuesto(datos) {
  return api_('api_borrarPresupuesto', PERMISOS.TODOS, function(usuario) {
    const d = datos || {}, ref = String(d.ref || '');
    return registrarOperacion_(
      { op_id: d.op_id, tipo: 'presupuesto_baja', fecha: hoy_(), usuario: usuario, datos: { ref: ref } },
      function() {
        return { pedidos: pedidosActualizar_(HOJAS.PRESUPUESTOS, buscarPresupuesto_(ref).n, { borrado: true }),
          resultado: { ref: ref } };
      });
  });
}

/** El renglon de un presupuesto pendiente. `corrige`: la venta que se esta reemplazando. */
function buscarPresupuesto_(op_id, corrige) {
  const cerradas = cerradas_(leer_(HOJAS.LIBRO));
  if (corrige) cerradas[corrige] = 'anulacion';
  const f = filas_(HOJAS.PRESUPUESTOS).filter(function(x) { return x.fila.op_id === op_id && estaPendiente_(x.fila, cerradas); })[0];
  if (!f) throw errorDeUso_('Ese presupuesto ya no está: se vendió o se borró.');
  return f;
}

function pedidosPresupuestoVendido_(op_id, venta, corrige) {
  return pedidosActualizar_(HOJAS.PRESUPUESTOS, buscarPresupuesto_(op_id, corrige).n, { venta: venta });
}

/** `cerradas`: las del libro, para saber si la venta se anulo. Pura. */
function estaPendiente_(p, cerradas) { return p.borrado !== true && (!p.venta || cerradas[p.venta] === 'anulacion'); }

/** Del mas nuevo al mas viejo. Pura. */
function presupuestosPendientes_(filas, cerradas) {
  return filas.filter(function(p) { return estaPendiente_(p, cerradas) && !DE_AUTOPRUEBA.test(p.items); }).reverse()
    .map(function(p) { return { op_id: p.op_id, fecha: p.fecha, total: p.total, items: JSON.parse(p.items) }; });
}
