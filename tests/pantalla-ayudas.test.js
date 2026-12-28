'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarProyecto } = require('./harness');
const { abrir } = require('./navegador');

const visible = (p) => [...p.window.document.querySelectorAll('.pantalla')].filter((x) => !x.hidden).map((x) => x.id).join();
const boton = (p, caja, texto) => [...p.$(caja).querySelectorAll('button')].find((b) => b.textContent.startsWith(texto));
const tocar = (p, caja, texto) => { const b = boton(p, caja, texto); assert.ok(b, 'no está el botón ' + texto); b.click(); };
const escribir = (p, id, v) => { p.escribir(id, v); p.$(id).dispatchEvent(new p.window.Event('input', { bubbles: true })); };
const textoDe = (a) => decodeURIComponent(a.href.split('?text=')[1]);
const productos = (app) => app.gas.api_productos().productos;

function local(...lista) {
  const app = cargarProyecto();
  lista.forEach((d, i) => {
    const r = app.gas.api_guardarProducto({ op_id: 'semilla-' + i, rubro: 'Radiadores', stock: 3, costo: 100, precio: 1000, ...d });
    assert.equal(r.ok, true, r.error);
  });
  return app;
}

test('inicio: muestra el mes, con la mercadería al costo; sin ver costos no aparece', async () => {
  const p = await abrir(local({ nombre: 'A' }, { nombre: 'B', costo: '' }));
  assert.equal(p.$('este-mes').hidden, false);
  assert.match(p.$('mes-resumen').textContent, /Ganaste, sin IVA\$\s0Efectivo en la cajaSin contarMercadería, al costo\$\s300/);
  assert.match(p.$('mes-sin-dato').textContent, /1 producto sin costo/);
  const otro = await abrir(cargarProyecto({ costosOcultos: true }).comoUsuario('hijo@test.com'));
  assert.equal(otro.$('este-mes').hidden, true);
  assert.deepEqual(p.errores, []);
});

test('presupuesto: se arma como una venta, se manda por WhatsApp y con dos toques queda vendido', async () => {
  const app = local({ nombre: 'Radiador Sandero', precio: 254500 });
  const p = await abrir(app);
  p.tocar('tab-vender');
  tocar(p, 'v-productos', 'Radiador Sandero');
  p.tocar('presupuestar');
  await p.esperar(80);
  assert.equal(visible(p), 'presupuestos');
  assert.equal(textoDe(p.$('pr-lista').querySelector('a')),
    'Hola, te paso el presupuesto:\n1 Radiador Sandero: $\u00a0254.500\nTotal: $\u00a0254.500 (IVA incluido). Válido por 7 días.');
  assert.equal(app.filas('libro').length, 0);
  tocar(p, 'pr-lista', 'Se vendió');
  assert.equal(visible(p), 'vender');
  assert.equal(p.$('de-presupuesto').hidden, false);
  tocar(p, 'medios', 'Efectivo');
  await p.esperar(80);
  assert.equal(app.filas('libro').length, 1);
  assert.equal(p.$('pr-lista').children.length, 0);
  assert.equal(p.$('ir-presupuestos').hidden, true);
  assert.deepEqual(p.errores, []);
});

test('no había: con algo buscado es un toque; en «Para pedir» se ve, se borra y se manda la lista por proveedor', async () => {
  const app = local({ nombre: 'A', stock: 0, proveedor: 'Sur' }, { nombre: 'B', stock: 1 });
  const p = await abrir(app);
  p.tocar('tab-vender');
  escribir(p, 'v-buscar', 'radiador uno');
  p.tocar('v-no-habia');
  await p.esperar(80);
  assert.match(p.$('aviso').textContent, /te pidieron «radiador uno»/);
  p.tocar('pedir-ver');
  const enlaces = [...p.$('mandar').querySelectorAll('a')];
  assert.deepEqual(enlaces.map((a) => a.textContent), ['Mandar los demás por WhatsApp (1)', 'Mandar a Sur por WhatsApp (1)']);
  assert.equal(textoDe(enlaces[1]), 'Hola, necesito reponer:\n- 2 x A');
  assert.match(p.$('perdidos-lista').textContent, /radiador uno1 vez/);
  tocar(p, 'perdidos-lista', 'Borrar');
  await p.esperar(80);
  assert.equal(p.$('perdidos').hidden, true);
  assert.deepEqual(p.errores, []);
});

test('precios: muestra cómo quedan antes de cambiar, y se puede deshacer', async () => {
  const app = local({ nombre: 'A', marca: 'Valeo' }, { nombre: 'B' });
  const p = await abrir(app);
  p.tocar('tab-stock');
  p.tocar('ir-precios');
  tocar(p, 'pp-por', 'Marca');
  tocar(p, 'pp-valores', 'Valeo');
  escribir(p, 'pp-porcentaje', '20');
  assert.match(p.$('pp-vista').textContent, /AHoy \$\s1\.000\$\s1\.200/);
  p.tocar('pp-guardar');
  p.tocar('pp-guardar');
  await p.esperar(80);
  assert.deepEqual(productos(app).map((x) => x.precio), [1200, 1000]);
  p.tocar('aviso-accion');
  await p.esperar(80);
  assert.deepEqual(productos(app).map((x) => x.precio), [1000, 1000]);
  assert.match(p.$('aviso').textContent, /como estaban/);
  assert.deepEqual(p.errores, []);
});
