'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { SRC, archivosDelProyecto } = require('./harness');

const html = fs.readdirSync(SRC).filter((f) => f.endsWith('.html'));
const leer = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');

test('manifest: corre como quien entra, con cuenta de Google, hora argentina y permisos fijos', () => {
  const m = JSON.parse(leer('appsscript.json'));
  assert.deepEqual(m.webapp, { executeAs: 'USER_ACCESSING', access: 'ANYONE' });
  assert.equal(m.timeZone, 'America/Argentina/Buenos_Aires');
  // Sumar un permiso obliga a todos a aceptar de nuevo: que sea a proposito.
  assert.deepEqual(m.oauthScopes.map((s) => s.split('/auth/')[1]), ['spreadsheets', 'userinfo.email', 'script.scriptapp']);
});

test('estructura: solo Hojas.js conoce la planilla', () => {
  const otros = archivosDelProyecto().filter((f) => !f.endsWith('Hojas.js') && /\b(Sheets|SpreadsheetApp)\./.test(fs.readFileSync(f, 'utf8')));
  assert.deepEqual(otros, []);
});

test('estructura: los colores viven solo en Estilos.html', () => {
  assert.deepEqual(html.filter((f) => f !== 'Estilos.html' && /#[0-9a-f]{3,8}\b(?=[^<]*[;"])/i.test(leer(f))), []);
});

test('estructura: ninguna vista usa innerHTML ni redefine algo de Comun', () => {
  const comunes = [...leer('Comun.html').matchAll(/^(?:function|var)\s+(\w+)/gm)].map((m) => m[1]);
  assert.ok(comunes.includes('pedir'));
  for (const f of html.filter((x) => x.startsWith('Vista'))) {
    assert.doesNotMatch(leer(f), /innerHTML|insertAdjacentHTML|document\.write/, f);
    for (const n of comunes) assert.doesNotMatch(leer(f), new RegExp('(function|var|let|const)\\s+' + n + '\\b'), f + ': ' + n);
  }
});

test('estructura: no hay mails reales ni datos en el código', () => {
  for (const f of fs.readdirSync(SRC)) {
    const mails = (leer(f).match(/[\w.+-]+@[\w-]+\.\w+/g) || []).filter((m) => !/^(ana|beto|caro)@gmail\.com$/.test(m));
    assert.deepEqual(mails, [], f);
  }
});
