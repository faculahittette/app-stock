/**
 * Cambio por falla: se entrega uno nuevo sin cobrar y el fallado queda para
 * reclamar. Se resuelve cuando el proveedor lo repone (vuelve al stock) o no lo reconoce.
 */

function api_cambiarFallado(datos) {
  return api_('api_cambiarFallado', PERMISOS.TODOS, function(usuario) {
    const d = datos || {}, id = String(d.producto_id || '');
    return registrarOperacion_(
      { op_id: d.op_id, tipo: 'falla', fecha: hoy_(), usuario: usuario, datos: { producto_id: id } },
      function() {
        const p = buscarProducto_(filas_(HOJAS.PRODUCTOS), id).fila;
        const op = { op_id: d.op_id, fecha: hoy_(), usuario: usuario.mail };
        return {
          pedidos: [pedidoAgregar_(HOJAS.LIBRO, [renglonDeLibro_(op, 'falla', p.nombre, 0)])]
            .concat(pedidosStock_(Object.assign({ producto_id: id, cantidad: -1, motivo: 'falla', costo: p.costo }, op))),
          resultado: { op_id: d.op_id }
        };
      });
  });
}

/** datos: { op_id, ref: el cambio por falla, repuesto: true si el proveedor lo repuso }. */
function api_resolverFalla(datos) {
  return api_('api_resolverFalla', PERMISOS.TODOS, function(usuario) {
    const d = datos || {}, ref = String(d.ref || ''), repuesto = d.repuesto === true;
    const tipo = repuesto ? 'falla_repuesta' : 'falla_perdida';
    return registrarOperacion_(
      { op_id: d.op_id, tipo: tipo, fecha: hoy_(), usuario: usuario, datos: { ref: ref } },
      function() {
        const falla = abierta_(ref, ['falla']);
        const op = { op_id: d.op_id, fecha: hoy_(), usuario: usuario.mail };
        return {
          pedidos: [pedidoAgregar_(HOJAS.LIBRO, [renglonDeLibro_(op, tipo, falla.detalle, 0, ref)])]
            .concat(repuesto ? contrarias_(HOJAS.STOCK_MOV, ref, Object.assign({ motivo: tipo }, op)) : []),
          resultado: { ref: ref }
        };
      });
  });
}
