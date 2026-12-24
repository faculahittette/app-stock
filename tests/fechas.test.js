'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarProyecto } = require('./harness');

test('fechas: el 31/12 a las 22 h sigue siendo diciembre', () => {
  const { gas } = cargarProyecto({ ahora: '2027-01-01T01:00:00Z' });
  assert.equal(gas.hoy_(), '2026-12-31');
  assert.equal(gas.periodoDe_(gas.hoy_()), '2026-12');
  assert.equal(gas.ahora_(), '2026-12-31 22:00:00');
});

test('fechas: el día 1 no cae en el mes anterior', () => {
  assert.equal(cargarProyecto().gas.periodoDe_('2026-12-01'), '2026-12');
});

test('fechas: un día que no existe se rechaza', () => {
  const { gas } = cargarProyecto();
  for (const s of ['2026-02-30', '2026-13-01', '01/12/2026', '2026-12', '', null, undefined]) {
    assert.throws(() => gas.periodoDe_(s), /no es válida/, String(s));
  }
  assert.equal(gas.esDia_('2028-02-29'), true);
});
