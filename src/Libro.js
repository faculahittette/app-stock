/** El libro: que paso en el local. Solo se agregan filas; anular es agregar la contraria. */

const ULTIMAS_VISIBLES = 10;
const ANULABLES = ['venta', 'falla'];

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

function api_inicio() {
  return api_('api_inicio', PERMISOS.TODOS, function() {
    const libro = leer_(HOJAS.LIBRO), cerradas = cerradas_(libro), hoy = hoy_();
    const deHoy = libro.filter(function(l) { return l.tipo === 'venta' && l.fecha === hoy && !cerradas[l.op_id]; });
    const mangueras = leer_(HOJAS.ITEMS).filter(function(i) { return !i.producto_id && i.costo === 0 && i.cantidad > 0; });
    return {
      hoy: { ventas: deHoy.length, total: centavos_(deHoy.reduce(function(s, l) { return s + l.monto; }, 0)) },
      ultimas: libro.filter(function(l) { return ANULABLES.indexOf(l.tipo) !== -1; }).slice(-ULTIMAS_VISIBLES).reverse()
        .map(function(l) {
          return { op_id: l.op_id, fecha: l.fecha, tipo: l.tipo, detalle: l.detalle, medio: l.medio, monto: l.monto,
            cerrada: cerradas[l.op_id] || '' };
        }),
      fallados: libro.filter(function(l) { return l.tipo === 'falla' && !cerradas[l.op_id]; })
        .map(function(l) { return { op_id: l.op_id, fecha: l.fecha, detalle: l.detalle }; }),
      manguera: mangueras.length ? mangueras[mangueras.length - 1].precio : ''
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
