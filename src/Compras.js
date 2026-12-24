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
const CAMBIA_LA_COMPRA = ['costo', 'ultimo_costo', 'precio', 'pedido', 'proveedor'];

/**
 * datos: { op_id, fecha ('' = hoy), medio, proveedor, factura, items: [{ producto_id | nombre + rubro,
 *   cantidad, importe (de cada uno), precio (nuevo precio de venta, opcional) }] }.
 */
function api_comprar(datos) {
  return api_('api_comprar', PERMISOS.TODOS, function(usuario) {
    const d = datos || {}, fecha = diaDeCarga_(d.fecha), items = itemsDeCompra_(d.items);
    const proveedor = String(d.proveedor || '').trim().slice(0, LARGO_MAXIMO.proveedor);
    if (!Object.prototype.hasOwnProperty.call(facturas_(), d.factura)) throw new Error('factura invalida: ' + d.factura);
    revisarMedio_(d.medio, 'Elegí cómo pagaste.');
    const corrige = String(d.corrige || '');
    return registrarOperacion_(
      { op_id: d.op_id, tipo: 'compra', fecha: fecha, usuario: usuario,
        datos: { fecha: d.fecha || '', medio: d.medio, proveedor: proveedor, factura: d.factura, items: items, corrige: corrige } },
      function() {
        const anulada = correccion_(d, ['compra'], usuario, items.map(function(i) { return i.producto_id; }));
        const compra = armarCompra_({ op_id: d.op_id, fecha: fecha, medio: d.medio, usuario: usuario.mail,
          proveedor: proveedor, factura: d.factura }, items, estadoTras_(anulada));
        if (anulada) compra.pedidos = anulada.pedidos.concat(compra.pedidos);
        return compra;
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

function armarCompra_(compra, items, estado) {
  const filas = estado.filas, stock = estado.stock, factura = facturas_()[compra.factura];
  const tocados = {}, nuevos = [], renglones = [], movimientos = [];
  items.forEach(function(item, k) {
    const t = item.producto_id ? productoTocado_(tocados, filas, item.producto_id)
      : productoNuevo_(item, compra.op_id + '-' + k, filas, nuevos);
    const p = t.ficha, antes = fotoDe_(p), costo = centavos_(item.importe * factura.costo);
    const habia = stock[p.id] || 0;
    p.costo = costoPromedio_(habia, p.costo, item.cantidad, costo);
    p.ultimo_costo = costo;
    p.pedido = '';
    if (compra.proveedor) p.proveedor = compra.proveedor;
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
 * { producto_id: campos } que vuelven atras al anular la compra `ref`. Un campo que
 * cambio despues queda como esta, salvo el costo: a ese se le saca el aporte de la compra.
 */
function fichasSinLaCompra_(ref, conservar) {
  const cerradas = cerradas_(leer_(HOJAS.LIBRO)), stock = stockPorProducto_();
  const renglones = leer_(HOJAS.COMPRAS).filter(function(r) { return r.cantidad > 0; });
  const movidos = leer_(HOJAS.STOCK_MOV), fichas = {};
  filas_(HOJAS.PRODUCTOS).forEach(function(f) {
    const p = f.fila, historia = renglones.filter(function(r) { return r.producto_id === p.id; });
    const propios = historia.filter(function(r) { return r.op_id === ref; });
    if (!propios.length) return;
    const vigentes = historia.filter(function(r) { return cerradas[r.op_id] !== 'anulacion'; });
    const antes = JSON.parse(propios[0].antes), despues = JSON.parse(propios[propios.length - 1].despues);
    const volver = {};
    ['precio', 'pedido', 'proveedor'].forEach(function(c) { if (p[c] === despues[c]) volver[c] = antes[c]; });
    Object.assign(volver, costoSinLaCompra_(p, stock[p.id] || 0, historia, vigentes, ref));
    // La compra lo dio de alta y no le paso nada mas: se va con ella, y se puede volver a cargar.
    const soloEsto = movidos.every(function(m) { return m.producto_id !== p.id || m.op_id === ref; });
    if (p.id.indexOf(ref + '-') === 0 && soloEsto && conservar.indexOf(p.id) === -1) volver.activo = false;
    fichas[p.id] = volver;
  });
  return fichas;
}

/**
 * { costo, ultimo_costo } sin la compra `ref`, o nada si el costo se cambio a mano.
 * `historia`: todos los renglones de compra del producto; `vigentes`: los no anulados. Pura.
 */
function costoSinLaCompra_(p, hay, historia, vigentes, ref) {
  const ultimo = vigentes[vigentes.length - 1];
  if (p.ultimo_costo !== ultimo.costo) return {};
  const otros = vigentes.filter(function(r) { return r.op_id !== ref; });
  const propios = vigentes.filter(function(r) { return r.op_id === ref; });
  const antes = JSON.parse(propios[0].antes), despues = JSON.parse(propios[propios.length - 1].despues);
  if (ultimo.op_id === ref && p.costo === despues.costo) return { costo: antes.costo, ultimo_costo: antes.ultimo_costo };
  const inicial = JSON.parse(historia[0].antes);
  if (!otros.length) return { costo: inicial.costo, ultimo_costo: inicial.ultimo_costo };
  const cantidad = propios.reduce(function(s, r) { return s + r.cantidad; }, 0);
  const pagado = propios.reduce(function(s, r) { return s + r.cantidad * r.costo; }, 0);
  const resto = hay - cantidad > 0 ? centavos_((hay * p.costo - pagado) / (hay - cantidad)) : 0;
  const anterior = otros[otros.length - 1].costo;
  return { costo: resto > 0 ? resto : anterior, ultimo_costo: anterior };
}

function pedidosDeFichas_(fichas) {
  if (!Object.keys(fichas).length) return [];
  return [].concat.apply([], filas_(HOJAS.PRODUCTOS).filter(function(f) { return fichas[f.fila.id]; }).map(function(f) {
    return pedidosActualizar_(HOJAS.PRODUCTOS, f.n, fichas[f.fila.id]);
  }));
}
