/** Compras de mercaderia: suben el stock y actualizan el costo. No son un gasto. */

/**
 * Como figura el importe en la compra -> por cuanto se multiplica para saber que se
 * paga y cual es el costo sin IVA. Sin factura A el IVA no se recupera: todo es costo.
 * Es una funcion para no depender del orden en que Google carga los archivos.
 */
function facturas_() {
  const conIva = 1 + IVA_GENERAL / 100;
  return {
    sin_iva: { costo: 1, pago: conIva },
    con_iva: { costo: 1 / conIva, pago: 1 },
    sin_factura: { costo: 1, pago: 1 }
  };
}

/** Campos de la ficha que una compra cambia, y que anularla devuelve. */
const CAMBIA_LA_COMPRA = ['costo', 'ultimo_costo', 'precio', 'pedido'];

/**
 * datos: { op_id, fecha ('' = hoy), medio, proveedor, factura, items: [{ producto_id | nombre + rubro,
 *   cantidad, importe (de cada uno), precio (nuevo precio de venta, opcional) }] }.
 */
function api_comprar(datos) {
  return api_('api_comprar', PERMISOS.TODOS, function(usuario) {
    const d = datos || {}, fecha = diaDeCarga_(d.fecha), items = itemsDeCompra_(d.items);
    const proveedor = String(d.proveedor || '').trim().slice(0, LARGO_MAXIMO.marca);
    if (!Object.prototype.hasOwnProperty.call(facturas_(), d.factura)) throw new Error('factura invalida: ' + d.factura);
    revisarMedio_(d.medio, 'Elegí cómo pagaste.');
    return registrarOperacion_(
      { op_id: d.op_id, tipo: 'compra', fecha: fecha, usuario: usuario,
        datos: { fecha: d.fecha || '', medio: d.medio, proveedor: proveedor, factura: d.factura, items: items } },
      function() {
        return armarCompra_({ op_id: d.op_id, fecha: fecha, medio: d.medio, usuario: usuario.mail,
          proveedor: proveedor, factura: d.factura }, items);
      });
  });
}

/** Renglones de la app, revisados. Pura. */
function itemsDeCompra_(items) {
  if (!Array.isArray(items) || !items.length) throw errorDeUso_('Elegí qué compraste.');
  if (items.length > RENGLONES_MAXIMO) throw errorDeUso_('Son demasiados productos juntos: hacé dos compras.');
  return items.map(function(i) {
    const cantidad = numero_(i.cantidad, 'la cantidad', { entero: true, max: UNIDADES_MAXIMO });
    const importe = numero_(i.importe, 'el costo', { max: MONTO_MAXIMO });
    const precio = numero_(i.precio, 'el precio', { max: MONTO_MAXIMO });
    if (!cantidad) throw errorDeUso_('Escribí la cantidad.');
    if (!importe) throw errorDeUso_('Falta el costo de un producto.');
    const item = i.producto_id ? { producto_id: String(i.producto_id) } : { nombre: i.nombre, rubro: i.rubro };
    return Object.assign(item, { cantidad: cantidad, importe: importe, precio: precio });
  });
}

