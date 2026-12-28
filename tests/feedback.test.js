'use strict';
/** Lo que aparecio probando la app de prueba el 28/12. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarProyecto, plano } = require('./harness');
const { abrir } = require('./navegador');

let n = 0;
const op = () => 'op-feedback-' + (++n);
const ok = (r) => { assert.equal(r.ok, true, r.error); return plano(r); };
const nuevo = (o = {}) => cargarProyecto({ ahora: '2026-12-28T15:00:00Z', ...o });
const producto = (app, d = {}) => ok(app.gas.api_guardarProducto({ op_id: op(), rubro: 'Radiadores', nombre: 'A', stock: 5, precio: 1000, ...d })).id;
const lecturas = (app, fn) => { const antes = app.planilla.lecturas; fn(); return app.planilla.lecturas - antes; };
const boton = (p, caja, texto) => [...p.$(caja).querySelectorAll('button')].find((b) => b.textContent.startsWith(texto));

test('cuota: cada pantalla lee la planilla una vez, y guardar a lo sumo dos', () => {
  const app = nuevo();
  const id = producto(app);
  for (const api of ['api_inicio', 'api_productos', 'api_plata']) assert.equal(lecturas(app, () => ok(app.gas[api]())), 1, api);
  assert.ok(lecturas(app, () => ok(app.gas.api_vender({ op_id: op(), medio: 'Efectivo', items: [{ producto_id: id, cantidad: 1, precio: 5 }] }))) <= 2);
  assert.equal(ok(app.gas.api_productos()).productos[0].stock, 4);
});

test('cuota: si Google pide esperar, reintenta; si sigue, lo dice en castellano', () => {
  const app = nuevo();
  producto(app);
  app.planilla.sinCuota = 2;
  ok(app.gas.api_productos());
  assert.equal(app.estado.esperas.length, 2);
  app.planilla.sinCuota = 99;
  const r = app.gas.api_productos();
  assert.equal(r.ok, false);
  assert.match(r.error, /esperar/);
});

test('autoprueba: se corre de a una, para no pasarse del tiempo ni de la cuota', () => {
  const app = nuevo({ destino: 'prueba' });
  app.comoUsuario('admin@test.com');
  const r = ok(app.gas.api_autoprueba({ cual: 0 }));
  assert.equal(r.pruebas.length, 1);
  assert.ok(r.total > 1);
  for (let cual = 1; cual < r.total; cual++) assert.equal(ok(app.gas.api_autoprueba({ cual })).pruebas[0].paso, true, String(cual));
});

test('autoprueba: lo que deja una corrida cortada no aparece en productos ni en la caja', () => {
  const app = nuevo();
  const id = producto(app, { nombre: 'Autoprueba 0123abcd' });
  ok(app.gas.api_vender({ op_id: op(), medio: 'Efectivo', items: [{ producto_id: id, cantidad: 1, precio: 1000 }] }));
  assert.deepEqual(ok(app.gas.api_productos()).productos, []);
  const p = ok(app.gas.api_plata({}));
  assert.deepEqual([p.entro, p.caja, p.ganancia], [0, 0, 0]);
});

test('caja: el movimiento muestra lo que se contó, no la diferencia', () => {
  const app = nuevo();
  ok(app.gas.api_anotarSalida({ op_id: op(), tipo: 'retiro', monto: 79000, medio: 'Efectivo' }));
  ok(app.gas.api_contarCaja({ op_id: op(), contado: 500000 }));
  ok(app.gas.api_contarCaja({ op_id: op(), contado: 498000 }));
  const detalles = ok(app.gas.api_inicio()).ultimas.slice(0, 2).map((m) => m.detalle.replace(/\u00a0/g, ' '));
  assert.deepEqual(detalles, ['Caja contada: $ 498.000, faltaban $ 2.000', 'Caja contada: $ 500.000 (plata inicial)']);
});

test('confirmar: el botón que todavía no tenía texto lo recupera, y da tiempo a leer', async () => {
  const app = nuevo();
  producto(app);
  const p = await abrir(app);
  let espera;
  const real = p.window.setTimeout;
  let desarmar;
  p.window.setTimeout = (f, ms) => { if (ms >= 8000) { espera = ms; desarmar = f; return 0; } return real(f, ms); };
  p.tocar('tab-stock');
  p.tocar('ir-precios');
  p.escribir('pp-porcentaje', '10');
  p.$('pp-porcentaje').dispatchEvent(new p.window.Event('input'));
  p.tocar('pp-guardar');
  assert.ok(espera >= 8000, 'espera ' + espera);
  desarmar();
  assert.equal(p.$('pp-guardar').textContent, 'Cambiar 1 precio');
  assert.deepEqual(p.errores, []);
});

test('después de guardar avisa que está actualizando, en vez de mostrar lo de antes como cierto', async () => {
  const app = nuevo();
  producto(app);
  const p = await abrir(app);
  p.tocar('tab-vender');
  boton(p, 'v-productos', 'A').click();
  p.red.modo = 'sinRespuesta';
  p.window.document.dispatchEvent(new p.window.CustomEvent('actualizar'));
  assert.equal(p.$('pr-vacio').hidden, true);
  assert.equal(p.$('pr-actualizando').hidden, false);
  p.tocar('tab-inicio');
  assert.equal(p.$('resumen').textContent, 'Actualizando…');
});

test('«¿Cuándo fue?» está antes de los botones que guardan', async () => {
  const p = await abrir(nuevo());
  for (const [dias, medios] of [['dias', 'medios'], ['c-dias', 'c-medios'], ['g-dias', 'g-medios']]) {
    assert.ok(p.$(dias).compareDocumentPosition(p.$(medios)) & p.window.Node.DOCUMENT_POSITION_FOLLOWING, dias);
  }
});

test('retiro sin tarjeta; al corregir queda marcado cómo se había pagado; la plata se escribe con puntos', async () => {
  const app = nuevo();
  const id = producto(app);
  ok(app.gas.api_vender({ op_id: op(), medio: 'Transferencia', items: [{ producto_id: id, cantidad: 1, precio: 1000 }] }));
  const p = await abrir(app);
  const medios = () => [...p.$('g-medios').children].map((b) => b.textContent);
  p.window.anotarSalida('retiro');
  assert.deepEqual(medios(), ['Efectivo', 'Transferencia', 'Mercado Pago']);
  p.escribir('g-monto', '125000');
  p.$('g-monto').dispatchEvent(new p.window.FocusEvent('focusout', { bubbles: true }));
  assert.equal(p.$('g-monto').value, '125.000');
  p.window.anotarSalida('gasto', { detalle: 'Luz' });
  assert.equal(medios().length, 4);
  p.tocar('tab-inicio');
  boton(p, 'ultimas', 'Corregir').click();
  assert.deepEqual([...p.$('medios').querySelectorAll('[aria-pressed=true]')].map((b) => b.textContent), ['Transferencia']);
  boton(p, 'v-corrigiendo', 'Dejar').click();
  assert.equal(p.$('medios').querySelectorAll('[aria-pressed=true]').length, 0);
  assert.deepEqual(p.errores, []);
});
