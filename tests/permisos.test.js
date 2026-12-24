'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarProyecto, plano } = require('./harness');
const { abrir } = require('./navegador');

for (const [caso, mail] of [['un mail que no está en la lista', 'intruso@test.com'], ['Google no informa el mail', ''],
  ['un nombre de propiedad de Object', 'constructor']]) {
  test('permisos: ' + caso + ' ve "No tenés permisos" y no se lee la planilla', async () => {
    const app = cargarProyecto().comoUsuario(mail);
    const p = await abrir(app);
    assert.match(p.window.document.body.textContent, /No tenés permisos/);
    assert.equal(p.$('nota-form'), null);
    assert.equal(app.planilla.accesos, 0);
    assert.deepEqual(p.errores, []);
  });
}

test('permisos: sin lista configurada no entra nadie', () => {
  const app = cargarProyecto({ usuarios: '' });
  assert.equal(app.gas.usuarioActual_(), null);
});

test('permisos: la página de rechazo muestra el mail como texto, nunca como HTML', async () => {
  const p = await abrir(cargarProyecto().comoUsuario('</script><img src=x>@test.com'));
  assert.equal(p.window.document.querySelector('img'), null);
  assert.match(p.$('cuenta').textContent, /<img src=x>@test\.com/);
});

test('permisos: la lista no distingue mayúsculas ni espacios, y acepta renglones', () => {
  const app = cargarProyecto({ usuarios: ' Dueno@Test.com : DUENO \n hijo@test.com:empleado' }).comoUsuario('DUENO@test.com');
  assert.deepEqual(plano(app.gas.usuarioActual_()), { mail: 'dueno@test.com', rol: 'dueno' });
});

test('permisos: un rol mal escrito no da acceso', () => {
  const app = cargarProyecto();
  assert.deepEqual(plano(app.gas.parsearUsuarios_('a@t.com:jefe, b@t.com, c@t.com:, d@t.com:admin:x, :admin, e@t.com:dueno')),
    { 'e@t.com': 'dueno' });
});

test('permisos: la autoprueba es solo del admin', () => {
  const app = cargarProyecto({ destino: 'prueba' });
  for (const mail of ['dueno@test.com', 'hijo@test.com']) {
    assert.match(app.comoUsuario(mail).gas.api_autoprueba().error, /permisos/);
  }
  assert.equal(app.comoUsuario('admin@test.com').gas.api_autoprueba().ok, true);
});
