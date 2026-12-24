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
    revisarMedio_(d.medio, 'Elegí cómo te pagaron.');
    const total = centavos_(items.reduce(function(s, i) { return s + i.cantidad * i.precio; }, 0));
    const presupuesto = String(d.presupuesto || ''), corrige = String(d.corrige || '');
    return registrarOperacion_(
      { op_id: d.op_id, tipo: 'venta', fecha: fecha, usuario: usuario,
        datos: { fecha: d.fecha || '', medio: d.medio, items: items, presupuesto: presupuesto, corrige: corrige } },
      function() {
        const anulada = correccion_(d, ['venta'], usuario);
        const venta = armarVenta_({ op_id: d.op_id, fecha: fecha, medio: d.medio, total: total, usuario: usuario.mail,
          presupuesto: presupuesto }, items, estadoTras_(anulada), costosDe_(corrige));
        if (anulada) venta.pedidos = anulada.pedidos.concat(venta.pedidos);
        if (presupuesto) venta.pedidos = venta.pedidos.concat(pedidosPresupuestoVendido_(presupuesto, d.op_id, corrige));
        return venta;
      });
  });
}

/** { producto_id: costo } de una venta: al corregirla, cada producto conserva el costo de ese momento. */
function costosDe_(op_id) {
  const costos = {};
  if (op_id) {
    leer_(HOJAS.ITEMS).filter(function(i) { return i.op_id === op_id && i.producto_id && i.cantidad > 0; })
      .forEach(function(i) { costos[i.producto_id] = i.costo; });
  }
  return costos;
}

function armarVenta_(venta, items, estado, costos) {
  const productos = estado.filas, stock = estado.stock;
  const renglones = [], movimientos = [], cambios = {}, avisos = { faltan: [], pedir: [] };
  items.forEach(function(i) {
    const f = i.producto_id ? buscarProducto_(productos, i.producto_id) : null, p = f && f.fila;
    const costo = !p ? (i.servicio ? 0 : '') : Object.prototype.hasOwnProperty.call(costos, p.id) ? costos[p.id] : p.costo;
    renglones.push({
      op_id: venta.op_id, fecha: venta.fecha, producto_id: i.producto_id || '', detalle: p ? p.nombre : i.detalle,
      cantidad: i.cantidad, precio: i.precio, costo: costo, iva: IVA_GENERAL
    });
    if (!p) return;
    movimientos.push({ op_id: venta.op_id, fecha: venta.fecha, producto_id: p.id, cantidad: -i.cantidad, motivo: 'venta',
      costo: costo, usuario: venta.usuario });
    const habia = stock[p.id] || 0, queda = habia - i.cantidad;
    stock[p.id] = queda;
    if (queda < 0) avisos.faltan.push(p.nombre);
    if (habia > p.minimo && queda <= p.minimo) avisos.pedir.push(p.nombre);
    if (p.precio === '') cambios[f.n] = i.precio;      // la primera venta le pone precio
  });
  return {
    pedidos: [
      pedidoAgregar_(HOJAS.LIBRO, [renglonDeLibro_(venta, 'venta', detalleDe_(renglones), venta.total, venta.presupuesto)]),
      pedidoAgregar_(HOJAS.ITEMS, renglones)
    ].concat(movimientos.length ? pedidoAgregar_(HOJAS.STOCK_MOV, movimientos) : [],
      ...Object.keys(cambios).map(function(n) { return pedidosActualizar_(HOJAS.PRODUCTOS, Number(n), { precio: cambios[n] }); })),
    resultado: { op_id: venta.op_id, total: venta.total, faltan: avisos.faltan, pedir: avisos.pedir }
  };
}

function revisarMedio_(medio, mensaje) { if (MEDIOS.indexOf(medio) === -1) throw errorDeUso_(mensaje); }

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
