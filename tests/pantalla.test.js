'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarProyecto } = require('./harness');
const { abrir } = require('./navegador');

const guardados = (p) => p.llamadas.filter((l) => l.fn === 'api_guardarNota');

test('pantalla: abre sin errores para cada rol; la autoprueba solo la ve el admin en prueba', async () => {
  for (const [mail, destino, ve] of [['admin@test.com', 'prueba', true], ['admin@test.com', 'main', false],
    ['dueno@test.com', 'prueba', false], ['hijo@test.com', 'main', false]]) {
    const p = await abrir(cargarProyecto({ destino }).comoUsuario(mail));
    assert.deepEqual(p.errores, []);
    assert.equal(!p.$('autoprueba').hidden, ve, mail + ' ' + destino);
    assert.equal(!p.$('etiqueta-prueba').hidden, destino === 'prueba');
  }
});

test('pantalla: guardar muestra "Guardando…" al instante, confirma y actualiza la lista', async () => {
  const app = cargarProyecto();
  const p = await abrir(app);
  p.escribir('nota-texto', '<b>hola</b>');
  p.tocar('nota-guardar');
  assert.equal(p.$('nota-guardar').textContent, 'Guardando…');
  assert.equal(p.$('nota-guardar').disabled, true);
  await p.esperar();
  assert.equal(p.$('nota-mensaje').textContent, 'Guardado.');
  assert.equal(p.$('nota-guardar').disabled, false);
  assert.equal(p.$('nota-texto').value, '');
  assert.match(p.$('nota-lista').textContent, /<b>hola<\/b>/);
  assert.deepEqual(p.errores, []);
});

test('pantalla: doble toque en Guardar guarda una sola vez', async () => {
  const app = cargarProyecto();
  const p = await abrir(app);
  p.escribir('nota-texto', 'x');
  p.tocar('nota-guardar');
  p.$('nota-form').dispatchEvent(new p.window.Event('submit', { cancelable: true, bubbles: true }));
  await p.esperar();
  assert.equal(guardados(p).length, 1);
  assert.equal(app.filas('notas').length, 1);
});

for (const modo of ['sinRespuesta', 'cortada']) {
  test('pantalla: con la red "' + modo + '" el botón se libera y reintentar no duplica', async () => {
    const app = cargarProyecto();
    const p = await abrir(app, { limiteMs: 60 });
    p.red.modo = modo;
    p.escribir('nota-texto', 'x');
    p.tocar('nota-guardar');
    await p.esperar(120);
    assert.equal(p.$('nota-guardar').disabled, false);
    assert.equal(p.$('nota-guardar').textContent, 'Reintentar');
    assert.match(p.$('nota-mensaje').textContent, /no se va a cargar dos veces/);
    assert.equal(p.$('nota-texto').value, 'x');
    assert.equal(p.$('nota-texto').readOnly, true);
    p.red.modo = 'bien';
    p.tocar('nota-guardar');
    await p.esperar();
    const [a, b] = guardados(p);
    assert.equal(a.datos.op_id, b.datos.op_id);
    assert.equal(app.filas('notas').length, 1);
    assert.equal(p.$('nota-guardar').textContent, 'Guardar');
  });
}

test('pantalla: si se cierra la app sin confirmar, al volver ofrece reintentar la misma carga', async () => {
  const app = cargarProyecto();
  const p = await abrir(app, { limiteMs: 60 });
  p.red.modo = 'sinRespuesta';
  p.escribir('nota-texto', 'x');
  p.tocar('nota-guardar');
  await p.esperar(120);
  const q = await abrir(app, { guardado: p.almacen() });
  assert.equal(q.$('nota-texto').value, 'x');
  assert.match(q.$('nota-mensaje').textContent, /sin confirmar/);
  q.tocar('nota-guardar');
  await q.esperar();
  assert.equal(app.filas('notas').length, 1);
});

test('pantalla: "Descartar" destraba una carga que no se puede confirmar', async () => {
  const p = await abrir(cargarProyecto());
  p.red.modo = 'cortada';
  p.escribir('nota-texto', 'x');
  p.tocar('nota-guardar');
  await p.esperar();
  assert.equal(p.$('nota-descartar').hidden, false);
  p.red.modo = 'bien';
  p.tocar('nota-descartar');
  await p.esperar();
  assert.equal(p.$('nota-texto').readOnly, false);
  assert.equal(p.$('nota-guardar').textContent, 'Guardar');
  assert.deepEqual(p.almacen(), {});
});

test('pantalla: un rechazo del servidor se ve, no borra lo escrito y se puede corregir', async () => {
  const app = cargarProyecto();
  const p = await abrir(app);
  p.escribir('nota-texto', '   ');
  p.tocar('nota-guardar');
  await p.esperar();
  assert.match(p.$('nota-mensaje').textContent, /Escribí algo/);
  assert.equal(p.$('nota-texto').readOnly, false);
  p.escribir('nota-texto', 'ahora sí');
  p.tocar('nota-guardar');
  await p.esperar();
  assert.equal(app.filas('notas').length, 1);
});

test('pantalla: una respuesta vacía de Google nunca se muestra como guardada', async () => {
  const app = cargarProyecto();
  const p = await abrir(app);
  app.gas.api_guardarNota = () => new Date();
  p.escribir('nota-texto', 'x');
  p.tocar('nota-guardar');
  await p.esperar();
  assert.equal(p.$('nota-guardar').textContent, 'Reintentar');
});

test('pantalla: sin poder guardar en el teléfono (modo privado) igual funciona', async () => {
  const app = cargarProyecto();
  const p = await abrir(app);
  p.window.Storage.prototype.setItem = () => { throw new Error('QuotaExceeded'); };
  p.escribir('nota-texto', 'x');
  p.tocar('nota-guardar');
  await p.esperar();
  assert.equal(app.filas('notas').length, 1);
  assert.equal(p.$('nota-mensaje').textContent, 'Guardado.');
});

test('pantalla: el límite del navegador es mayor que la espera del lock', () => {
  const app = cargarProyecto();
  const limite = Number(/var LIMITE_MS = (\d+)/.exec(app.gas.doGet().getContent())[1]);
  assert.ok(limite > app.constante('ESPERA_LOCK_MS'));
});

test('pantalla: el navegador probó el servidor: autoprueba desde el botón', async () => {
  const p = await abrir(cargarProyecto({ destino: 'prueba' }).comoUsuario('admin@test.com'));
  p.tocar('autoprueba-correr');
  await p.esperar();
  assert.equal(p.$('autoprueba-lista').children.length, 3);
  assert.doesNotMatch(p.$('autoprueba-lista').textContent, /FALLÓ/);
});
