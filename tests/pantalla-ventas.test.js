'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarProyecto } = require('./harness');
const { abrir } = require('./navegador');

const visible = (p) => [...p.window.document.querySelectorAll('.pantalla')].filter((x) => !x.hidden).map((x) => x.id).join();
const boton = (p, caja, texto) => [...p.$(caja).querySelectorAll('button')].find((b) => b.textContent.startsWith(texto));
const tocar = (p, caja, texto) => { const b = boton(p, caja, texto); assert.ok(b, 'no está el botón ' + texto); b.click(); };
const escribir = (p, el, v) => { el.value = v; el.dispatchEvent(new p.window.Event('input', { bubbles: true })); };
const campo = (p, clase, n = 0) => p.$('renglones').querySelectorAll('.' + clase)[n];
const ventas = (p) => p.llamadas.filter((l) => l.fn === 'api_vender');
const stock = (app, i) => app.gas.stockPorProducto_()['semilla-' + i];

function local(...productos) {
  const app = cargarProyecto();
  productos.forEach((d, i) => {
    const r = app.gas.api_guardarProducto({ op_id: 'semilla-' + i, rubro: 'Radiadores', stock: 3, precio: 1000, ...d });
    assert.equal(r.ok, true, r.error);
  });
  return app;
}

test('vender: tocar el producto y el medio de pago alcanza; vuelve a Inicio con la venta y el stock al día', async () => {
  const app = local({ nombre: 'Radiador Gol' });
  const p = await abrir(app);
  p.tocar('ir-vender');
  tocar(p, 'v-productos', 'Radiador Gol');
  assert.equal(p.$('total').textContent, '$\u00a01.000');
  tocar(p, 'medios', 'Efectivo');
  assert.equal(p.$('medios').firstChild.textContent, 'Guardando…');
  await p.esperar();
  assert.equal(visible(p), 'inicio');
  assert.match(p.$('aviso').textContent, /Venta guardada: \$\s1\.000/);
  assert.match(p.$('resumen').textContent, /Hoy: 1 venta por \$\s1\.000/);
  assert.match(p.$('ultimas').textContent, /Radiador GolEfectivo, hoy/);
  assert.equal(stock(app, 0), 2);
  p.tocar('tab-vender');
  assert.equal(p.$('carro').hidden, true);
  assert.match(p.$('v-productos').textContent, /Hay 2/);
  assert.deepEqual(p.errores, []);
});

test('vender: varios productos, cantidad y precio escritos a mano, sin perder el campo mientras se escribe', async () => {
  const app = local({ nombre: 'A' }, { nombre: 'B', stock: 20 });
  const p = await abrir(app);
  p.tocar('tab-vender');
  tocar(p, 'v-productos', 'A');
  tocar(p, 'v-productos', 'B');
  tocar(p, 'v-productos', 'A');
  const cantidad = campo(p, 'cantidad', 1);
  escribir(p, cantidad, '10');
  assert.equal(campo(p, 'cantidad', 1), cantidad);
  escribir(p, campo(p, 'precio', 1), '1.500');
  assert.equal(p.$('total').textContent, '$\u00a017.000');
  tocar(p, 'medios', 'Tarjeta');
  await p.esperar();
  assert.deepEqual([stock(app, 0), stock(app, 1)], [1, 10]);
  assert.equal(app.filas('libro')[0][6], 17000);
});

test('vender: sin stock avisa y deja vender', async () => {
  const app = local({ nombre: 'A', stock: 1 });
  const p = await abrir(app);
  p.tocar('tab-vender');
  tocar(p, 'v-productos', 'A');
  assert.equal(p.$('renglones').querySelector('.mensaje').hidden, true);
  boton(p, 'renglones', '+').click();
  assert.match(p.$('renglones').querySelector('.mensaje').textContent, /queda 1\. Podés venderlo igual/);
  tocar(p, 'medios', 'Efectivo');
  await p.esperar();
  assert.match(p.$('aviso').textContent, /Revisá el stock de A/);
  assert.equal(stock(app, 0), -1);
});

