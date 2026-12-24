/** Cuanto hay. El stock no se edita, se mueve: siempre es la suma de los movimientos. */

/** Motivo -> cuanto se mueve, segun lo que hay y el numero cargado. */
const AJUSTES = {
  conteo: function(hay, contados) { return contados - hay; },
  rotura: function(hay, rotos) { return -rotos; }
};

/** Conteo: `cantidad` es lo que hay en el local. Rotura: `cantidad` es lo que se rompio. */
function api_ajustarStock(datos) {
  return api_('api_ajustarStock', PERMISOS.TODOS, function(usuario) {
    const d = datos || {}, fecha = hoy_(), id = String(d.producto_id || '');
    if (!Object.prototype.hasOwnProperty.call(AJUSTES, d.motivo)) throw new Error('motivo invalido: ' + d.motivo);
    const cantidad = numero_(d.cantidad, 'la cantidad', { entero: true, max: UNIDADES_MAXIMO });
    if (cantidad === '' || (d.motivo === 'rotura' && cantidad === 0)) throw errorDeUso_('Escribí la cantidad.');
    return registrarOperacion_(
      { op_id: d.op_id, tipo: d.motivo, fecha: fecha, usuario: usuario, datos: { producto_id: id, cantidad: cantidad } },
      function() {
        const f = buscarProducto_(filas_(HOJAS.PRODUCTOS), id), p = f.fila;
        const hay = stockPorProducto_()[id] || 0;
        return {
          pedidos: (d.motivo === 'conteo' && cantidad > hay && p.pedido ? pedidosActualizar_(HOJAS.PRODUCTOS, f.n, { pedido: '' }) : [])
            .concat(pedidosStock_({ op_id: d.op_id, fecha: fecha, producto_id: id, cantidad: AJUSTES[d.motivo](hay, cantidad),
              motivo: d.motivo, costo: p.costo, usuario: usuario.mail }))
            .concat(d.motivo === 'rotura' ? pedidoAgregar_(HOJAS.LIBRO, [renglonDeLibro_(
              { op_id: d.op_id, fecha: fecha, usuario: usuario.mail }, 'rotura', detalleDe_([{ cantidad: cantidad, detalle: p.nombre }]), 0)]) : []),
          resultado: { id: id }
        };
      });
  });
}

/** «Ya lo pedí»: deja de avisar por ese producto hasta que llegue, o por DIAS_DE_PEDIDO. */
const DIAS_DE_PEDIDO = 30;

function api_marcarPedido(datos) {
  return api_('api_marcarPedido', PERMISOS.TODOS, function(usuario) {
    const d = datos || {}, fecha = hoy_(), id = String(d.producto_id || ''), pedido = d.pedido !== false;
    return registrarOperacion_(
      { op_id: d.op_id, tipo: 'pedido', fecha: fecha, usuario: usuario, datos: { producto_id: id, pedido: pedido } },
      function() {
        const f = buscarProducto_(filas_(HOJAS.PRODUCTOS), id);
        return { pedidos: pedidosActualizar_(HOJAS.PRODUCTOS, f.n, { pedido: pedido ? fecha : '' }), resultado: { id: id } };
      });
  });
}

/** true si se pidio hace poco: todavia puede llegar. Pura. */
function pedidoVigente_(pedido, hoy) { return !!pedido && diasEntre_(pedido, hoy) <= DIAS_DE_PEDIDO; }

/** { producto_id: unidades } */
function stockPorProducto_() {
  const stock = {};
  leer_(HOJAS.STOCK_MOV).forEach(function(m) { stock[m.producto_id] = (stock[m.producto_id] || 0) + Number(m.cantidad); });
  return stock;
}

/** Pedidos para mover stock; ninguno si no cambia. `costo`: el de ese momento, sin IVA. Pura. */
function pedidosStock_(mov) { return mov.cantidad ? [pedidoAgregar_(HOJAS.STOCK_MOV, [mov])] : []; }
