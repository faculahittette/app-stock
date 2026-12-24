'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarProyecto, plano } = require('./harness');

let n = 0;
const op = () => 'op-venta-' + (++n);
const producto = (app, d = {}) => {
  const r = app.gas.api_guardarProducto({ op_id: op(), rubro: 'Radiadores', nombre: 'Radiador ' + n, stock: 3, costo: 100000, precio: 169400, ...d });
  assert.equal(r.ok, true, r.error);
  return r.id;
};
const vender = (app, items, d = {}) => plano(app.gas.api_vender({ op_id: op(), medio: 'Efectivo', items, ...d }));
const de = (producto_id, cantidad = 1, precio = 169400) => ({ producto_id, cantidad, precio });
const MANGUERA = { detalle: 'Arreglo de manguera', cantidad: 1, precio: 24200, servicio: true };
const anular = (app, ref, op_id = op()) => plano(app.gas.api_anular({ op_id, ref }));
const inicio = (app) => plano(app.gas.api_inicio());
const stock = (app, id) => app.gas.stockPorProducto_()[id];
/** Caja y resultado sin IVA, sumando las hojas tal cual quedaron. */
const caja = (app) => app.filas('libro').reduce((s, l) => s + l[6], 0);
const resultado = (app) => Math.round(app.filas('items').reduce((s, i) => s + i[4] * (i[5] / (1 + i[7] / 100) - i[6]), 0)) || 0;

test('venta: los números del plan. Resultado sin IVA, caja con IVA y stock', () => {
  const app = cargarProyecto();
  const id = producto(app);
  const v = vender(app, [de(id)]);
  assert.deepEqual([v.ok, v.total, resultado(app), caja(app), stock(app, id)], [true, 169400, 40000, 169400, 2]);
  anular(app, v.op_id);
  assert.deepEqual([resultado(app), caja(app), stock(app, id)], [0, 0, 3]);
  vender(app, [MANGUERA]);
  assert.deepEqual([resultado(app), caja(app), stock(app, id)], [20000, 24200, 3]);
});

test('venta: varios productos con sus cantidades en una sola operación', () => {
  const app = cargarProyecto();
  const [a, b] = [producto(app, { nombre: 'A' }), producto(app, { nombre: 'B', stock: 10 })];
  const v = vender(app, [de(a, 2, 10.1), de(b, 5, 20), MANGUERA]);
  assert.equal(v.total, 24320.2);
  assert.deepEqual([stock(app, a), stock(app, b)], [1, 5]);
  assert.equal(app.filas('libro').length, 1);
  assert.equal(inicio(app).ultimas[0].detalle, '2 × A + 5 × B + Arreglo de manguera');
});

test('venta: cambiar el costo después no altera la ganancia de una venta anterior', () => {
  const app = cargarProyecto();
  const id = producto(app, { nombre: 'A' });
  vender(app, [de(id)]);
  app.gas.api_guardarProducto({ op_id: op(), id, rubro: 'Radiadores', nombre: 'A', costo: 1, precio: 1 });
  assert.equal(resultado(app), 40000);
});

test('venta: sin stock se vende igual y avisa; dos ventas de la última unidad, avisa la segunda', () => {
  const app = cargarProyecto();
  const id = producto(app, { nombre: 'A', stock: 1 });
  assert.deepEqual(vender(app, [de(id)]).faltan, []);
  assert.deepEqual(vender(app, [de(id)]).faltan, ['A']);
  assert.equal(stock(app, id), -1);
});

test('venta: algo que no está cargado se vende igual, con el costo sin saber', () => {
  const app = cargarProyecto();
  assert.equal(vender(app, [{ detalle: 'Tapa de radiador', cantidad: 1, precio: 9000 }]).ok, true);
  assert.equal(app.filas('items')[0][6], '');
  assert.equal(app.filas('stock_mov').length, 0);
});

test('venta: la primera venta le pone precio a un producto que no tenía; a uno con precio no se lo cambia', () => {
  const app = cargarProyecto();
  const [a, b] = [producto(app, { nombre: 'A', precio: '' }), producto(app, { nombre: 'B' })];
  vender(app, [de(a, 1, 5000), de(b, 1, 5000)]);
  assert.deepEqual(plano(app.gas.api_productos()).productos.map((p) => p.precio), [5000, 169400]);
});

