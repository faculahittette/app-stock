'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarProyecto, plano } = require('./harness');

let n = 0;
const op = () => 'op-plata-' + (++n);
const ok = (r) => { assert.equal(r.ok, true, r.error); return plano(r); };
const nuevo = () => cargarProyecto({ ahora: '2026-12-24T15:00:00Z' });
const producto = (app, d = {}) => ok(app.gas.api_guardarProducto(
  { op_id: op(), rubro: 'Radiadores', nombre: 'Radiador ' + n, stock: 0, ...d })).id;
const comprar = (app, items, d = {}) => app.gas.api_comprar({ op_id: op(), medio: 'Efectivo', factura: 'con_iva', items, ...d });
const de = (producto_id, cantidad, importe, extra) => ({ producto_id, cantidad, importe, ...extra });
const vender = (app, producto_id, precio = 169400, d = {}) =>
  ok(app.gas.api_vender({ op_id: op(), medio: 'Efectivo', items: [{ producto_id, cantidad: 1, precio }], ...d }));
const salida = (app, d) => app.gas.api_anotarSalida({ op_id: op(), medio: 'Efectivo', ...d });
const anular = (app, ref) => app.gas.api_anular({ op_id: op(), ref });
const plata = (app, periodo) => ok(app.gas.api_plata({ periodo }));
const inicio = (app) => ok(app.gas.api_inicio());
const stock = (app, id) => app.gas.stockPorProducto_()[id] || 0;
const ficha = (app, id) => ok(app.gas.api_productos()).productos.find((p) => p.id === id);

test('compra: los números del plan. Sube stock y baja la caja, sin tocar el resultado', () => {
  const app = nuevo();
  const id = producto(app);
  const c = ok(comprar(app, [de(id, 1, 121000)]));
  assert.deepEqual([c.total, c.unidades, stock(app, id), ficha(app, id).costo], [121000, 1, 1, 100000]);
  const p = plata(app);
  assert.deepEqual([p.entro, p.salio, p.ganancia], [0, 121000, 0]);
  const v = vender(app, id);
  assert.equal(plata(app).ganancia, 40000);
  ok(anular(app, v.op_id));
  assert.equal(plata(app).ganancia, 0);
});

test('compra: con IVA, sin IVA y sin factura dan tres costos distintos y correctos', () => {
  const app = nuevo();
  for (const [factura, costo, total] of [['con_iva', 82644.63, 100000], ['sin_iva', 100000, 121000], ['sin_factura', 100000, 100000]]) {
    const id = producto(app);
    assert.equal(ok(comprar(app, [de(id, 1, 100000)], { factura })).total, total, factura);
    assert.equal(ficha(app, id).costo, costo, factura);
  }
});

test('compra: varios productos en una operación, y uno nuevo se crea en el mismo paso', () => {
  const app = nuevo();
  const [a, b] = [producto(app, { nombre: 'A' }), producto(app, { nombre: 'B' })];
  const c = ok(comprar(app, [de(a, 10, 100), de(b, 5, 200, { precio: 500 }),
    { nombre: 'Radiador Uno', rubro: 'Radiadores', cantidad: 2, importe: 1000, precio: 1500 }]));
  assert.deepEqual([c.total, c.unidades], [4000, 17]);
  assert.deepEqual([stock(app, a), stock(app, b), ficha(app, b).precio], [10, 5, 500]);
  const creado = ok(app.gas.api_productos()).productos.find((p) => p.nombre === 'Radiador Uno');
  assert.deepEqual([creado.stock, creado.precio, creado.minimo], [2, 1500, 1]);
  assert.equal(app.filas('libro').length, 1);
  assert.equal(inicio(app).ultimas[0].detalle, '10 × A + 5 × B + 2 × Radiador Uno');
});

