/** Plata que sale sin mercaderia (gastos, retiros, IVA) y el conteo de la caja. */

/** Tipo -> detalle fijo ('' = lo escribe la persona). Solo el gasto resta ganancia. */
const SALIDAS = { gasto: '', retiro: 'Retiro del dueño', iva: 'Pago de IVA a ARCA' };

/** Para no arrancar con la pantalla vacia. */
const GASTOS_HABITUALES = ['Luz', 'Alquiler', 'Flete', 'Insumos para mangueras', 'Internet', 'Limpieza'];

const EFECTIVO = 'Efectivo';

/**
 * datos: { op_id, fecha ('' = hoy), tipo, detalle, monto, medio, repite: se paga todos los meses,
 *   iva: el que dice la factura A de un gasto ('' = sin factura A), corrige }.
 */
function api_anotarSalida(datos) {
  return api_('api_anotarSalida', PERMISOS.TODOS, function(usuario) {
    const d = datos || {}, fecha = diaDeCarga_(d.fecha), repite = d.tipo === 'gasto' && d.repite === true;
    if (!Object.prototype.hasOwnProperty.call(SALIDAS, d.tipo)) throw new Error('tipo invalido: ' + d.tipo);
    const detalle = SALIDAS[d.tipo] || String(d.detalle || '').trim().replace(/\s+/g, ' ').slice(0, LARGO_MAXIMO.nombre);
    const monto = numero_(d.monto, 'el monto', { max: MONTO_MAXIMO });
    if (!detalle) throw errorDeUso_('Escribí en qué gastaste.');
    if (!monto) throw errorDeUso_('Escribí el monto.');
    revisarMedio_(d.medio, 'Elegí cómo pagaste.');
    const iva = d.tipo === 'gasto' ? numero_(d.iva, 'el IVA', { max: monto }) : '';
    const corrige = String(d.corrige || '');
    return registrarOperacion_(
      { op_id: d.op_id, tipo: d.tipo, fecha: fecha, usuario: usuario,
        datos: { fecha: d.fecha || '', detalle: detalle, monto: monto, medio: d.medio, repite: repite, iva: iva, corrige: corrige } },
      function() {
        const anulada = correccion_(d, [d.tipo], usuario);
        const op = { op_id: d.op_id, fecha: fecha, medio: d.medio, usuario: usuario.mail, iva: iva };
        return {
          pedidos: (anulada ? anulada.pedidos : [])
            .concat([pedidoAgregar_(HOJAS.LIBRO, [renglonDeLibro_(op, d.tipo, detalle, -monto)])],
              d.tipo === 'gasto' ? pedidosFijo_(detalle, repite, d.op_id, corrige) : []),
          resultado: { op_id: d.op_id, total: monto }
        };
      });
  });
}

function api_dejarDeRepetir(datos) {
  return api_('api_dejarDeRepetir', PERMISOS.TODOS, function(usuario) {
    const d = datos || {}, nombre = String(d.nombre || '');
    return registrarOperacion_(
      { op_id: d.op_id, tipo: 'fijo_baja', fecha: hoy_(), usuario: usuario, datos: { nombre: nombre } },
      function() { return { pedidos: pedidosFijo_(nombre, false, d.op_id), resultado: { nombre: nombre } }; });
  });
}

/**
 * Pedidos para que `nombre` se pregunte, o no, todos los meses. `op_id`: la carga que lo pide.
 * `corrige`: la que se reemplaza; si ella lo habia activado, anularla lo apaga en este mismo
 * guardado y hay que volver a escribir lo que diga la casilla nueva.
 */
function pedidosFijo_(nombre, activo, op_id, corrige) {
  const f = filas_(HOJAS.GASTOS_FIJOS).filter(function(x) { return clave_(x.fila.nombre) === clave_(nombre); })[0];
  if (!f) return activo ? [pedidoAgregar_(HOJAS.GASTOS_FIJOS, [{ nombre: nombre, activo: true, op_id: op_id }])] : [];
  if (f.fila.activo === activo && !(corrige && f.fila.op_id === corrige)) return [];
  return pedidosActualizar_(HOJAS.GASTOS_FIJOS, f.n, { activo: activo, op_id: op_id });
}