function armarCompra_(compra, items) {
  const filas = filas_(HOJAS.PRODUCTOS), stock = stockPorProducto_(), factura = facturas_()[compra.factura];
  const tocados = {}, nuevos = [], renglones = [], movimientos = [];
  items.forEach(function(item, k) {
    const t = item.producto_id ? productoTocado_(tocados, filas, item.producto_id)
      : productoNuevo_(item, compra.op_id + '-' + k, filas, nuevos);
    const p = t.ficha, antes = fotoDe_(p), costo = centavos_(item.importe * factura.costo);
    const habia = stock[p.id] || 0;
    p.costo = costoPromedio_(habia, p.costo, item.cantidad, costo);
    p.ultimo_costo = costo;
    p.pedido = '';
    if (item.precio !== '') p.precio = item.precio;
    stock[p.id] = habia + item.cantidad;
    renglones.push({ op_id: compra.op_id, fecha: compra.fecha, producto_id: p.id, detalle: p.nombre, cantidad: item.cantidad,
      costo: costo, importe: item.importe, factura: compra.factura, proveedor: compra.proveedor,
      antes: JSON.stringify(antes), despues: JSON.stringify(fotoDe_(p)) });
    movimientos.push({ op_id: compra.op_id, fecha: compra.fecha, producto_id: p.id, cantidad: item.cantidad,
      motivo: 'compra', costo: costo, usuario: compra.usuario });
  });
  const total = centavos_(items.reduce(function(s, i) { return s + i.cantidad * i.importe; }, 0) * factura.pago);
  const pedidos = [
    pedidoAgregar_(HOJAS.LIBRO, [renglonDeLibro_(compra, 'compra', detalleDe_(renglones), -total)]),
    pedidoAgregar_(HOJAS.COMPRAS, renglones),
    pedidoAgregar_(HOJAS.STOCK_MOV, movimientos)
  ];
  if (nuevos.length) pedidos.push(pedidoAgregar_(HOJAS.PRODUCTOS, nuevos));
  Object.keys(tocados).forEach(function(id) {
    pedidos.push.apply(pedidos, pedidosActualizar_(HOJAS.PRODUCTOS, tocados[id].n, fotoDe_(tocados[id].ficha)));
  });
  return { pedidos: pedidos, resultado: { op_id: compra.op_id, total: total,
    unidades: items.reduce(function(s, i) { return s + i.cantidad; }, 0) } };
}

/** { n, ficha } de un producto existente: el mismo para todos sus renglones. */
function productoTocado_(tocados, filas, id) {
  if (!tocados[id]) {
    const f = buscarProducto_(filas, id);
    tocados[id] = { n: f.n, ficha: Object.assign({}, f.fila) };
  }
  return tocados[id];
}

/** Ficha de un producto que se da de alta con la compra. La suma a `nuevos`. */
function productoNuevo_(item, id, filas, nuevos) {
  const campos = camposDeProducto_({ nombre: item.nombre, rubro: item.rubro }, { rol: '' });
  controlarRepetido_(campos, id, filas.concat(nuevos.map(function(p) { return { fila: p }; })));
  const ficha = Object.assign({ id: id, costo: '', ultimo_costo: '', pedido: '' }, campos);
  nuevos.push(ficha);
  return { ficha: ficha };
}

function fotoDe_(p) {
  const foto = {};
  CAMBIA_LA_COMPRA.forEach(function(c) { foto[c] = p[c]; });
  return foto;
}

/** Costo promedio ponderado. Sin stock o sin costo previo, arranca con lo que entra. Pura. */
function costoPromedio_(hay, costo, entran, nuevo) {
  if (hay <= 0 || costo === '') return nuevo;
  return centavos_((hay * costo + entran * nuevo) / (hay + entran));
}

/**
 * Pedidos que devuelven la ficha a como estaba antes de la compra. Un campo que
 * cambio despues (otra compra, o a mano) queda como esta.
 */
function pedidosDeshacerCompra_(op_id) {
  const cambios = {};
  leer_(HOJAS.COMPRAS).filter(function(r) { return r.op_id === op_id && r.cantidad > 0; }).forEach(function(r) {
    const c = cambios[r.producto_id] || (cambios[r.producto_id] = { antes: JSON.parse(r.antes) });
    c.despues = JSON.parse(r.despues);
  });
  return [].concat.apply([], filas_(HOJAS.PRODUCTOS).filter(function(f) { return cambios[f.fila.id]; }).map(function(f) {
    const c = cambios[f.fila.id], volver = {};
    CAMBIA_LA_COMPRA.forEach(function(campo) {
      if (f.fila[campo] === c.despues[campo]) volver[campo] = c.antes[campo];
    });
    return pedidosActualizar_(HOJAS.PRODUCTOS, f.n, volver);
  }));
}
