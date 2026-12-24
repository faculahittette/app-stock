'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarProyecto, plano } = require('./harness');

let n = 0;
const op = () => 'op-ayuda-' + (++n);
const ok = (r) => { assert.equal(r.ok, true, r.error); return plano(r); };
const nuevo = (o) => cargarProyecto({ ahora: '2026-12-24T15:00:00Z', ...o });
const producto = (app, d = {}) => ok(app.gas.api_guardarProducto(
  { op_id: op(), rubro: 'Radiadores', nombre: 'Radiador ' + n, stock: 3, costo: 1000, precio: 1700, ...d })).id;
const inicio = (app) => ok(app.gas.api_inicio());
const ficha = (app, id) => ok(app.gas.api_productos()).productos.find((p) => p.id === id);
const stock = (app, id) => app.gas.stockPorProducto_()[id];

test('inicio: resume la ganancia del mes y la caja; sin ver costos no los manda', () => {
  const app = nuevo();
  const id = producto(app, { costo: 100000, precio: 169400 });
  ok(app.gas.api_vender({ op_id: op(), medio: 'Efectivo', items: [{ producto_id: id, cantidad: 1, precio: 169400 }] }));
  assert.deepEqual(inicio(app).mes, { ganancia: 40000, sinDato: 0, caja: 169400, contada: false });
  const sinCostos = nuevo({ costosOcultos: true }).comoUsuario('hijo@test.com');
  assert.equal(inicio(sinCostos).mes, undefined);
});

test('proveedor: lo anota la compra, se puede cambiar a mano y anular la compra lo devuelve', () => {
  const app = nuevo();
  const id = producto(app, { nombre: 'A', proveedor: 'Viejo' });
  const c = ok(app.gas.api_comprar({ op_id: op(), medio: 'Efectivo', factura: 'con_iva', proveedor: 'Sur',
    items: [{ producto_id: id, cantidad: 1, importe: 1210 }] }));
  assert.equal(ficha(app, id).proveedor, 'Sur');
  ok(app.gas.api_anular({ op_id: op(), ref: c.op_id }));
  assert.equal(ficha(app, id).proveedor, 'Viejo');
  ok(app.gas.api_comprar({ op_id: op(), medio: 'Efectivo', factura: 'con_iva', items: [{ producto_id: id, cantidad: 1, importe: 1210 }] }));
  assert.equal(ficha(app, id).proveedor, 'Viejo', 'una compra sin proveedor no lo borra');
});

test('no había: se anota con un toque, se agrupa por lo pedido y se puede borrar', () => {
  const app = nuevo();
  for (const detalle of ['Radiador Uno', 'radiador  uno', 'Electro Ka']) ok(app.gas.api_anotarPerdido({ op_id: op(), detalle }));
  assert.deepEqual(inicio(app).perdidos, [{ detalle: 'Electro Ka', veces: 1 }, { detalle: 'Radiador Uno', veces: 2 }]);
  ok(app.gas.api_borrarPerdido({ op_id: op(), detalle: 'Radiador Uno' }));
  assert.deepEqual(inicio(app).perdidos, [{ detalle: 'Electro Ka', veces: 1 }]);
  assert.equal(app.gas.api_anotarPerdido({ op_id: op(), detalle: '  ' }).ok, false);
});

test('presupuesto: no toca stock ni plata; al venderlo descuenta, y no se puede vender dos veces', () => {
  const app = nuevo();
  const id = producto(app, { nombre: 'A' });
  const items = [{ producto_id: id, cantidad: 2, precio: 1500 }, { detalle: 'Tapa', cantidad: 1, precio: 100 }];
  const p = ok(app.gas.api_presupuestar({ op_id: op(), items }));
  assert.equal(p.total, 3100);
  assert.deepEqual([stock(app, id), app.filas('libro').length], [3, 0]);
  const [guardado] = inicio(app).presupuestos;
  assert.deepEqual(guardado.items.map((i) => [i.detalle, i.cantidad, i.precio]), [['A', 2, 1500], ['Tapa', 1, 100]]);
  const vender = () => app.gas.api_vender({ op_id: op(), medio: 'Efectivo', items, presupuesto: p.op_id });
  ok(vender());
  assert.deepEqual([stock(app, id), inicio(app).presupuestos.length], [1, 0]);
  assert.match(vender().error, /ya no está/);
  assert.equal(stock(app, id), 1);
});

test('presupuesto: si se anula la venta vuelve a quedar pendiente, y se puede borrar', () => {
  const app = nuevo();
  const items = [{ detalle: 'Tapa', cantidad: 1, precio: 100 }];
  const p = ok(app.gas.api_presupuestar({ op_id: op(), items }));
  const v = ok(app.gas.api_vender({ op_id: op(), medio: 'Efectivo', items, presupuesto: p.op_id }));
  ok(app.gas.api_anular({ op_id: op(), ref: v.op_id }));
  assert.equal(inicio(app).presupuestos.length, 1);
  ok(app.gas.api_borrarPresupuesto({ op_id: op(), ref: p.op_id }));
  assert.equal(inicio(app).presupuestos.length, 0);
});

test('precios: cambia de a muchos solo lo que se vio, y si algo cambió no toca nada', () => {
  const app = nuevo();
  const [a, b] = [producto(app, { nombre: 'A', precio: 1000 }), producto(app, { nombre: 'B', precio: 2000 })];
  const cambiar = (cambios) => app.gas.api_cambiarPrecios({ op_id: op(), cambios });
  ok(cambiar([{ producto_id: a, antes: 1000, precio: 1500 }, { producto_id: b, antes: 2000, precio: 2500 }]));
  assert.deepEqual([ficha(app, a).precio, ficha(app, b).precio], [1500, 2500]);
  const r = cambiar([{ producto_id: a, antes: 1500, precio: 9000 }, { producto_id: b, antes: 2000, precio: 9000 }]);
  assert.match(r.error, /cambiaron/);
  assert.equal(ficha(app, a).precio, 1500);
  assert.equal(cambiar([]).ok, false);
  assert.equal(cambiar([{ producto_id: a, antes: 1500, precio: 0 }]).ok, false);
});

test('precios: redondea según el tamaño del precio, para arriba al subir y para abajo al bajar', () => {
  const casos = [[800, -5, 760], [300, 5, 320], [1000, 10, 1100], [9999, 1, 10500], [10200, -5, 9600],
    [100000, 10, 110000], [100000, -10, 90000], [100100, 10, 110500], [100100, -10, 90000]];
  const app = nuevo();
  for (const [precio, pct, queda] of casos) assert.equal(app.gas.precioConAumento_(precio, pct), queda, precio + ' ' + pct);
});
