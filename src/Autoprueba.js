/**
 * Comprueba contra el Google real lo que los tests solo simulan. Escribe filas,
 * asi que corre unicamente en la app de prueba.
 */

/** datos: { cual: que prueba correr, desde 0 }. Sin datos corre todas; la pantalla las pide de a una. */
function api_autoprueba(datos) {
  return api_('api_autoprueba', PERMISOS.SOLO_ADMIN, function(usuario) {
    if (despliegue_().destino !== 'prueba') throw errorDeUso_('La autoprueba solo corre en la app de prueba.');
    asegurarHojas_();
    const cual = (datos || {}).cual;
    const pruebas = cual === undefined ? AUTOPRUEBAS : AUTOPRUEBAS.slice(cual, cual + 1);
    return { total: AUTOPRUEBAS.length, pruebas: pruebas.map(function(p) { return correrPrueba_(p, usuario); }) };
  });
}

function correrPrueba_(prueba, usuario) {
  const inicio = Date.now();
  let error = '';
  try {
    prueba.fn(usuario);
  } catch (e) {
    error = e.message || String(e);
    console.error('autoprueba "' + prueba.nombre + '": ' + error);
  }
  return { nombre: prueba.nombre, paso: !error, error: error, ms: Date.now() - inicio };
}

function comprobar_(condicion, mensaje) { if (!condicion) throw new Error(mensaje); }