test('venta: datos inválidos se rechazan sin escribir', () => {
  const app = cargarProyecto({ ahora: '2026-12-24T15:00:00Z' });
  const id = producto(app);
  for (const [items, d] of [[[], {}], [null, {}], [[de(id, 0)], {}], [[de(id, 1.5)], {}], [[de(id, -1)], {}], [[de(id, 1, 0)], {}],
    [[de(id, 1, '')], {}], [[de('no-existe')], {}], [[{ cantidad: 1, precio: 5 }], {}], [[de(id)], { medio: 'Fiado' }],
    [[de(id)], { fecha: '2026-12-25' }], [[de(id)], { fecha: '2026-02-30' }], [Array(51).fill(de(id)), {}]]) {
    const r = vender(app, items, d);
    assert.equal(r.ok, false, JSON.stringify([items, d]));
    assert.equal(r.incierto, false);
  }
  assert.equal(app.filas('libro').length + app.filas('items').length, 0);
  assert.equal(stock(app, id), 3);
});

test('venta: reintentar la misma no vende dos veces', () => {
  const app = cargarProyecto();
  const id = producto(app);
  app.gas.api_inicio();
  app.planilla.fallarDespues = true;
  assert.equal(vender(app, [de(id)], { op_id: 'mismo-op-id' }).incierto, true);
  assert.equal(vender(app, [de(id)], { op_id: 'mismo-op-id' }).ok, true);
  assert.deepEqual([stock(app, id), caja(app)], [2, 169400]);
});

test('venta: si Google falla, no queda nada escrito en ninguna hoja', () => {
  const app = cargarProyecto();
  const id = producto(app);
  app.planilla.fallarAntes = true;
  assert.equal(vender(app, [de(id)]).ok, false);
  assert.deepEqual([app.filas('libro').length, app.filas('items').length, stock(app, id)], [0, 0, 3]);
});

test('fechas: el 31/12 a las 22 queda en diciembre; cargar lo de ayer queda ayer', () => {
  const app = cargarProyecto({ ahora: '2027-01-01T01:00:00Z' });
  vender(app, [MANGUERA]);
  vender(app, [MANGUERA], { fecha: '2026-12-01' });
  assert.deepEqual(app.filas('libro').map((l) => l[1]), ['2026-12-31', '2026-12-01']);
  assert.deepEqual(app.filas('operaciones').map((o) => o[3]), ['2026-12', '2026-12']);
  assert.deepEqual(inicio(app).hoy, { ventas: 1, total: 24200 });
});

test('anular: dos veces no devuelve el stock dos veces, y la anulada no cuenta en el día', () => {
  const app = cargarProyecto();
  const id = producto(app);
  const v = vender(app, [de(id, 2)]);
  assert.equal(anular(app, v.op_id).ok, true);
  assert.match(anular(app, v.op_id).error, /ya estaba anulado/);
  assert.equal(stock(app, id), 3);
  assert.deepEqual(inicio(app).hoy, { ventas: 0, total: 0 });
  assert.equal(inicio(app).ultimas[0].cerrada, 'anulacion');
  assert.match(anular(app, 'no-existe').error, /No encontré/);
});

test('anular: queda con la fecha de la venta, no con la de hoy', () => {
  const app = cargarProyecto({ ahora: '2026-12-24T15:00:00Z' });
  const v = vender(app, [MANGUERA], { fecha: '2026-11-30' });
  anular(app, v.op_id);
  assert.deepEqual(app.filas('libro').map((l) => l[1]), ['2026-11-30', '2026-11-30']);
});

test('inicio: recuerda el último precio del arreglo de manguera', () => {
  const app = cargarProyecto();
  assert.equal(inicio(app).manguera, '');
  vender(app, [MANGUERA]);
  vender(app, [{ ...MANGUERA, precio: 30000 }]);
  vender(app, [{ detalle: 'Tapa', cantidad: 1, precio: 1 }]);
  assert.equal(inicio(app).manguera, 30000);
});

test('falla: entrega uno sin cobrar y queda para reclamar; el proveedor lo repone', () => {
  const app = cargarProyecto();
  const id = producto(app, { nombre: 'A' });
  const f = plano(app.gas.api_cambiarFallado({ op_id: op(), producto_id: id }));
  assert.deepEqual([stock(app, id), caja(app), resultado(app)], [2, 0, 0]);
  assert.deepEqual(inicio(app).fallados.map((x) => x.detalle), ['A']);
  const resolver = (repuesto) => plano(app.gas.api_resolverFalla({ op_id: op(), ref: f.op_id, repuesto }));
  assert.equal(resolver(true).ok, true);
  assert.equal(stock(app, id), 3);
  assert.deepEqual(inicio(app).fallados, []);
  assert.match(resolver(true).error, /ya estaba/);
  assert.match(anular(app, f.op_id).error, /ya estaba/);
  assert.equal(stock(app, id), 3);
});

