'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarProyecto } = require('./harness');
const { abrir } = require('./navegador');

const guardados = (p) => p.llamadas.filter((l) => l.fn === 'api_guardarProducto');
const visible = (p) => [...p.window.document.querySelectorAll('.pantalla')].filter((x) => !x.hidden).map((x) => x.id).join();
const opcion = (p, caja, texto) => [...p.$(caja).children].find((b) => b.textContent === texto).click();
const filas = (p) => [...p.$('productos').children].map((li) => li.textContent);
const escribir = (p, id, v) => { p.escribir(id, v); p.$(id).dispatchEvent(new p.window.Event('input', { bubbles: true })); };

function sembrar(app, ...productos) {
  productos.forEach((d, i) => {
    const r = app.gas.api_guardarProducto({ op_id: 'semilla-' + i, rubro: 'Radiadores', nombre: 'Radiador', ...d });
    assert.equal(r.ok, true, r.error);
  });
  return app;
}

/** Abre la app con el formulario listo para guardar un producto. */
async function conFormulario(app, opciones) {
  const p = await abrir(app, opciones);
  p.tocar('agregar');
  opcion(p, 'p-rubros', 'Radiadores');
  p.escribir('p-nombre', 'x');
  return p;
}

test('pantalla: abre sin errores para cada rol; la autoprueba solo la ve el admin en prueba', async () => {
  for (const [mail, destino, ve] of [['admin@test.com', 'prueba', true], ['admin@test.com', 'main', false],
    ['dueno@test.com', 'prueba', false], ['hijo@test.com', 'main', false]]) {
    const p = await abrir(cargarProyecto({ destino }).comoUsuario(mail));
    assert.deepEqual(p.errores, []);
    assert.equal(visible(p), 'inicio');
    assert.match(p.$('ultimas').textContent, /Todavía no cargaste/);
    p.tocar('tab-stock');
    assert.equal(visible(p), 'lista');
    assert.match(p.$('lista-vacia').textContent, /Todavía no hay productos/);
    assert.equal(!p.$('autoprueba').hidden, ve, mail + ' ' + destino);
    assert.equal(!p.$('etiqueta-prueba').hidden, destino === 'prueba');
  }
});

test('pantalla: cargar un producto confirma, lo muestra y deja listo para cargar otro del mismo rubro', async () => {
  const app = cargarProyecto();
  const p = await conFormulario(app);
  p.escribir('p-nombre', '<b>Radiador</b>');
  p.escribir('p-stock', '3');
  p.escribir('p-precio', '$\u00a0149.000');
  p.tocar('producto-guardar');
  assert.equal(p.$('producto-guardar').textContent, 'Guardando…');
  assert.equal(p.$('producto-guardar').disabled, true);
  await p.esperar();
  assert.equal(p.$('aviso').textContent, 'Guardado.');
  assert.equal(p.$('producto-guardar').disabled, false);
  assert.equal(visible(p), 'producto');
  assert.equal(p.$('p-nombre').value, '');
  assert.equal(p.$('p-rubros').querySelector('[aria-pressed=true]').textContent, 'Radiadores');
  p.tocar('producto-volver');
  assert.deepEqual(filas(p), ['<b>Radiador</b>$\u00a0149.000Hay 3']);
  assert.match(p.$('resumen').textContent, /1 producto, 3 unidades/);
  assert.deepEqual(p.errores, []);
});

test('pantalla: doble toque en Guardar guarda una sola vez', async () => {
  const app = cargarProyecto();
  const p = await conFormulario(app);
  p.tocar('producto-guardar');
  p.$('producto-form').dispatchEvent(new p.window.Event('submit', { cancelable: true, bubbles: true }));
  await p.esperar();
  assert.equal(guardados(p).length, 1);
  assert.equal(app.filas('productos').length, 1);
});

for (const modo of ['sinRespuesta', 'cortada']) {
  test('pantalla: con la red "' + modo + '" el botón se libera y reintentar no duplica', async () => {
    const app = cargarProyecto();
    const p = await conFormulario(app, { limiteMs: 60 });
    p.red.modo = modo;
    p.tocar('producto-guardar');
    await p.esperar(120);
    assert.equal(p.$('producto-guardar').disabled, false);
    assert.equal(p.$('pendiente').hidden, false);
    assert.match(p.$('pendiente').textContent, /«x».*no se va a cargar dos veces/);
    p.red.modo = 'bien';
    p.escribir('p-nombre', 'otra cosa');
    p.tocar('producto-guardar');
    assert.match(p.$('producto-error').textContent, /Primero resolvé/);
    p.tocar('pendiente-reintentar');
    await p.esperar();
    const [a, b] = guardados(p);
    assert.deepEqual(a.datos, b.datos);
    assert.deepEqual(app.filas('productos').map((f) => f[2]), ['x']);
    assert.equal(p.$('pendiente').hidden, true);
    assert.deepEqual(p.errores, []);
  });
}

