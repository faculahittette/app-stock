/** Catalogo: que se vende. Cuanto hay de cada cosa lo sabe Stock.js. */

const RUBROS = ['Radiadores', 'Electroventiladores', 'Calefacción', 'Otros'];

const LARGO_MAXIMO = { nombre: 80, autos: 300, codigo: 80, marca: 40, proveedor: 40 };
const MONTO_MAXIMO = 1e9;
const UNIDADES_MAXIMO = 9999;

function api_productos() {
  return api_('api_productos', PERMISOS.TODOS, function(usuario) {
    const stock = stockPorProducto_();
    return {
      productos: leer_(HOJAS.PRODUCTOS).filter(function(p) { return p.activo && !DE_AUTOPRUEBA.test(p.nombre); })
        .map(function(p) { return productoPara_(usuario, p, stock[p.id] || 0); })
    };
  });
}

/** Crea un producto, con `stock` inicial, o cambia uno (con `id`). Un cambio nunca toca el stock. */
function api_guardarProducto(datos) {
  return api_('api_guardarProducto', PERMISOS.TODOS, function(usuario) {
    const d = datos || {}, id = String(d.id || ''), fecha = hoy_();
    const campos = camposDeProducto_(d, usuario);
    const stock = id ? 0 : numero_(d.stock, '¿Cuántos hay?', { entero: true, max: UNIDADES_MAXIMO }) || 0;
    return registrarOperacion_(
      { op_id: d.op_id, tipo: 'producto', fecha: fecha, usuario: usuario, datos: { id: id, campos: campos, stock: stock } },
      function() {
        const filas = filas_(HOJAS.PRODUCTOS);
        if (campos.activo) controlarRepetido_(campos, id, filas);
        const nuevo = id || d.op_id;
        const anterior = id && buscarProducto_(filas, id);
        // Un costo cambiado a mano tambien es el que se usa para sugerir el precio.
        const cambios = 'costo' in campos && (!anterior || anterior.fila.costo !== campos.costo)
          ? Object.assign({ ultimo_costo: campos.costo }, campos) : campos;
        const pedidos = id
          ? pedidosActualizar_(HOJAS.PRODUCTOS, anterior.n, cambios)
          : [pedidoAgregar_(HOJAS.PRODUCTOS, [Object.assign({ id: nuevo }, cambios)])];
        return {
          pedidos: pedidos.concat(pedidosStock_({ op_id: d.op_id, fecha: fecha, producto_id: nuevo, cantidad: stock,
            motivo: 'conteo', costo: campos.costo, usuario: usuario.mail })),
          resultado: { id: nuevo }
        };
      });
  });
}

/** Lo que ve cada rol. Unico lugar que arma un producto para una respuesta. */
function productoPara_(usuario, p, stock) {
  const v = { id: p.id, rubro: p.rubro, nombre: p.nombre, autos: p.autos, codigo: p.codigo, marca: p.marca,
    proveedor: p.proveedor, precio: p.precio, minimo: p.minimo, stock: stock, pedido: pedidoVigente_(p.pedido, hoy_()) };
  if (veCostos_(usuario)) {
    v.costo = p.costo;
    v.ultimo = p.ultimo_costo === '' ? p.costo : p.ultimo_costo;
  }
  return v;
}

/** Datos de la app -> columnas validas. Quien no ve costos tampoco los cambia. */
function camposDeProducto_(d, usuario) {
  if (RUBROS.indexOf(d.rubro) === -1) throw errorDeUso_('Elegí el rubro.');
  const campos = { rubro: d.rubro };
  Object.keys(LARGO_MAXIMO).forEach(function(c) {
    campos[c] = String(d[c] === undefined || d[c] === null ? '' : d[c]).trim().replace(/\s+/g, ' ');
    if (campos[c].length > LARGO_MAXIMO[c]) throw errorDeUso_('Es muy largo: ' + c + ' admite hasta ' + LARGO_MAXIMO[c] + ' letras.');
  });
  if (!campos.nombre) throw errorDeUso_('Escribí qué producto es.');
  campos.precio = numero_(d.precio, 'el precio', { max: MONTO_MAXIMO });
  if (veCostos_(usuario)) campos.costo = numero_(d.costo, 'el costo', { max: MONTO_MAXIMO });
  const minimo = numero_(d.minimo, 'el aviso', { entero: true, max: UNIDADES_MAXIMO });
  campos.minimo = minimo === '' ? 1 : minimo;
  campos.activo = d.activo !== false;
  return campos;
}

/** Numero valido desde cero, o '' si no se cargo. Redondea a centavos. Pura. */
function numero_(v, que, opciones) {
  if (v === undefined || v === null || v === '') return '';
  if (typeof v !== 'number' || !isFinite(v) || v < 0 || v > opciones.max || (opciones.entero && v % 1 !== 0)) {
    throw errorDeUso_('Revisá ' + que + ': no es un número válido.');
  }
  return centavos_(v);
}

/** Redondea a centavos. Pura. */
function centavos_(n) { return Math.round(n * 100) / 100; }

function buscarProducto_(filas, id) {
  const f = filas.filter(function(x) { return x.fila.id === id; })[0];
  if (!f) throw errorDeUso_('Ese producto ya no está. Cerrá y abrí la app.');
  return f;
}

/** Dos fichas del mismo producto parten el stock en dos. */
function controlarRepetido_(campos, id, filas) {
  const codigos = codigosDe_(campos.codigo), ficha = fichaDe_(campos);
  filas.forEach(function(f) {
    const p = f.fila;
    if (!p.activo || p.id === id) return;
    const mismoCodigo = codigosDe_(p.codigo).some(function(c) { return codigos.indexOf(c) !== -1; });
    if (mismoCodigo || fichaDe_(p) === ficha) {
      throw errorDeUso_('Ya está cargado: ' + p.nombre + (p.autos ? ' (' + p.autos + ')' : '') +
        '. Buscalo en la lista' + (mismoCodigo ? ' por el código.' : ', o agregale la marca para distinguirlo.'));
    }
  });
}

/** Minusculas, sin acentos ni signos, para comparar. Pura. */
function clave_(texto) {
  return String(texto).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
}

function codigosDe_(codigo) { return String(codigo).split(',').map(clave_).filter(Boolean); }

function fichaDe_(p) { return [p.rubro, p.nombre, p.autos, p.marca].map(clave_).join('|'); }