/** Si la carga que se anula fue la que lo activo, deja de preguntarse. */
function pedidosFijoAnulado_(ref) {
  return [].concat.apply([], filas_(HOJAS.GASTOS_FIJOS).filter(function(f) { return f.fila.op_id === ref && f.fila.activo === true; })
    .map(function(f) { return pedidosActualizar_(HOJAS.GASTOS_FIJOS, f.n, { activo: false }); }));
}

/**
 * Gastos para elegir con un toque, con lo ultimo que se pago en cada uno.
 * `libro`: solo las filas que siguen valiendo. Pura, salvo lo que recibe.
 */
function gastosConocidos_(libro, fijos) {
  const gastos = {};
  const anotar = function(nombre, datos) {
    const k = clave_(nombre);
    gastos[k] = Object.assign(gastos[k] || { nombre: nombre, monto: '', medio: EFECTIVO, iva: '', fecha: '', fijo: false }, datos);
  };
  GASTOS_HABITUALES.forEach(function(n) { anotar(n, {}); });
  fijos.forEach(function(f) { anotar(f.nombre, { fijo: f.activo === true }); });
  libro.filter(function(l) { return l.tipo === 'gasto'; }).forEach(function(l) {
    const previo = gastos[clave_(l.detalle)];
    if (previo && previo.fecha > l.fecha) return;
    anotar(l.detalle, { monto: -l.monto, medio: l.medio, iva: l.iva, fecha: l.fecha });
  });
  return Object.keys(gastos).map(function(k) { return gastos[k]; });
}

/** Los de todos los meses que todavia no se pagaron en `periodo`. Pura. */
function fijosPendientes_(gastos, periodo) {
  return gastos.filter(function(g) { return g.fijo && g.monto !== '' && g.fecha.slice(0, 7) < periodo; })
    .map(function(g) { return { nombre: g.nombre, monto: g.monto, medio: g.medio, iva: g.iva }; });
}

/** 149000.5 -> '$ 149.000,50' */
function pesos_(n) { return '$\u00a0' + miles_(n); }

/** Efectivo que deberia haber en la caja segun todo lo cargado. */
function efectivoEsperado_(libro) {
  return centavos_(libro.reduce(function(s, l) { return s + (l.medio === EFECTIVO && !DE_AUTOPRUEBA.test(l.detalle) ? l.monto : 0); }, 0));
}

/** datos: { op_id, contado }. La diferencia con lo esperado queda anotada; la primera vez es la plata inicial. */
function api_contarCaja(datos) {
  return api_('api_contarCaja', PERMISOS.TODOS, function(usuario) {
    const d = datos || {}, fecha = hoy_();
    const contado = numero_(d.contado, 'cuánto contaste', { max: MONTO_MAXIMO });
    if (contado === '') throw errorDeUso_('Escribí cuánta plata contaste.');
    return registrarOperacion_(
      { op_id: d.op_id, tipo: 'caja', fecha: fecha, usuario: usuario, datos: { contado: contado } },
      function() {
        const libro = leer_(HOJAS.LIBRO), cerradas = cerradas_(libro);
        const inicial = !libro.some(function(l) { return l.tipo === 'caja' && !cerradas[l.op_id]; });
        const diferencia = centavos_(contado - efectivoEsperado_(libro));
        // Se muestra lo que la persona conto; la diferencia es solo el ajuste que la deja asi.
        const detalle = 'Caja contada: ' + pesos_(contado) + (inicial ? ' (plata inicial)' : !diferencia ? ', cerró justo'
          : (diferencia > 0 ? ', sobraban ' : ', faltaban ') + pesos_(Math.abs(diferencia)));
        const op = { op_id: d.op_id, fecha: fecha, medio: EFECTIVO, usuario: usuario.mail };
        return {
          pedidos: [pedidoAgregar_(HOJAS.LIBRO, [renglonDeLibro_(op, 'caja', detalle, diferencia)])],
          resultado: { diferencia: diferencia, inicial: inicial }
        };
      });
  });
}