const AUTOPRUEBAS = [
  { nombre: 'Un guardado con error no deja nada escrito', fn: function() {
    const antes = leer_(HOJAS.STOCK_MOV).length;
    let fallo = false;
    try {
      aplicar_([
        pedidoAgregar_(HOJAS.STOCK_MOV, [{ op_id: 'autoprueba-atomica', motivo: 'no tiene que quedar' }]),
        pedidoAgregar_({ id: 999999, nombre: 'inexistente', columnas: ['x'] }, [{ x: 'x' }])
      ]);
    } catch (e) {
      console.log('Error esperado: ' + e.message);
      fallo = true;
    }
    comprobar_(fallo, 'Google acepto un pedido invalido');
    comprobar_(leer_(HOJAS.STOCK_MOV).length === antes, 'quedo escrita la parte valida');
  } },
  { nombre: 'La misma operacion dos veces se guarda una sola', fn: function(usuario) {
    const id = Utilities.getUuid();
    const guardar = function() {
      registrarOperacion_({ op_id: id, tipo: 'autoprueba', fecha: hoy_(), usuario: usuario, datos: {} }, function() {
        return { pedidos: [], resultado: {} };
      });
    };
    guardar();
    guardar();
    comprobar_(leer_(HOJAS.OPERACIONES).filter(function(o) { return o.op_id === id; }).length === 1, 'se duplico');
  } },
  { nombre: 'El mes y los textos raros se guardan como texto', fn: function(usuario) {
    const id = Utilities.getUuid();
    registrarOperacion_({ op_id: id, tipo: 'autoprueba', fecha: '2026-12-01', usuario: usuario, datos: '=1+1' },
      function() { return { pedidos: [], resultado: {} }; });
    const o = leer_(HOJAS.OPERACIONES).filter(function(x) { return x.op_id === id; })[0];
    comprobar_(o.periodo === '2026-12' && o.fecha === '2026-12-01', 'la fecha cambio: ' + o.fecha + ' / ' + o.periodo);
    comprobar_(o.datos === '"=1+1"', 'el texto cambio: ' + o.datos);
  } },
  { nombre: 'Un producto se carga, se cuenta, se rompe y se da de baja', fn: function() {
    const id = Utilities.getUuid();
    const datos = { op_id: id, rubro: RUBROS[0], nombre: 'Autoprueba ' + id.slice(0, 8), stock: 3, precio: 1000.5 };
    const hecho = function(r) { comprobar_(r.ok, r.error); };
    const stock = function() { return stockPorProducto_()[id]; };
    hecho(api_guardarProducto(datos));
    hecho(api_ajustarStock({ op_id: Utilities.getUuid(), producto_id: id, motivo: 'conteo', cantidad: 5 }));
    comprobar_(stock() === 5, 'contar dio ' + stock());
    const rotura = Utilities.getUuid();
    hecho(api_ajustarStock({ op_id: rotura, producto_id: id, motivo: 'rotura', cantidad: 1 }));
    comprobar_(stock() === 4, 'la rotura dio ' + stock());
    hecho(api_anular({ op_id: Utilities.getUuid(), ref: rotura }));
    comprobar_(stock() === 5, 'anular la rotura dio ' + stock());
    hecho(api_guardarProducto(Object.assign({}, datos, { op_id: Utilities.getUuid(), id: id, activo: false })));
    const p = leer_(HOJAS.PRODUCTOS).filter(function(x) { return x.id === id; })[0];
    comprobar_(p.activo === false && p.precio === 1000.5, 'no se actualizo la fila');
  } },
  { nombre: 'Una venta descuenta, y anularla deja todo como estaba', fn: function() {
    const id = Utilities.getUuid(), venta = Utilities.getUuid();
    const hecho = function(r) { comprobar_(r.ok, r.error); };
    const suma = function(hoja, campo) {
      return leer_(hoja).reduce(function(s, f) { return s + Number(f[campo]); }, 0);
    };
    const plata = suma(HOJAS.LIBRO, 'monto'), renglones = suma(HOJAS.ITEMS, 'cantidad');
    const datos = { op_id: id, rubro: RUBROS[0], nombre: 'Autoprueba ' + id.slice(0, 8), stock: 3 };
    hecho(api_guardarProducto(datos));
    hecho(api_vender({ op_id: venta, medio: MEDIOS[0], items: [{ producto_id: id, cantidad: 2, precio: 1000 }] }));
    comprobar_(stockPorProducto_()[id] === 1, 'la venta no desconto');
    comprobar_(suma(HOJAS.LIBRO, 'monto') === plata + 2000, 'la venta no sumo la plata');
    hecho(api_anular({ op_id: Utilities.getUuid(), ref: venta }));
    comprobar_(stockPorProducto_()[id] === 3, 'anular no devolvio el stock');
    comprobar_(suma(HOJAS.LIBRO, 'monto') === plata && suma(HOJAS.ITEMS, 'cantidad') === renglones, 'anular no dejo todo como estaba');
    hecho(api_guardarProducto(Object.assign({}, datos, { op_id: Utilities.getUuid(), id: id, activo: false })));
  } },
  { nombre: 'Una compra sube el stock y el costo, y anularla los devuelve', fn: function() {
    const id = Utilities.getUuid(), compra = Utilities.getUuid();
    const hecho = function(r) { comprobar_(r.ok, r.error); };
    const ficha = function() { return leer_(HOJAS.PRODUCTOS).filter(function(x) { return x.id === id; })[0]; };
    const datos = { op_id: id, rubro: RUBROS[0], nombre: 'Autoprueba ' + id.slice(0, 8), stock: 1, costo: 100 };
    hecho(api_guardarProducto(datos));
    hecho(api_comprar({ op_id: compra, medio: MEDIOS[1], factura: 'sin_factura', items: [{ producto_id: id, cantidad: 1, importe: 300 }] }));
    comprobar_(stockPorProducto_()[id] === 2 && ficha().costo === 200, 'la compra dio costo ' + ficha().costo);
    hecho(api_anular({ op_id: Utilities.getUuid(), ref: compra }));
    comprobar_(stockPorProducto_()[id] === 1 && ficha().costo === 100, 'anular no dejo todo como estaba');
    hecho(api_guardarProducto(Object.assign({}, datos, { op_id: Utilities.getUuid(), id: id, activo: false })));
  } },
  { nombre: 'Un presupuesto se vende una sola vez, y los precios se cambian de a muchos', fn: function() {
    const id = Utilities.getUuid(), presupuesto = Utilities.getUuid(), venta = Utilities.getUuid();
    const hecho = function(r) { comprobar_(r.ok, r.error); };
    const datos = { op_id: id, rubro: RUBROS[0], nombre: 'Autoprueba ' + id.slice(0, 8), stock: 1, precio: 1000 };
    const items = [{ producto_id: id, cantidad: 1, precio: 1000 }];
    hecho(api_guardarProducto(datos));
    hecho(api_presupuestar({ op_id: presupuesto, items: items }));
    comprobar_(stockPorProducto_()[id] === 1, 'el presupuesto movio el stock');
    hecho(api_vender({ op_id: venta, medio: MEDIOS[0], items: items, presupuesto: presupuesto }));
    comprobar_(!api_vender({ op_id: Utilities.getUuid(), medio: MEDIOS[0], items: items, presupuesto: presupuesto }).ok,
      'se vendio dos veces');
    hecho(api_anular({ op_id: Utilities.getUuid(), ref: venta }));
    hecho(api_borrarPresupuesto({ op_id: Utilities.getUuid(), ref: presupuesto }));
    hecho(api_cambiarPrecios({ op_id: Utilities.getUuid(), cambios: [{ producto_id: id, antes: 1000, precio: 1500 }] }));
    const p = leer_(HOJAS.PRODUCTOS).filter(function(x) { return x.id === id; })[0];
    comprobar_(p.precio === 1500, 'el precio quedo en ' + p.precio);
    hecho(api_guardarProducto(Object.assign({}, datos, { op_id: Utilities.getUuid(), id: id, activo: false })));
  } }
];
