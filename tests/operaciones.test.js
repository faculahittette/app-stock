'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarProyecto, plano } = require('./harness');

const ID = 'op-00000001';
const nota = (app, texto = 'hola', op_id = ID) => plano(app.gas.api_guardarNota({ op_id, texto }));

test('guardar: escribe la nota y su operación, con usuario, fecha y mes', () => {
  const app = cargarProyecto({ ahora: '2026-12-24T15:00:00Z' });
  assert.deepEqual(nota(app), { ok: true, fecha: '2026-12-24', texto: 'hola' });
  assert.deepEqual(app.filas('notas'), [[ID, '2026-12-24', 'hola', 'dueno@test.com']]);
  assert.deepEqual(app.filas('operaciones')[0].slice(0, 6),
    [ID, 'nota', '2026-12-24', '2026-12', '2026-12-24 12:00:00', 'dueno@test.com']);
});

test('guardar: el mismo op_id dos veces guarda una sola y responde lo mismo', () => {
  const app = cargarProyecto();
  assert.deepEqual(nota(app), nota(app));
  assert.equal(app.filas('notas').length, 1);
  assert.equal(app.filas('operaciones').length, 1);
});

test('guardar: Google guardó pero la respuesta se perdió; reintentar no duplica', () => {
  const app = cargarProyecto();
  app.gas.api_notas();                      // las hojas ya existen
  app.planilla.fallarDespues = true;
  const r = nota(app);
  assert.equal(r.ok, false);
  assert.equal(r.incierto, true);
  assert.equal(nota(app).ok, true);
  assert.equal(app.filas('notas').length, 1);
});

test('guardar: si Google falla antes de guardar, no queda nada y reintentar guarda', () => {
  const app = cargarProyecto();
  app.gas.api_notas();
  app.planilla.fallarAntes = true;
  assert.equal(nota(app).incierto, true);
  assert.equal(app.filas('notas').length + app.filas('operaciones').length, 0);
  assert.equal(nota(app).ok, true);
  assert.equal(app.filas('notas').length, 1);
});

test('guardar: el mismo op_id con otros datos avisa en vez de perder el cambio en silencio', () => {
  const app = cargarProyecto();
  nota(app, 'uno');
  const r = nota(app, 'dos');
  assert.match(r.error, /otros datos/);
  assert.equal(r.incierto, false);
  assert.equal(app.filas('notas').length, 1);
});

test('guardar: con el lock ocupado no escribe y la app puede reintentar', () => {
  const app = cargarProyecto();
  app.gas.api_notas();
  app.estado.lockOcupado = true;
  const r = nota(app);
  assert.match(r.error, /Esperá/);
  assert.equal(r.incierto, true);
  assert.equal(app.filas('notas').length, 0);
});

test('guardar: el lock se libera siempre, también si falla', () => {
  const app = cargarProyecto();
  app.gas.api_notas();
  app.planilla.fallarAntes = true;
  nota(app); nota(app); nota(app, 'x', 'mal');
  assert.ok(app.estado.tomas > 0);
  assert.equal(app.estado.tomas, app.estado.liberaciones);
});

test('guardar: vacío o muy largo se rechaza con un mensaje claro y sin escribir', () => {
  const app = cargarProyecto();
  for (const t of ['', '   ', 'x'.repeat(201)]) {
    const r = nota(app, t);
    assert.equal(r.ok, false);
    assert.equal(r.incierto, false);
  }
  assert.equal(app.planilla.accesos, 0);
});

test('guardar: un op_id ausente o raro se rechaza', () => {
  const app = cargarProyecto();
  for (const id of [undefined, '', 'corto', 'a'.repeat(65), 'con espacios ']) {
    assert.equal(app.gas.api_guardarNota({ op_id: id, texto: 'x' }).ok, false);
  }
  assert.equal(app.gas.api_guardarNota().ok, false);
  assert.equal(app.filas('notas').length, 0);
});

test('errores: lo técnico va al log; a la persona, un texto que entienda', () => {
  const app = cargarProyecto();
  app.gas.api_notas();
  app.planilla.fallarAntes = true;
  assert.doesNotMatch(nota(app).error, /Service unavailable/);
  assert.ok(app.estado.errores.some((e) => /api_guardarNota.*Service unavailable/.test(e)));
});
