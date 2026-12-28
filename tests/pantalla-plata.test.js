'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarProyecto } = require('./harness');
const { abrir } = require('./navegador');

const visible = (p) => [...p.window.document.querySelectorAll('.pantalla')].filter((x) => !x.hidden).map((x) => x.id).join();
const boton = (p, caja, texto) => [...p.$(caja).querySelectorAll('button')].find((b) => b.textContent.startsWith(texto));
const tocar = (p, caja, texto) => { const b = boton(p, caja, texto); assert.ok(b, 'no está el botón ' + texto); b.click(); };
const escribir = (p, el, v) => { el.value = v; el.dispatchEvent(new p.window.Event('input', { bubbles: true })); };
const campo = (p, clase, n = 0) => p.$('c-renglones').querySelectorAll('.' + clase)[n];
const stock = (app, i) => app.gas.stockPorProducto_()['semilla-' + i];
const productos = (app) => app.gas.api_productos().productos;

function local(...lista) {
  const app = cargarProyecto();
  lista.forEach((d, i) => {
    const r = app.gas.api_guardarProducto({ op_id: 'semilla-' + i, rubro: 'Radiadores', stock: 3, costo: 1000, precio: 1700, ...d });
    assert.equal(r.ok, true, r.error);
  });
  return app;
}

test('comprar: varios productos con cantidad y costo, uno nuevo, y propone el precio', async () => {
  const app = local({ nombre: 'A' }, { nombre: 'B' });
  const p = await abrir(app);
  p.tocar('ir-comprar');
  assert.equal(visible(p), 'comprar');
  tocar(p, 'c-productos', 'A');
  tocar(p, 'c-productos', 'B');
  assert.equal(campo(p, 'importe').value, '$\u00a01.000', 'trae el último costo');
  assert.equal(p.$('c-renglones').querySelector('.marca').hidden, true, 'sin cambio de costo no propone precio');
  escribir(p, campo(p, 'cantidad'), '10');
  escribir(p, campo(p, 'importe'), '2.000');
  assert.match(p.$('c-renglones').querySelector('.marca').textContent, /Vender a \$\s3\.500 \(hoy \$\s1\.700\)/);
  p.tocar('c-nuevo');
  p.escribir('c-otro-nombre', 'Radiador Uno');
  tocar(p, 'c-otro-rubros', 'Radiadores');
  p.$('c-otro').querySelector('button.secundario:last-child').click();
  tocar(p, 'c-medios', 'Efectivo');
  assert.match(p.$('compra-error').textContent, /el costo de «Radiador Uno»/);
  escribir(p, campo(p, 'importe', 2), '500');
  assert.equal(p.$('c-total').textContent, '$\u00a026.015');
  p.escribir('c-proveedor', 'Sur');
  tocar(p, 'c-medios', 'Efectivo');
  await p.esperar(80);
  assert.equal(visible(p), 'inicio');
  assert.match(p.$('aviso').textContent, /Compra guardada: \$\s26\.015\. Entraron 12 unidades/);
  assert.deepEqual([stock(app, 0), stock(app, 1)], [13, 4]);
  assert.deepEqual(productos(app).map((x) => x.precio), [3500, 1700, 1000]);
  assert.match(p.$('ultimas').textContent, /Compra, Efectivo, hoy− \$\s26\.015/);
  assert.deepEqual(p.errores, []);
});

test('comprar: «Corregir» deja la compra cargada para arreglarla', async () => {
  const app = local({ nombre: 'A' });
  const p = await abrir(app);
  p.tocar('tab-comprar');
  tocar(p, 'c-productos', 'A');
  escribir(p, campo(p, 'cantidad'), '5');
  tocar(p, 'c-factura', 'Sin factura');
  tocar(p, 'c-medios', 'Transferencia');
  await p.esperar(80);
  assert.equal(stock(app, 0), 8);
  tocar(p, 'ultimas', 'Corregir');
  assert.equal(visible(p), 'comprar');
  assert.equal(stock(app, 0), 8, 'hasta guardar no cambia nada');
  assert.match(p.$('c-corrigiendo').textContent, /Estás corrigiendo/);
  assert.equal(campo(p, 'cantidad').value, '5');
  assert.equal(p.$('c-factura').querySelector('[aria-pressed=true]').textContent, 'Sin factura');
  escribir(p, campo(p, 'cantidad'), '2');
  tocar(p, 'c-medios', 'Transferencia');
  await p.esperar(80);
  assert.equal(stock(app, 0), 5);
  assert.equal(p.$('c-corrigiendo').hidden, true);
  assert.deepEqual(p.errores, []);
});