test('falla: si el proveedor no lo reconoce, el stock no vuelve; anular el cambio sí lo devuelve', () => {
  const app = cargarProyecto();
  const id = producto(app);
  const [f, g] = [1, 2].map(() => app.gas.api_cambiarFallado({ op_id: op(), producto_id: id }).op_id);
  assert.equal(app.gas.api_resolverFalla({ op_id: op(), ref: f, repuesto: false }).ok, true);
  assert.equal(stock(app, id), 1);
  anular(app, g);
  assert.equal(stock(app, id), 2);
});

test('para pedir: con aviso en 5, al bajar de 6 a 5 avisa; vuelve a avisar solo si cruza de nuevo', () => {
  const app = cargarProyecto();
  const id = producto(app, { nombre: 'A', stock: 7, minimo: 5 });
  assert.deepEqual(vender(app, [de(id)]).pedir, []);
  assert.deepEqual(vender(app, [de(id)]).pedir, ['A']);
  assert.deepEqual(vender(app, [de(id)]).pedir, []);
});

test('para pedir: «Ya lo pedí» vale 30 días, se puede deshacer y se borra cuando entra mercadería', () => {
  const app = cargarProyecto({ ahora: '2026-12-24T15:00:00Z' });
  const id = producto(app, { stock: 1 });
  const marcar = (pedido) => app.gas.api_marcarPedido({ op_id: op(), producto_id: id, pedido });
  const pedido = () => app.gas.api_productos().productos[0].pedido;
  const contar = (cantidad) => app.gas.api_ajustarStock({ op_id: op(), producto_id: id, motivo: 'conteo', cantidad });
  assert.equal(pedido(), false);
  marcar(true); assert.equal(pedido(), true);
  marcar(false); assert.equal(pedido(), false);
  marcar(true); contar(0); assert.equal(pedido(), true);
  contar(4); assert.equal(pedido(), false);
  assert.equal(app.gas.pedidoVigente_('2026-11-24', '2026-12-24'), true);
  assert.equal(app.gas.pedidoVigente_('2026-11-23', '2026-12-24'), false);
});

test('después de cientos de operaciones al azar, el stock y la caja cierran; y anular todo deja todo como al principio', () => {
  const app = cargarProyecto();
  const ids = ['A', 'B', 'C'].map((nombre) => producto(app, { nombre, stock: 20 }));
  const esperado = Object.fromEntries(ids.map((id) => [id, 20])), vivas = [];
  let plata = 0, semilla = 11;
  const azar = (t) => (semilla = (semilla * 48271) % 2147483647) % t;
  const deshacer = (v) => { v.items.forEach((i) => { esperado[i.producto_id] += i.cantidad; }); plata -= v.total; };
  for (let k = 0; k < 200; k++) {
    if (azar(3) || !vivas.length) {
      const items = ids.filter(() => azar(2)).map((id) => de(id, azar(3) + 1, (azar(900) + 1) * 100));
      const r = vender(app, items);
      if (!items.length) { assert.equal(r.ok, false); continue; }
      items.forEach((i) => { esperado[i.producto_id] -= i.cantidad; });
      plata += r.total;
      vivas.push({ items, total: r.total, op_id: r.op_id });
    } else {
      const [v] = vivas.splice(azar(vivas.length), 1);
      assert.equal(anular(app, v.op_id).ok, true);
      deshacer(v);
    }
  }
  ids.forEach((id) => assert.equal(stock(app, id), esperado[id]));
  assert.equal(caja(app), plata);
  vivas.forEach((v) => anular(app, v.op_id));
  ids.forEach((id) => assert.equal(stock(app, id), 20));
  assert.deepEqual([caja(app), resultado(app)], [0, 0]);
});

test('respaldo: copia todas las hojas una vez por semana, y si falla lo vuelve a intentar', () => {
  const app = cargarProyecto({ ahora: '2026-12-24T15:00:00Z', destino: 'prueba' });
  producto(app);
  app.planilla.fallarCopia = true;
  assert.equal(app.gas.api_respaldar().ok, false);
  app.planilla.fallarCopia = false;
  assert.deepEqual(plano(app.gas.api_respaldar()), { ok: true, ultimo: '2026-12-24', nuevo: true });
  assert.equal(app.gas.api_respaldar().nuevo, false);
  const [copia, ...otras] = app.planilla.copias;
  assert.equal(otras.length, 0);
  assert.equal(copia.nombre, 'Respaldo App del local PRUEBA 2026-12-24');
  assert.deepEqual(copia.hojas.map((h) => [h.titulo, h.filas.length]), app.planilla.hojas.map((h) => [h.titulo, h.filas.length]));
  app.props.setProperty('RESPALDO', '2026-12-17');
  assert.equal(app.gas.api_respaldar().nuevo, true);
});
