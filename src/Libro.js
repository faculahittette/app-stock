/** El libro: que paso en el local. Solo se agregan filas; anular es agregar la contraria. */

const ULTIMAS_VISIBLES = 10;
const ANULABLES = ['venta', 'compra', 'gasto', 'retiro', 'iva', 'caja', 'falla'];
/** Lo que crea la autoprueba en la app de prueba: no se le muestra a nadie. */
const DE_AUTOPRUEBA = /Autoprueba [0-9a-f]{8}/;

/** Fila del libro para una operacion { op_id, fecha, medio, usuario }. */
function renglonDeLibro_(op, tipo, detalle, monto, ref) {
  return { op_id: op.op_id, fecha: op.fecha, creado: ahora_(), tipo: tipo, detalle: detalle, medio: op.medio || '',
    monto: monto, ref: ref || '', usuario: op.usuario };
}

/** { op_id: tipo de la fila que la anulo o la resolvio } */
function cerradas_(libro) {
  const c = {};
  libro.forEach(function(l) { if (l.ref) c[l.ref] = l.tipo; });
  return c;
}

/** Las cargas que se le muestran a la persona, de la mas vieja a la mas nueva. Pura. */
function visibles_(libro) {
  return libro.filter(function(l) { return ANULABLES.indexOf(l.tipo) !== -1 && !DE_AUTOPRUEBA.test(l.detalle); });
}

/** Las filas que siguen valiendo: ni anuladas ni las que anulan. Pura. */
function vigentes_(libro) {
  const cerradas = cerradas_(libro);
  return libro.filter(function(l) { return l.tipo !== 'anulacion' && cerradas[l.op_id] !== 'anulacion'; });
}

/**
 * Filas del libro como las ve la persona. `carga` es lo que hace falta para
 * volver a llenar el formulario y corregir una venta o una compra.
 */
function movimientos_(usuario, filas, cerradas) {
  const items = porOperacion_(leer_(HOJAS.ITEMS)), compras = porOperacion_(leer_(HOJAS.COMPRAS));
  return filas.map(function(l) {
    const m = { op_id: l.op_id, fecha: l.fecha, tipo: l.tipo, detalle: l.detalle, medio: l.medio,
      cerrada: cerradas[l.op_id] || '' };
    // El importe de una compra es un costo.
    if (l.tipo === 'compra' && !veCostos_(usuario)) return m;
    m.monto = l.monto;
    if (l.tipo === 'venta') m.carga = { items: (items[l.op_id] || []).map(itemParaCorregir_) };
    if (l.tipo === 'compra') {
      const renglones = compras[l.op_id] || [];
      m.carga = {
        factura: renglones[0].factura, proveedor: renglones[0].proveedor,
        items: renglones.map(function(r) {
          return { producto_id: r.producto_id, detalle: r.detalle, cantidad: r.cantidad, importe: r.importe };
        })
      };
    }
    return m;
  });
}

function itemParaCorregir_(i) {
  return { producto_id: i.producto_id, detalle: i.detalle, cantidad: i.cantidad, precio: i.precio,
    servicio: !i.producto_id && i.costo === 0 };
}

/** { op_id: filas } de la carga original, sin las contrarias de una anulacion. Pura. */
function porOperacion_(filas) {
  const por = {};
  filas.forEach(function(f) { if (f.cantidad > 0) (por[f.op_id] = por[f.op_id] || []).push(f); });
  return por;
}

function api_inicio() {
  return api_('api_inicio', PERMISOS.TODOS, function(usuario) {
    const libro = leer_(HOJAS.LIBRO), cerradas = cerradas_(libro), hoy = hoy_(), vigentes = vigentes_(libro);
    const deHoy = vigentes.filter(function(l) { return l.tipo === 'venta' && l.fecha === hoy && !DE_AUTOPRUEBA.test(l.detalle); });
    const mangueras = leer_(HOJAS.ITEMS).filter(function(i) { return !i.producto_id && i.costo === 0 && i.cantidad > 0; });
    const gastos = gastosConocidos_(vigentes, leer_(HOJAS.GASTOS_FIJOS));
    return {
      hoy: { ventas: deHoy.length, total: centavos_(deHoy.reduce(function(s, l) { return s + l.monto; }, 0)) },
      ultimas: movimientos_(usuario, visibles_(libro).slice(-ULTIMAS_VISIBLES).reverse(), cerradas),
      fallados: libro.filter(function(l) { return l.tipo === 'falla' && !cerradas[l.op_id]; })
        .map(function(l) { return { op_id: l.op_id, fecha: l.fecha, detalle: l.detalle }; }),
      manguera: mangueras.length ? mangueras[mangueras.length - 1].precio : '',
      gastos: gastos.map(function(g) { return { nombre: g.nombre, monto: g.monto, fijo: g.fijo }; }),
      fijos: fijosPendientes_(gastos, periodoDe_(hoy)),
      proveedores: leer_(HOJAS.COMPRAS).map(function(r) { return r.proveedor; })
        .filter(function(p, i, todos) { return p && todos.indexOf(p) === i; })
    };
  });
}

/** Anula agregando lo contrario, con la fecha original: ese dia queda como si no hubiera pasado. */
function api_anular(datos) {
  return api_('api_anular', PERMISOS.TODOS, function(usuario) {
    const d = datos || {}, ref = String(d.ref || '');
    return registrarOperacion_(
      { op_id: d.op_id, tipo: 'anulacion', fecha: hoy_(), usuario: usuario, datos: { ref: ref } },
      function() {
        const original = abierta_(ref, ANULABLES);
        const op = { op_id: d.op_id, fecha: original.fecha, medio: original.medio, usuario: usuario.mail };
        return {
          pedidos: [pedidoAgregar_(HOJAS.LIBRO, [renglonDeLibro_(op, 'anulacion', original.detalle, -original.monto, ref)])]
            .concat(contrarias_(HOJAS.ITEMS, ref, { op_id: d.op_id }),
              contrarias_(HOJAS.COMPRAS, ref, { op_id: d.op_id }),
              original.tipo === 'compra' ? pedidosDeshacerCompra_(ref) : [],
              contrarias_(HOJAS.STOCK_MOV, ref, { op_id: d.op_id, motivo: 'anulacion', usuario: usuario.mail })),
          resultado: { ref: ref }
        };
      });
  });
}

/** Fila del libro de esa operacion, si es de uno de esos tipos y nadie la anulo ni la resolvio. */
function abierta_(op_id, tipos) {
  const libro = leer_(HOJAS.LIBRO);
  const l = libro.filter(function(x) { return x.op_id === op_id && tipos.indexOf(x.tipo) !== -1; })[0];
  if (!l) throw errorDeUso_('No encontré esa carga. Cerrá y abrí la app.');
  if (cerradas_(libro)[op_id]) throw errorDeUso_('Eso ya estaba anulado o resuelto.');
  return l;
}

/** Las filas de esa operacion con la cantidad al reves. */
function contrarias_(hoja, op_id, cambios) {
  const filas = leer_(hoja).filter(function(f) { return f.op_id === op_id; });
  return filas.length ? [pedidoAgregar_(hoja, filas.map(function(f) {
    return Object.assign({}, f, cambios, { cantidad: -f.cantidad });
  }))] : [];
}
