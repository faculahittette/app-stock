'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarProyecto, plano } = require('./harness');

const ID = 'op-00000001';
const cargar = (app, nombre = 'Radiador', op_id = ID) =>
  plano(app.gas.api_guardarProducto({ op_id, rubro: 'Radiadores', nombre, stock: 2 }));

test('guardar: escribe el producto, su stock y la operación, con usuario, fecha y mes', () => {
  const app = cargarProyecto({ ahora: '2026-12-24T15:00:00Z' });
  assert.deepEqual(cargar(app), { ok: true, id: ID });
  assert.deepEqual(app.filas('productos'), [[ID, 'Radiadores', 'Radiador', '', '', '', '', '', 1, true, '', '', '']]);
  assert.deepEqual(app.filas('stock_mov'), [[ID, '2026-12-24', ID, 2, 'conteo', '', 'dueno@test.com']]);
  assert.deepEqual(app.filas('operaciones')[0].slice(0, 6),
    [ID, 'producto', '2026-12-24', '2026-12', '2026-12-24 12:00:00', 'dueno@test.com']);
});

test('guardar: el mismo op_id dos veces guarda una sola y responde lo mismo', () => {
  const app = cargarProyecto();
  assert.deepEqual(cargar(app), cargar(app));
  assert.equal(app.filas('productos').length, 1);
  assert.equal(app.filas('operaciones').length, 1);
});

test('guardar: Google guardó pero la respuesta se perdió; reintentar no duplica', () => {
  const app = cargarProyecto();
  app.gas.api_productos();                      // las hojas ya existen
  app.planilla.fallarDespues = true;
  const r = cargar(app);
  assert.equal(r.ok, false);
  assert.equal(r.incierto, true);
  assert.equal(cargar(app).ok, true);
  assert.equal(app.filas('productos').length, 1);
});

test('guardar: si Google falla antes de guardar, no queda nada y reintentar guarda', () => {
  const app = cargarProyecto();
  app.gas.api_productos();
  app.planilla.fallarAntes = true;
  assert.equal(cargar(app).incierto, true);
  assert.equal(app.filas('productos').length + app.filas('operaciones').length, 0);
  assert.equal(cargar(app).ok, true);
  assert.equal(app.filas('productos').length, 1);
});

test('guardar: el mismo op_id con otros datos avisa en vez de perder el cambio en silencio', () => {
  const app = cargarProyecto();
  cargar(app, 'uno');
  const r = cargar(app, 'dos');
  assert.match(r.error, /otros datos/);
  assert.equal(r.incierto, false);
  assert.equal(app.filas('productos').length, 1);
});

test('guardar: con el lock ocupado no escribe y la app puede reintentar', () => {
  const app = cargarProyecto();
  app.gas.api_productos();
  app.estado.lockOcupado = true;
  const r = cargar(app);
  assert.match(r.error, /Esperá/);
  assert.equal(r.incierto, true);
  assert.equal(app.filas('productos').length, 0);
});

test('guardar: el lock se libera siempre, también si falla', () => {
  const app = cargarProyecto();
  app.gas.api_productos();
  app.planilla.fallarAntes = true;
  cargar(app); cargar(app); cargar(app, 'x', 'mal');
  assert.ok(app.estado.tomas > 0);
  assert.equal(app.estado.tomas, app.estado.liberaciones);
});

test('guardar: vacío o muy largo se rechaza con un mensaje claro y sin escribir', () => {
  const app = cargarProyecto();
  for (const t of ['', '   ', 'x'.repeat(81)]) {
    const r = cargar(app, t);
    assert.equal(r.ok, false);
    assert.equal(r.incierto, false);
  }
  assert.equal(app.planilla.accesos, 0);
});

test('guardar: un op_id ausente o raro se rechaza', () => {
  const app = cargarProyecto();
  for (const id of [undefined, '', 'corto', 'a'.repeat(65), 'con espacios ']) {
    assert.equal(app.gas.api_guardarProducto({ op_id: id, rubro: 'Otros', nombre: 'x' }).ok, false);
  }
  assert.equal(app.gas.api_guardarProducto().ok, false);
  assert.equal(app.filas('productos').length, 0);
});

test('errores: lo técnico va al log; a la persona, un texto que entienda', () => {
  const app = cargarProyecto();
  app.gas.api_productos();
  app.planilla.fallarAntes = true;
  assert.doesNotMatch(cargar(app).error, /Service unavailable/);
  assert.ok(app.estado.errores.some((e) => /api_guardarProducto.*Service unavailable/.test(e)));
});