test('vender: «Corregir» no borra nada hasta guardar, y devuelve lo que se estaba armando', async () => {
  const app = local({ nombre: 'A' });
  const p = await abrir(app);
  p.tocar('tab-vender');
  tocar(p, 'v-productos', 'A');
  tocar(p, 'medios', 'Efectivo');
  await p.esperar(80);
  p.tocar('tab-vender');
  p.tocar('v-manguera');
  p.tocar('tab-inicio');
  tocar(p, 'ultimas', 'Corregir');
  assert.equal(visible(p), 'vender');
  assert.equal(stock(app, 0), 2);
  assert.equal(p.$('total').textContent, '$\u00a01.700');
  tocar(p, 'v-corrigiendo', 'Dejar como estaba');
  assert.match(p.$('renglones').textContent, /Arreglo de manguera/, 'vuelve lo que se estaba armando');
  p.tocar('tab-inicio');
  tocar(p, 'ultimas', 'Corregir');
  tocar(p, 'medios', 'Tarjeta');
  await p.esperar(80);
  assert.match(p.$('aviso').textContent, /Corregida/);
  assert.equal(app.filas('libro').filter((l) => l[3] === 'venta').length, 2);
  assert.equal(stock(app, 0), 2);
  assert.deepEqual(p.errores, []);
});

test('gasté: tocar el concepto, escribir el monto y el medio; el de todos los meses se paga con un toque', async () => {
  const app = local();
  assert.equal(app.gas.api_anotarSalida({ op_id: 'alquiler-viejo', tipo: 'gasto', detalle: 'Alquiler', monto: 420000,
    medio: 'Transferencia', fecha: '2026-01-05', repite: true }).ok, true);
  const p = await abrir(app);
  p.tocar('ir-gasto');
  tocar(p, 'g-conocidos', 'Luz');
  p.escribir('g-monto', '61.000');
  tocar(p, 'g-medios', 'Efectivo');
  await p.esperar(80);
  assert.equal(visible(p), 'inicio');
  assert.match(p.$('aviso').textContent, /Guardado: Luz, \$\s61\.000/);
  assert.match(p.$('fijos').textContent, /Pagaste Alquiler/);
  tocar(p, 'fijos', 'Sí, lo mismo');
  await p.esperar(80);
  assert.equal(p.$('fijos').children.length, 0);
  assert.deepEqual(app.filas('libro').map((l) => l[6]), [-420000, -61000, -420000]);
  assert.deepEqual(p.errores, []);
});

test('plata: muestra el mes, anota un retiro, cuenta la caja y anula desde la lista', async () => {
  const app = local({ nombre: 'A' });
  app.gas.api_vender({ op_id: 'venta-vieja', medio: 'Efectivo', items: [{ producto_id: 'semilla-0', cantidad: 1, precio: 1210 }] });
  const p = await abrir(app);
  const resumen = () => p.$('p-resumen').textContent;
  p.tocar('tab-plata');
  await p.esperar();
  assert.match(resumen(), /Entró\$\s1\.210Salió\$\s0Entró menos salió\$\s1\.210Ganaste, sin IVA\$\s0/);
  assert.equal(p.$('mes-anterior').disabled, true);
  p.tocar('p-retiro');
  p.escribir('g-monto', '200');
  tocar(p, 'g-medios', 'Efectivo');
  await p.esperar(80);
  p.tocar('tab-plata');
  await p.esperar();
  assert.match(resumen(), /Salió\$\s200/);
  p.escribir('contado', '1.500');
  p.tocar('caja-guardar');
  await p.esperar(80);
  assert.match(p.$('aviso').textContent, /plata inicial/);
  assert.match(p.$('caja-texto').textContent, /\$\s1\.500/);
  tocar(p, 'p-filtro', 'Entró');
  tocar(p, 'p-dias', 'Anular');
  tocar(p, 'p-dias', '¿Anular?');
  await p.esperar(80);
  assert.match(resumen(), /Entró\$\s0/);
  assert.equal(stock(app, 0), 3);
  assert.deepEqual(p.errores, []);
});

