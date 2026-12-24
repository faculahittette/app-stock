/** Ventas. Una venta nunca se traba: sin stock o sin estar cargado, se vende igual. */

const MEDIOS = ['Efectivo', 'Transferencia', 'Mercado Pago', 'Tarjeta'];
const RENGLONES_MAXIMO = 50;

/**
 * datos: { op_id, fecha ('' = hoy), medio, items: [{ producto_id, cantidad, precio }
 *   o { detalle, cantidad, precio, servicio }] }. `servicio`: no tiene costo (arreglo de manguera).
 */
function api_vender(datos) {
  return api_('api_vender', PERMISOS.TODOS, function(usuario) {
    const d = datos || {}, fecha = diaDeCarga_(d.fecha), items = itemsDeVenta_(d.items);
    if (MEDIOS.indexOf(d.medio) === -1) throw errorDeUso_('Elegí cómo te pagaron.');
    const total = centavos_(items.reduce(function(s, i) { return s + i.cantidad * i.precio; }, 0));
    return registrarOperacion_(
      { op_id: d.op_id, tipo: 'venta', fecha: fecha, usuario: usuario, datos: { fecha: d.fecha || '', medio: d.medio, items: items } },
      function() { return armarVenta_({ op_id: d.op_id, fecha: fecha, medio: d.medio, total: total, usuario: usuario.mail }, items); });
  });
}

function armarVenta_(venta, items) {
  const productos = filas_(HOJAS.PRODUCTOS), stock = stockPorProducto_();
  const renglones = [], movimientos = [], cambios = {}, avisos = { faltan: [], pedir: [] };
  items.forEach(function(i) {
    const f = i.producto_id ? buscarProducto_(productos, i.producto_id) : null, p = f && f.fila;
    renglones.push({
      op_id: venta.op_id, fecha: venta.fecha, producto_id: i.producto_id || '', detalle: p ? p.nombre : i.detalle,
      cantidad: i.cantidad, precio: i.precio, costo: p ? p.costo : (i.servicio ? 0 : ''), iva: IVA_GENERAL
    });
    if (!p) return;
    movimientos.push({ op_id: venta.op_id, fecha: venta.fecha, producto_id: p.id, cantidad: -i.cantidad, motivo: 'venta',
      costo: p.costo, usuario: venta.usuario });
    const habia = stock[p.id] || 0, queda = habia - i.cantidad;
    stock[p.id] = queda;
    if (queda < 0) avisos.faltan.push(p.nombre);
    if (habia > p.minimo && queda <= p.minimo) avisos.pedir.push(p.nombre);
    if (p.precio === '') cambios[f.n] = i.precio;      // la primera venta le pone precio
  });
  return {
    pedidos: [
      pedidoAgregar_(HOJAS.LIBRO, [renglonDeLibro_(venta, 'venta', detalleDe_(renglones), venta.total)]),
      pedidoAgregar_(HOJAS.ITEMS, renglones)
    ].concat(movimientos.length ? pedidoAgregar_(HOJAS.STOCK_MOV, movimientos) : [],
      ...Object.keys(cambios).map(function(n) { return pedidosActualizar_(HOJAS.PRODUCTOS, Number(n), { precio: cambios[n] }); })),
    resultado: { op_id: venta.op_id, total: venta.total, faltan: avisos.faltan, pedir: avisos.pedir }
  };
}

/** '2 × Radiador + Arreglo de manguera'. Pura. */
function detalleDe_(renglones) {
  return renglones.map(function(r) { return (r.cantidad > 1 ? r.cantidad + ' × ' : '') + r.detalle; }).join(' + ');
}

/** Renglones de la app, revisados. Pura. */
function itemsDeVenta_(items) {
  if (!Array.isArray(items) || !items.length) throw errorDeUso_('Elegí qué vendiste.');
  if (items.length > RENGLONES_MAXIMO) throw errorDeUso_('Son demasiados productos juntos: hacé dos ventas.');
  return items.map(function(i) {
    const cantidad = numero_(i.cantidad, 'la cantidad', { entero: true, max: UNIDADES_MAXIMO });
    const precio = numero_(i.precio, 'el precio', { max: MONTO_MAXIMO });
    if (!cantidad) throw errorDeUso_('Escribí la cantidad.');
    if (!precio) throw errorDeUso_('Falta el precio de un producto.');
    if (i.producto_id) return { producto_id: String(i.producto_id), cantidad: cantidad, precio: precio };
    const detalle = String(i.detalle || '').trim().slice(0, LARGO_MAXIMO.nombre);
    if (!detalle) throw errorDeUso_('Escribí qué vendiste.');
    return { detalle: detalle, cantidad: cantidad, precio: precio, servicio: i.servicio === true };
  });
}

/** Dia elegido, o hoy. No admite dias que todavia no llegaron. */
function diaDeCarga_(fecha) {
  if (!fecha) return hoy_();
  if (!esDia_(fecha) || fecha > hoy_()) throw errorDeUso_('Revisá la fecha: tiene que ser de hoy o de un día anterior.');
  return fecha;
}