test('vender: sin precio o sin cantidad no se manda, y dice cuál falta', async () => {
  const p = await abrir(local({ nombre: 'A', precio: '' }));
  p.tocar('tab-vender');
  tocar(p, 'v-productos', 'A');
  tocar(p, 'medios', 'Efectivo');
  assert.match(p.$('venta-error').textContent, /el precio de «A»/);
  escribir(p, campo(p, 'precio'), '500');
  escribir(p, campo(p, 'cantidad'), '');
  tocar(p, 'medios', 'Efectivo');
  assert.match(p.$('venta-error').textContent, /la cantidad de «A»/);
  assert.equal(ventas(p).length, 0);
  boton(p, 'renglones', '−').click();
  assert.equal(p.$('carro').hidden, true);
});

test('vender: manguera recuerda el último precio; algo sin cargar se vende igual', async () => {
  const app = local();
  const p = await abrir(app);
  p.tocar('ir-manguera');
  assert.equal(visible(p), 'vender');
  escribir(p, campo(p, 'precio'), '18.000');
  tocar(p, 'medios', 'Efectivo');
  await p.esperar();
  p.tocar('ir-manguera');
  assert.equal(campo(p, 'precio').value, '$\u00a018.000');
  p.tocar('v-otro');
  p.escribir('otro-detalle', 'Tapa');
  p.$('otro').querySelector('button').click();
  assert.match(p.$('otro-error').textContent, /el precio/);
  p.escribir('otro-precio', '2.000');
  p.$('otro').querySelector('button').click();
  assert.equal(p.$('total').textContent, '$\u00a020.000');
  tocar(p, 'medios', 'Transferencia');
  await p.esperar();
  assert.deepEqual(app.filas('items').map((i) => [i[3], i[6]]), [['Arreglo de manguera', 0], ['Arreglo de manguera', 0], ['Tapa', '']]);
});

test('vender: una venta igual a la de recién pide confirmar; otra distinta, no', async () => {
  const app = local({ nombre: 'A', stock: 9 });
  const p = await abrir(app);
  const vender = async (veces = 1) => {
    p.tocar('tab-vender');
    tocar(p, 'v-productos', 'A');
    for (let i = 1; i < veces; i++) boton(p, 'renglones', '+').click();
    tocar(p, 'medios', 'Efectivo');
    await p.esperar();
  };
  await vender();
  await vender();
  assert.match(p.$('venta-error').textContent, /Recién cargaste una venta igual/);
  assert.equal(app.filas('libro').length, 1);
  tocar(p, 'medios', 'Efectivo');
  await p.esperar();
  assert.equal(app.filas('libro').length, 2);
  await vender(2);
  assert.equal(app.filas('libro').length, 3);
});

test('vender: cargar lo de ayer es un toque; otro día pide la fecha', async () => {
  const app = local({ nombre: 'A' });
  const p = await abrir(app);
  p.tocar('tab-vender');
  tocar(p, 'v-productos', 'A');
  tocar(p, 'dias', 'Otro día');
  tocar(p, 'medios', 'Efectivo');
  assert.match(p.$('venta-error').textContent, /qué día/);
  tocar(p, 'dias', 'Ayer');
  tocar(p, 'medios', 'Efectivo');
  await p.esperar();
  assert.equal(app.filas('libro')[0][1], p.window.diaLocal(-1));
  assert.match(p.$('ultimas').textContent, /ayer/);
});

test('vender: con la red cortada queda para reintentar y no se duplica ni se pierde', async () => {
  const app = local({ nombre: 'A' });
  const p = await abrir(app, { limiteMs: 60 });
  p.tocar('tab-vender');
  tocar(p, 'v-productos', 'A');
  p.red.modo = 'sinRespuesta';
  tocar(p, 'medios', 'Efectivo');
  await p.esperar(120);
  assert.match(p.$('pendiente').textContent, /«A»/);
  p.red.modo = 'bien';
  p.tocar('pendiente-reintentar');
  await p.esperar();
  assert.equal(app.filas('libro').length, 1);
  assert.equal(visible(p), 'inicio');
});