test('una carga nueva deja la corrección: ni el presupuesto ni «Vendí» ni «Compré» pisan la venta vieja', async () => {
  const app = local({ nombre: 'A', stock: 9 });
  app.gas.api_vender({ op_id: 'venta-vieja', medio: 'Efectivo', items: [{ producto_id: 'semilla-0', cantidad: 1, precio: 1700 }] });
  app.gas.api_presupuestar({ op_id: 'presupuesto-1', items: [{ producto_id: 'semilla-0', cantidad: 1, precio: 800 }] });
  app.gas.api_comprar({ op_id: 'compra-vieja', medio: 'Efectivo', factura: 'sin_factura', items: [{ producto_id: 'semilla-0', cantidad: 1, importe: 10 }] });
  const p = await abrir(app);
  const corregirVenta = () => { p.tocar('tab-inicio'); [...p.$('ultimas').children].at(-1).querySelector('button').click(); };
  for (const entrada of ['ir-vender', 'ir-manguera']) {
    corregirVenta();
    p.tocar('tab-inicio');
    p.tocar(entrada);
    assert.equal(p.$('v-corrigiendo').hidden, true, entrada);
  }
  corregirVenta();
  p.tocar('tab-stock');
  tocar(p, 'productos', 'A');
  p.tocar('vender-este');
  assert.equal(p.$('v-corrigiendo').hidden, true, 'vender desde Stock');
  p.tocar('tab-inicio');
  tocar(p, 'ultimas', 'Corregir');
  p.tocar('tab-inicio');
  p.tocar('ir-comprar');
  assert.equal(p.$('c-corrigiendo').hidden, true, 'Compré');
  corregirVenta();
  p.tocar('tab-inicio');
  p.tocar('ir-presupuestos');
  tocar(p, 'pr-lista', 'Se vendió');
  assert.equal(p.$('v-corrigiendo').hidden, true);
  tocar(p, 'medios', 'Efectivo');
  await p.esperar(80);
  assert.equal(app.gas.api_inicio().hoy.ventas, 2);
  assert.deepEqual(p.errores, []);
});

test('gasto con factura A: sugiere el IVA y se puede cambiar; y el proveedor no pisa lo elegido', async () => {
  const app = local({ nombre: 'A' });
  const p = await abrir(app, { guardado: { 'factura:Sur': '"sin_factura"' } });
  p.tocar('ir-gasto');
  tocar(p, 'g-conocidos', 'Internet');
  escribir(p, p.$('g-monto'), '12.100');
  p.tocar('g-factura');
  assert.equal(p.$('g-iva').value, '2.100');
  tocar(p, 'g-medios', 'Efectivo');
  await p.esperar(80);
  assert.equal(app.filas('libro')[0][9], 2100);
  p.tocar('tab-comprar');
  tocar(p, 'c-productos', 'A');
  tocar(p, 'c-factura', 'Con IVA');
  p.escribir('c-proveedor', 'Sur');
  p.$('c-proveedor').dispatchEvent(new p.window.Event('change'));
  assert.equal(p.$('c-factura').querySelector('[aria-pressed=true]').textContent, 'Con IVA');
  assert.deepEqual(p.errores, []);
});

test('sin ver costos no está la pestaña Plata y la compra no propone precios', async () => {
  const app = cargarProyecto({ costosOcultos: true }).comoUsuario('hijo@test.com');
  const p = await abrir(app);
  assert.equal(p.$('tab-plata').hidden, true);
  assert.deepEqual(p.errores, []);
});
