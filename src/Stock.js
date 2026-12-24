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
        const p = buscarProducto_(filas_(HOJAS.PRODUCTOS), id).fila;
        const hay = stockPorProducto_()[id] || 0;
        return {
          pedidos: pedidosStock_({ op_id: d.op_id, fecha: fecha, producto_id: id,
            cantidad: AJUSTES[d.motivo](hay, cantidad), motivo: d.motivo, costo: p.costo, usuario: usuario.mail }),
          resultado: { id: id }
        };
      });
  });
}

/** { producto_id: unidades } */
function stockPorProducto_() {
  const stock = {};
  leer_(HOJAS.STOCK_MOV).forEach(function(m) { stock[m.producto_id] = (stock[m.producto_id] || 0) + Number(m.cantidad); });
  return stock;
}

/** Pedidos para mover stock; ninguno si no cambia. Pura. */
function pedidosStock_(mov) { return mov.cantidad ? [pedidoAgregar_(HOJAS.STOCK_MOV, [mov])] : []; }