test('pantalla: si se cierra la app sin confirmar, al volver ofrece reintentar la misma carga', async () => {
  const app = cargarProyecto();
  const p = await conFormulario(app, { limiteMs: 60 });
  p.red.modo = 'sinRespuesta';
  p.tocar('producto-guardar');
  await p.esperar(120);
  const q = await abrir(app, { guardado: p.almacen() });
  assert.equal(q.$('pendiente').hidden, false);
  q.tocar('pendiente-reintentar');
  await q.esperar();
  assert.equal(app.filas('productos').length, 1);
  assert.equal(q.$('pendiente').hidden, true);
});

test('pantalla: "Descartar" destraba una carga que no se puede confirmar', async () => {
  const p = await conFormulario(cargarProyecto());
  p.red.modo = 'cortada';
  p.tocar('producto-guardar');
  await p.esperar();
  p.red.modo = 'bien';
  p.tocar('pendiente-descartar');
  await p.esperar();
  assert.equal(p.$('pendiente').hidden, true);
  assert.deepEqual(p.almacen(), {});
});

test('pantalla: un rechazo del servidor se ve, no borra lo escrito y se puede corregir', async () => {
  const app = cargarProyecto();
  const p = await conFormulario(app);
  p.escribir('p-nombre', '   ');
  p.escribir('p-autos', 'Gol');
  p.tocar('producto-guardar');
  await p.esperar();
  assert.match(p.$('producto-error').textContent, /qué producto es/);
  assert.equal(p.$('p-autos').value, 'Gol');
  p.escribir('p-nombre', 'ahora sí');
  p.tocar('producto-guardar');
  await p.esperar();
  assert.equal(app.filas('productos').length, 1);
});

test('pantalla: un precio que no se entiende avisa y no se manda', async () => {
  const p = await conFormulario(cargarProyecto());
  p.escribir('p-precio', '14.90.00');
  p.tocar('producto-guardar');
  assert.match(p.$('producto-error').textContent, /No entiendo el número «14\.90\.00»/);
  assert.equal(guardados(p).length, 0);
});

test('pantalla: una respuesta vacía de Google nunca se muestra como guardada', async () => {
  const app = cargarProyecto();
  const p = await conFormulario(app);
  app.gas.api_guardarProducto = () => new Date();
  p.tocar('producto-guardar');
  await p.esperar();
  assert.equal(p.$('pendiente').hidden, false);
  assert.equal(p.$('aviso').textContent, '');
});

test('pantalla: sin poder guardar en el teléfono (modo privado) igual funciona', async () => {
  const app = cargarProyecto();
  const p = await conFormulario(app);
  p.window.Storage.prototype.setItem = () => { throw new Error('QuotaExceeded'); };
  p.tocar('producto-guardar');
  await p.esperar();
  assert.equal(app.filas('productos').length, 1);
  assert.equal(p.$('aviso').textContent, 'Guardado.');
});

test('pantalla: si no se pueden traer los productos, avisa y deja volver a intentar', async () => {
  const app = sembrar(cargarProyecto(), {});
  const red = { modo: 'cortada' };
  const p = await abrir(app, { red });
  assert.match(p.$('catalogo-error').textContent, /No pude traer los productos/);
  assert.equal(p.$('lista-vacia').hidden, true, 'no dice que está vacío: no lo sabe');
  red.modo = 'bien';
  p.tocar('catalogo-reintentar');
  await p.esperar();
  assert.equal(filas(p).length, 1);
  assert.equal(p.$('catalogo-error').hidden, true);
});

test('búsqueda: por auto, año dentro del rango, código o marca, en cualquier orden y sin acentos', async () => {
  const p = await abrir(sembrar(cargarProyecto(),
    { nombre: 'Radiador con aire', autos: 'VW Gol Trend 2008 a 2016, Voyage 2008-2016', codigo: 'RD-101' },
    { nombre: 'Radiador', autos: 'Renault Clio 2003 al 2012', marca: 'Valeo' },
    { rubro: 'Calefacción', nombre: 'Radiador de calefacción Gol 2017 en adelante' }));
  p.tocar('tab-stock');
  const cuantos = (t) => { escribir(p, 'buscar', t); return filas(p).length; };
  for (const [t, n] of [['gol 2012 radiador', 1], ['RADIADOR Gol 2012', 1], ['gol 2007', 0], ['2016 voyage', 1], ['rd101', 1], ['RD-101', 1],
    ['valeo', 1], ['calefaccion', 1], ['calefacción gol 2020', 1], ['', 3], ['heladera', 0]]) assert.equal(cuantos(t), n, t);
  assert.match(p.$('lista-vacia').textContent, /No encontré nada/);
  escribir(p, 'buscar', '');
  opcion(p, 'rubros', 'Calefacción');
  assert.equal(filas(p).length, 1);
});