test('compra: costo promedio para la ganancia y última compra para sugerir; sin stock arranca de nuevo', () => {
  const app = nuevo();
  const id = producto(app);
  ok(comprar(app, [de(id, 1, 100)], { factura: 'sin_factura' }));
  ok(comprar(app, [de(id, 3, 200)], { factura: 'sin_factura' }));
  assert.deepEqual([ficha(app, id).costo, ficha(app, id).ultimo], [175, 200]);
  for (let i = 0; i < 5; i++) vender(app, id, 500);
  ok(comprar(app, [de(id, 2, 300)], { factura: 'sin_factura' }));
  assert.equal(ficha(app, id).costo, 300);
});

test('compra: anularla devuelve stock, costo, precio y «Ya lo pedí»', () => {
  const app = nuevo();
  const id = producto(app, { stock: 2, costo: 100, precio: 200 });
  ok(app.gas.api_marcarPedido({ op_id: op(), producto_id: id, pedido: true }));
  const c = ok(comprar(app, [de(id, 2, 300, { precio: 600 })], { factura: 'sin_factura' }));
  assert.equal(ficha(app, id).pedido, false);
  ok(anular(app, c.op_id));
  const p = ficha(app, id);
  assert.deepEqual([p.stock, p.costo, p.precio, p.pedido], [2, 100, 200, true]);
  assert.equal(plata(app).salio, 0);
  assert.equal(anular(app, c.op_id).ok, false);
});

test('compra: datos inválidos, repetidos o una falla de Google no dejan nada escrito', () => {
  const app = nuevo();
  const id = producto(app, { nombre: 'A' });
  for (const [items, d] of [[[], {}], [[de(id, 0, 5)], {}], [[de(id, 1, 0)], {}], [[de('no-existe', 1, 5)], {}],
    [[de(id, 1, 5)], { factura: 'b' }], [[de(id, 1, 5)], { medio: 'Fiado' }], [[de(id, 1, 5)], { fecha: '2027-01-01' }],
    [[{ nombre: 'A', rubro: 'Radiadores', cantidad: 1, importe: 5 }], {}], [[{ nombre: '', rubro: 'Radiadores', cantidad: 1, importe: 5 }], {}]]) {
    assert.equal(comprar(app, items, d).ok, false, JSON.stringify([items, d]));
  }
  app.planilla.fallarAntes = true;
  assert.equal(comprar(app, [de(id, 1, 5)]).ok, false);
  assert.deepEqual([app.filas('libro').length, app.filas('compras').length, stock(app, id)], [0, 0, 0]);
});

test('salidas: gasto resta caja y ganancia; retiro y pago de IVA solo la caja', () => {
  const app = nuevo();
  ok(salida(app, { tipo: 'gasto', detalle: 'Luz', monto: 61000 }));
  ok(salida(app, { tipo: 'retiro', monto: 50000 }));
  ok(salida(app, { tipo: 'iva', monto: 30000 }));
  const p = plata(app);
  assert.deepEqual([p.entro, p.salio, p.ganancia], [0, 141000, -61000]);
  assert.deepEqual(p.movimientos.map((m) => m.detalle), ['Pago de IVA a ARCA', 'Retiro del dueño', 'Luz']);
  for (const d of [{ tipo: 'gasto', monto: 1 }, { tipo: 'gasto', detalle: 'x', monto: 0 }, { tipo: 'sueldo', monto: 1 }]) {
    assert.equal(salida(app, d).ok, false, JSON.stringify(d));
  }
});

test('gasto de todos los meses: pregunta recién el mes siguiente, con el último monto, hasta que se quita', () => {
  const app = nuevo();
  ok(salida(app, { tipo: 'gasto', detalle: 'Alquiler', monto: 420000, medio: 'Transferencia', fecha: '2026-11-05', repite: true }));
  assert.deepEqual(inicio(app).fijos, [{ nombre: 'Alquiler', monto: 420000, medio: 'Transferencia', iva: '' }]);
  const pago = ok(salida(app, { tipo: 'gasto', detalle: 'alquiler', monto: 450000, repite: true }));
  assert.deepEqual(inicio(app).fijos, []);
  ok(anular(app, pago.op_id));
  assert.equal(inicio(app).fijos.length, 1);
  assert.equal(inicio(app).gastos.find((g) => g.nombre === 'Alquiler').fijo, true);
  ok(app.gas.api_dejarDeRepetir({ op_id: op(), nombre: 'Alquiler' }));
  assert.deepEqual(inicio(app).fijos, []);
});

