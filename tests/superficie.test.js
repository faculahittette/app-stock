'use strict';
/** Lo que se puede llamar desde el navegador: solo api_* con control de permisos, y doGet. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { cargarProyecto, archivosDelProyecto } = require('./harness');

const definidas = () => archivosDelProyecto().flatMap((f) =>
  [...fs.readFileSync(f, 'utf8').matchAll(/^(?:async )?function\*?\s+(\w+)/gm)].map((m) => m[1]));
const publicas = () => definidas().filter((n) => !n.endsWith('_'));

test('superficie: toda función pública es doGet o api_* (privada = termina en "_")', () => {
  assert.deepEqual(publicas().filter((n) => n !== 'doGet' && !/^api_[a-z]\w*$/.test(n)), []);
});

test('superficie: ninguna constante global guarda una función (sería pública)', () => {
  const malas = archivosDelProyecto().flatMap((f) =>
    [...fs.readFileSync(f, 'utf8').matchAll(/^(?:const|let|var)\s+(\w+)\s*=\s*(?:async\s*)?(?:function|\([^)]*\)\s*=>|\w+\s*=>)/gm)].map((m) => m[1]));
  assert.deepEqual(malas, []);
});

test('superficie: un extraño no puede usar ninguna api_*, y no se toca la planilla', () => {
  const apis = publicas().filter((n) => n.startsWith('api_'));
  assert.ok(apis.length >= 3);
  for (const n of apis) {
    const app = cargarProyecto({ destino: 'prueba' }).comoUsuario('intruso@test.com');
    const r = app.gas[n]({ op_id: '12345678', texto: 'x' });
    assert.equal(r.ok, false, n);
    assert.match(r.error, /No tenés permisos/, n);
    assert.equal(app.planilla.accesos, 0, n);
  }
});

test('superficie: el orden en que Google carga los archivos no importa', () => {
  const app = cargarProyecto({ archivos: archivosDelProyecto().reverse() });
  assert.equal(app.gas.api_guardarNota({ op_id: '12345678', texto: 'x' }).ok, true);
});