test('números: entiende cómo se escribe la plata acá, y no adivina', async () => {
  const { window: w } = await abrir(cargarProyecto());
  for (const [t, n] of [['149.000', 149000], ['$\u00a01.149.000,50', 1149000.5], ['149000', 149000], ['10.5', 10.5], ['0,5', 0.5], ['', ''], [' ', '']]) {
    assert.equal(w.numeroDe(t), n, t);
  }
  for (const t of ['abc', '1.49.000', '-5', '1,2,3', '14900.000']) assert.ok(Number.isNaN(w.numeroDe(t)), t);
  assert.equal(w.plata(149000), '$\u00a0149.000');
  assert.equal(w.plata(1149000.5), '$\u00a01.149.000,50');
});

test('detalle: corregir el conteo actualiza lo que se ve', async () => {
  const app = sembrar(cargarProyecto(), { stock: 3 });
  const p = await abrir(app);
  p.$('productos').querySelector('button').click();
  assert.equal(visible(p), 'detalle');
  assert.equal(p.$('contados').value, '3');
  p.tocar('contados-mas');
  p.tocar('contados-mas');
  p.tocar('contados-guardar');
  await p.esperar();
  assert.match(p.$('d-datos').textContent, /En el local5/);
  assert.deepEqual(app.filas('stock_mov').map((m) => m[3]), [3, 2]);
  assert.deepEqual(p.errores, []);
});

test('detalle: "Se rompió uno" pide confirmar y descuenta una sola unidad', async () => {
  const app = sembrar(cargarProyecto(), { stock: 3 });
  const p = await abrir(app);
  p.$('productos').querySelector('button').click();
  p.tocar('roto');
  assert.equal(p.$('roto').textContent, 'Sí, descontar uno');
  assert.equal(app.filas('stock_mov').length, 1);
  p.tocar('roto');
  await p.esperar();
  assert.match(p.$('d-datos').textContent, /En el local2/);
  assert.equal(p.$('roto').textContent, 'Se rompió uno');
});

test('detalle: cambiar datos vuelve a la ficha con lo nuevo; dar de baja vuelve a la lista', async () => {
  const app = sembrar(cargarProyecto(), { stock: 3, precio: 1234.5, codigo: 'A1' });
  const p = await abrir(app);
  p.$('productos').querySelector('button').click();
  p.tocar('editar');
  assert.equal(p.$('p-precio').value, '1.234,50');
  assert.equal(p.$('p-stock-campo').hidden, true);
  p.escribir('p-precio', '2.000');
  p.tocar('producto-guardar');
  await p.esperar();
  assert.equal(visible(p), 'detalle');
  assert.match(p.$('d-datos').textContent, /\$\s2\.000/);
  p.tocar('editar');
  p.tocar('producto-baja');
  p.tocar('producto-baja');
  await p.esperar();
  assert.equal(visible(p), 'lista');
  assert.equal(filas(p).length, 0);
});

test('costos: la app propone el precio a partir del costo; a quien no ve costos no le aparece nada de eso', async () => {
  const app = cargarProyecto({ costosOcultos: true });
  const p = await conFormulario(app);
  escribir(p, 'p-costo', '100.000');
  assert.equal(p.$('p-sugerido').textContent, 'Usar $\u00a0169.500 (40% de recargo)');
  p.tocar('p-sugerido');
  assert.equal(p.$('p-precio').value, '169.500');
  assert.equal(p.$('p-sugerido').hidden, true);
  p.tocar('producto-guardar');
  await p.esperar();
  assert.deepEqual(app.filas('productos')[0].slice(6, 8), [100000, 169500]);
  const h = await conFormulario(app.comoUsuario('hijo@test.com'));
  assert.equal(h.$('p-costo-campo').hidden, true);
  h.tocar('producto-guardar');
  await h.esperar();
  assert.equal('costo' in guardados(h)[0].datos, false);
  h.tocar('producto-volver');
  h.$('productos').querySelector('button').click();
  assert.doesNotMatch(h.$('detalle').textContent, /Costo/);
  assert.deepEqual(h.errores, []);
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
  assert.equal(p.$('autoprueba-lista').children.length, 7);
  assert.doesNotMatch(p.$('autoprueba-lista').textContent, /FALLÓ/);
});
