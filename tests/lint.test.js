'use strict';
/** el linter de src/ ve el proyecto como un solo espacio global, como Apps Script. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { archivosDelProyecto } = require('./harness');

const cargar = () => import('../scripts/lint.mjs');

function archivos(contenidos) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
  return Object.entries(contenidos).map(([n, c]) => { const f = path.join(dir, n); fs.writeFileSync(f, c); return f; });
}

test('lint: una funcion de otro archivo no es indefinida (espacio global compartido)', async () => {
  const { lint } = await cargar();
  assert.deepEqual(lint(archivos({ 'A.js': 'function _a() { return 1; }\n', 'B.js': 'function b() { return _a(); }\n' })), []);
});

test('lint: un nombre que no existe en ningun archivo es error, con archivo y linea', async () => {
  const { lint } = await cargar();
  const p = lint(archivos({ 'A.js': 'function a() {}\n', 'B.js': '\nfunction b() { return noExiste(); }\n' }));
  assert.equal(p.length, 1);
  assert.match(p[0], /B\.js:2:.*noExiste.*no-undef/);
});

test('lint: la misma funcion definida en dos archivos es error (la segunda pisaria a la primera)', async () => {
  const { lint } = await cargar();
  const p = lint(archivos({ 'A.js': 'function conLock_(fn) { return fn(); }\n', 'B.js': 'function conLock_(fn) { return fn(); }\n' }));
  assert.ok(p.some((x) => /B\.js:1:.*conLock_.*no-redeclare/.test(x)), p.join('\n'));
});

test('lint: un catch vacio es error (los errores no se pueden tragar en silencio)', async () => {
  const { lint } = await cargar();
  const p = lint(archivos({ 'A.js': 'function a() {\n  try { a(); } catch (e) {}\n}\n' }));
  assert.ok(p.some((x) => /A\.js:2:.*no-empty/.test(x)), p.join('\n'));
});

test('lint: los servicios de Apps Script estan declarados', async () => {
  const { lint } = await cargar();
  assert.deepEqual(lint(archivos({ 'A.js': 'function a() { return SpreadsheetApp.getActive() && Sheets && Session; }\n' })), []);
});

test('lint: src/ no tiene problemas', async () => {
  const { lint } = await cargar();
  assert.deepEqual(lint(archivosDelProyecto()), []);
});

test('lint: un catch que ignora el error es error (avisar o dejarlo en el log)', async () => {
  const { lint } = await cargar();
  const p = lint(archivos({ 'A.js': 'function a() {\n  try { a(); } catch (e) {\n    // no pasa nada\n    a();\n  }\n}\n' }));
  assert.ok(p.some((x) => /A\.js:2:.*catch.*error-ignorado/.test(x)), p.join('\n'));
  assert.deepEqual(lint(archivos({ 'B.js': 'function b() { try { b(); } catch (e) { console.error(e.message); } }\n' })), []);
});