test('caja: el primer conteo fija la plata inicial; después muestra la diferencia', () => {
  const app = nuevo();
  const contar = (contado) => ok(app.gas.api_contarCaja({ op_id: op(), contado }));
  assert.deepEqual([contar(1000).inicial, plata(app).caja], [true, 1000]);
  const id = producto(app, { stock: 2 });
  vender(app, id, 500);
  vender(app, id, 900, { medio: 'Transferencia' });
  salida(app, { tipo: 'gasto', detalle: 'Flete', monto: 200 });
  assert.equal(plata(app).caja, 1300);
  assert.equal(contar(1250).diferencia, -50);
  const p = plata(app);
  assert.deepEqual([p.caja, p.entro, p.salio], [1250, 1400, 200]);
  assert.equal(contar(1250).diferencia, 0);
});

test('ganancia: rotura y falla no reconocida restan el costo; la venta sin costo no cuenta y avisa', () => {
  const app = nuevo();
  const id = producto(app, { stock: 5, costo: 100 });
  ok(app.gas.api_ajustarStock({ op_id: op(), producto_id: id, motivo: 'rotura', cantidad: 1 }));
  const f = ok(app.gas.api_cambiarFallado({ op_id: op(), producto_id: id }));
  assert.equal(plata(app).ganancia, -100);
  ok(app.gas.api_resolverFalla({ op_id: op(), ref: f.op_id, repuesto: false }));
  ok(app.gas.api_vender({ op_id: op(), medio: 'Efectivo', items: [{ detalle: 'Tapa', cantidad: 1, precio: 900 }] }));
  const p = plata(app);
  assert.deepEqual([p.ganancia, p.sinDato], [-200, 1]);
});

test('plata: cada mes muestra lo suyo y el actual aparece aunque esté vacío', () => {
  const app = nuevo();
  ok(salida(app, { tipo: 'gasto', detalle: 'Luz', monto: 10, fecha: '2026-11-30' }));
  const p = plata(app);
  assert.deepEqual([p.periodo, p.meses, p.salio], ['2026-12', ['2026-12', '2026-11'], 0]);
  assert.equal(plata(app, '2026-11').salio, 10);
});

test('lo último: trae lo necesario para corregir, y la autoprueba no aparece', () => {
  const app = nuevo();
  const id = producto(app, { nombre: 'A', stock: 3, costo: 1 });
  vender(app, id, 500);
  ok(comprar(app, [de(id, 2, 7)], { proveedor: 'Sur' }));
  const [compra, venta] = inicio(app).ultimas;
  assert.deepEqual(venta.carga, { items: [{ producto_id: id, detalle: 'A', cantidad: 1, precio: 500, servicio: false }], presupuesto: '' });
  assert.deepEqual(compra.carga, { factura: 'con_iva', proveedor: 'Sur', items: [{ producto_id: id, detalle: 'A', cantidad: 2, importe: 7 }] });
  assert.deepEqual(inicio(app).proveedores, ['Sur']);
  const auto = producto(app, { nombre: 'Autoprueba 9953a188', stock: 3 });
  ok(anular(app, vender(app, auto, 1000).op_id));
  assert.equal(inicio(app).ultimas.length, 2);
  assert.equal(plata(app).movimientos.length, 2);
});

test('sin ver costos: la compra no muestra su importe y Plata no se puede pedir', () => {
  const app = cargarProyecto({ costosOcultos: true });
  const id = producto(app);
  ok(comprar(app, [de(id, 1, 777123)]));
  app.comoUsuario('hijo@test.com');
  assert.doesNotMatch(JSON.stringify(inicio(app)), /777123/);
  assert.equal(app.gas.api_plata({}).ok, false);
});
