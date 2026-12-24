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
          proveedor: proveedor, factura: d.factura }, items, Object.assign(estadoTras_(anulada), {
          precios: anulada ? preciosVigentes_() : {},
          posteriores: conCompraPosterior_(fecha, String(d.corrige || ''))
        }));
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
    // Una compra cargada con fecha anterior a otra no dice cual es el ultimo costo ni el proveedor.
    if (!estado.posteriores[p.id]) {
      p.ultimo_costo = costo;
      p.pedido = '';
      if (compra.proveedor) p.proveedor = compra.proveedor;
    }
    // Al corregir, el precio vigente se conserva salvo que se marque otro.
    if (item.precio !== '') p.precio = item.precio;
    else if (p.id in estado.precios) p.precio = estado.precios[p.id];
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

/** { producto_id: precio de venta de hoy }. */
function preciosVigentes_() {
  const precios = {};
  leer_(HOJAS.PRODUCTOS).forEach(function(p) { precios[p.id] = p.precio; });
  return precios;
}

/** Renglones de compras sin anular, del mas viejo al mas nuevo: por fecha y, a igual fecha, por orden de carga. Pura. */
function comprasVigentes_(renglones, cerradas) {
  return renglones.filter(function(r) { return r.cantidad > 0 && cerradas[r.op_id] !== 'anulacion'; })
    .sort(function(a, b) { return a.fecha.localeCompare(b.fecha); });
}

/** { producto_id: true } si hay una compra con fecha posterior a `fecha`, sin contar la que se corrige. */
function conCompraPosterior_(fecha, corrige) {
  const posteriores = {};
  comprasVigentes_(leer_(HOJAS.COMPRAS), cerradas_(leer_(HOJAS.LIBRO))).forEach(function(r) {
    if (r.fecha > fecha && r.op_id !== corrige) posteriores[r.producto_id] = true;
  });
  return posteriores;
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
  const libro = leer_(HOJAS.LIBRO), cerradas = cerradas_(libro), stock = stockPorProducto_();
  const renglones = leer_(HOJAS.COMPRAS).filter(function(r) { return r.cantidad > 0; });
  const movidos = leer_(HOJAS.STOCK_MOV), fichas = {};
  const reemplazadas = comprasReemplazadas_(libro, renglones);
  filas_(HOJAS.PRODUCTOS).forEach(function(f) {
    const p = f.fila, historia = renglones.filter(function(r) { return r.producto_id === p.id; });
    const propios = historia.filter(function(r) { return r.op_id === ref; });
    if (!propios.length) return;
    const vigentes = comprasVigentes_(historia, cerradas);
    const antes = JSON.parse(propios[0].antes), despues = JSON.parse(propios[propios.length - 1].despues);
    const volver = {};
    ['precio', 'pedido', 'proveedor'].forEach(function(c) { if (p[c] === despues[c]) volver[c] = antes[c]; });
    Object.assign(volver, costoSinLaCompra_(p, stock[p.id] || 0, historia, vigentes, ref));
    if (seVaConLaCompra_(p.id, ref, movidos, reemplazadas) && conservar.indexOf(p.id) === -1) volver.activo = false;
    fichas[p.id] = volver;
  });
  return fichas;
}

/**
 * Lo que dejan las correcciones de compras: { op_id de la reemplazada: true,
 * op_id de su anulacion: true }. Pura.
 */
function comprasReemplazadas_(libro, renglones) {
  const compras = {}, ops = {};
  renglones.forEach(function(r) { compras[r.op_id] = true; });
  libro.forEach(function(l) {
    if (l.tipo === 'anulacion' && compras[l.ref] && /-x$/.test(l.op_id)) ops[l.ref] = ops[l.op_id] = true;
  });
  return ops;
}

/**
 * La compra `ref`, o una que ella corrigio, dio de alta el producto y no le paso nada mas:
 * al anularla se va con ella, y se puede volver a cargar. Pura.
 */
function seVaConLaCompra_(producto_id, ref, movimientos, reemplazadas) {
  const loDioDeAlta = [ref].concat(Object.keys(reemplazadas))
    .some(function(op) { return producto_id.indexOf(op + '-') === 0; });
  return loDioDeAlta && movimientos.every(function(m) {
    return m.producto_id !== producto_id || m.op_id === ref || reemplazadas[m.op_id];
  });
}

/**
 * { costo, ultimo_costo } sin la compra `ref`, o nada si el costo se cambio a mano.
 * `historia`: todos los renglones de compra del producto, por orden de carga;
 * `vigentes`: los no anulados, del mas viejo al mas nuevo. Pura.
 */
function costoSinLaCompra_(p, hay, historia, vigentes, ref) {
  const ultimo = vigentes[vigentes.length - 1];
  if (p.ultimo_costo !== ultimo.costo) return {};
  const otros = vigentes.filter(function(r) { return r.op_id !== ref; });
  const propios = vigentes.filter(function(r) { return r.op_id === ref; });
  const inicial = costoSinCompras_(historia);
  if (!otros.length) return inicial;
  const antes = JSON.parse(propios[0].antes), despues = JSON.parse(propios[propios.length - 1].despues);
  const anterior = otros[otros.length - 1].costo;
  // La foto sirve solo si no incluye una compra que despues se anulo.
  if (ultimo.op_id === ref && p.costo === despues.costo && antes.ultimo_costo === anterior) {
    return { costo: antes.costo, ultimo_costo: antes.ultimo_costo };
  }
  const cantidad = propios.reduce(function(s, r) { return s + r.cantidad; }, 0);
  const pagado = propios.reduce(function(s, r) { return s + r.cantidad * r.costo; }, 0);
  const resto = hay - cantidad > 0 ? centavos_((hay * p.costo - pagado) / (hay - cantidad)) : 0;
  const pagados = otros.map(function(r) { return r.costo; }).concat(inicial.costo > 0 ? [inicial.costo] : []);
  return { costo: resto > 0 ? entre_(resto, pagados) : anterior, ultimo_costo: anterior };
}

/** `n` sin salirse del menor y el mayor de `valores`. Pura. */
function entre_(n, valores) {
  return Math.min(Math.max(n, Math.min.apply(null, valores)), Math.max.apply(null, valores));
}

/**
 * El costo que no venia de ninguna compra: el de la ultima foto cuyo ultimo costo no
 * es el de una compra cargada antes (el inicial, o uno puesto a mano despues). Pura.
 */
function costoSinCompras_(historia) {
  const limpias = historia.filter(function(r, k) {
    const ultimo = JSON.parse(r.antes).ultimo_costo;
    return !historia.slice(0, k).some(function(x) { return x.costo === ultimo; });
  });
  const antes = JSON.parse(limpias[limpias.length - 1].antes);
  return { costo: antes.costo, ultimo_costo: antes.ultimo_costo };
}

function pedidosDeFichas_(fichas) {
  if (!Object.keys(fichas).length) return [];
  return [].concat.apply([], filas_(HOJAS.PRODUCTOS).filter(function(f) { return fichas[f.fila.id]; }).map(function(f) {
    return pedidosActualizar_(HOJAS.PRODUCTOS, f.n, fichas[f.fila.id]);
  }));
}