test('anular: "Deshacer" apenas se vendió, o con dos toques desde Inicio', async () => {
  const app = local({ nombre: 'A' });
  const p = await abrir(app);
  for (const n of [1, 2]) {
    p.tocar('tab-vender');
    tocar(p, 'v-productos', 'A');
    if (n === 2) boton(p, 'renglones', '+').click();
    tocar(p, 'medios', 'Efectivo');
    await p.esperar();
    if (n === 1) p.tocar('aviso-accion');
    else {
      tocar(p, 'ultimas', 'Anular');
      assert.equal(stock(app, 0), 1, 'el primer toque solo pregunta');
      tocar(p, 'ultimas', '¿Anular?');
    }
    await p.esperar();
    assert.equal(stock(app, 0), 3);
    assert.match(p.$('aviso').textContent, /Anulado/);
    assert.match(p.$('resumen').textContent, /0 ventas/);
  }
  assert.equal(boton(p, 'ultimas', 'Anular'), undefined);
  assert.deepEqual(p.errores, []);
});

test('para pedir: Inicio avisa, la lista ordena primero lo que no hay, y «Ya lo pedí» lo saca del aviso', async () => {
  const app = local({ nombre: 'Queda uno', stock: 1 }, { nombre: 'Sobra', stock: 9 }, { nombre: 'Sin nada', stock: 0 });
  const p = await abrir(app);
  assert.match(p.$('pedir-texto').textContent, /2 productos\. 1 sin stock, 1 por terminarse/);
  p.tocar('pedir-ver');
  assert.equal(visible(p), 'lista');
  const nombres = () => [...p.$('productos').querySelectorAll('.fila b')].map((b) => b.textContent);
  assert.deepEqual(nombres(), ['Sin nada', 'Queda uno']);
  tocar(p, 'productos', 'Ya lo pedí');
  await p.esperar();
  assert.deepEqual(nombres(), ['Queda uno', 'Sin nada']);
  assert.match(p.$('pedir-texto').textContent, /1 producto\. 1 por terminarse/);
  tocar(p, 'productos', 'Pedido');
  await p.esperar();
  assert.match(p.$('pedir-texto').textContent, /2 productos/);
});

test('falla: desde la ficha descuenta y queda en Inicio hasta que se resuelve', async () => {
  const app = local({ nombre: 'A' });
  const p = await abrir(app);
  p.tocar('tab-stock');
  tocar(p, 'productos', 'A');
  p.tocar('fallado');
  p.tocar('fallado');
  await p.esperar();
  assert.equal(stock(app, 0), 2);
  p.tocar('tab-inicio');
  assert.match(p.$('fallados').textContent, /reclamarle al proveedor: A/);
  tocar(p, 'fallados', 'Me lo repusieron');
  await p.esperar();
  assert.equal(stock(app, 0), 3);
  assert.equal(p.$('fallados').children.length, 0);
});

test('navegación: el botón "atrás" del teléfono vuelve a la pantalla anterior', async () => {
  const p = await abrir(local({ nombre: 'A' }));
  p.tocar('tab-stock');
  tocar(p, 'productos', 'A');
  p.tocar('vender-este');
  assert.equal(visible(p), 'vender');
  const h = p.window.google.script.history;
  assert.deepEqual(h.pila.map((e) => e.pantalla), ['lista', 'detalle', 'vender']);
  h.alVolver({ state: { pantalla: 'detalle' } });
  assert.equal(visible(p), 'detalle');
  assert.equal(p.$('titulo').textContent, 'Stock');
  h.alVolver({ state: null });
  assert.equal(visible(p), 'inicio');
  assert.equal(p.window.document.querySelector('[aria-current]').id, 'tab-inicio');
});
