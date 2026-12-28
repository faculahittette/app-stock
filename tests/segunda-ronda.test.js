'use strict';
/** Detalles de la segunda ronda de prueba (28/12). */
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarProyecto, plano } = require('./harness');
const { abrir } = require('./navegador');

let n = 0;
const op = () => 'op-ronda-' + (++n);
const ok = (r) => { assert.equal(r.ok, true, r.error); return plano(r); };
const nuevo = () => cargarProyecto({ ahora: '2026-12-28T15:00:00Z' });
const producto = (app, d = {}) => ok(app.gas.api_guardarProducto({ op_id: op(), rubro: 'Radiadores', nombre: 'Radiador Uno', stock: 5, precio: 1000, ...d })).id;
const boton = (p, caja, texto) => [...p.$(caja).querySelectorAll('button')].find((b) => b.textContent.startsWith(texto));
const presupuestar = (app, id) => ok(app.gas.api_presupuestar({ op_id: op(), items: [{ producto_id: id, cantidad: 1, precio: 1000 }] }));
const mensaje = (a) => decodeURIComponent(a.href.split('text=')[1]).replace(/\u00a0/g, ' ');

test('«¿Borrar?» no se pierde cuando llega la actualización', async () => {
  const app = nuevo();
  presupuestar(app, producto(app));
  const p = await abrir(app);
  p.tocar('ir-presupuestos');
  boton(p, 'pr-lista', 'Borrar').click();
  p.window.document.dispatchEvent(new p.window.CustomEvent('actualizar'));
  await p.esperar(80);
  assert.ok(boton(p, 'pr-lista', '¿Borrar?'));
});

test('WhatsApp: con el nombre del local configurado aparece en los dos; los faltantes llevan cantidad', async () => {
  const app = nuevo();
  app.props.setProperty('NOMBRE_LOCAL', 'Local de Prueba');
  presupuestar(app, producto(app));
  producto(app, { nombre: 'Radiador Dos', stock: 0, minimo: 2 });
  const p = await abrir(app);
  p.tocar('ir-presupuestos');
  assert.match(mensaje(p.$('pr-lista').querySelector('a')), /^Hola, te paso el presupuesto de Local de Prueba:/);
  p.tocar('tab-inicio');
  p.tocar('pedir-ver');
  assert.equal(mensaje(p.$('mandar').querySelector('a')), 'Hola, soy de Local de Prueba. Necesito reponer:\n- 3 x Radiador Dos');
});

test('retiro pregunta de dónde salió, y «Volver» regresa a Plata', async () => {
  const p = await abrir(nuevo());
  p.tocar('tab-plata');
  await p.esperar(40);
  p.tocar('p-retiro');
  assert.equal(p.$('g-pregunta').textContent, '¿De dónde la sacaste?');
  p.tocar('gasto-volver');
  assert.equal(p.$('plata').hidden, false);
  p.tocar('tab-inicio');
  p.tocar('ir-gasto');
  p.tocar('gasto-volver');
  assert.equal(p.$('inicio').hidden, false);
});

test('los puntos de miles aparecen mientras se escribe, sin romper un decimal con punto', async () => {
  const p = await abrir(nuevo());
  p.window.anotarSalida('retiro');
  const campo = p.$('g-monto');
  const teclear = (texto) => {
    campo.value = '';
    for (const c of texto) {
      campo.value += c;
      campo.setSelectionRange(campo.value.length, campo.value.length);
      campo.dispatchEvent(new p.window.Event('input', { bubbles: true }));
    }
    return campo.value;
  };
  for (const [escrito, queda] of [['500000', '500.000'], ['149.000', '149.000'], ['10.5', '10.5'], ['1234,5', '1.234,5'], ['999', '999']]) {
    assert.equal(teclear(escrito), queda, escrito);
  }
  teclear('12345');
  campo.value = campo.value.slice(0, -1);
  campo.dispatchEvent(new p.window.Event('input', { bubbles: true }));
  assert.equal(campo.value, '1.234');
});

test('Inicio cuenta lo que pidieron y no había, aunque no falte reponer nada', async () => {
  const app = nuevo();
  ok(app.gas.api_anotarPerdido({ op_id: op(), detalle: 'manguera' }));
  const p = await abrir(app);
  assert.equal(p.$('pedir').hidden, false);
  assert.equal(p.$('pedir-texto').textContent, 'Te pidieron y no había: 1 cosa.');
});

test('textos: un precio en singular, sin cartel de presupuesto al corregir, y el costo sin centavos', async () => {
  const app = nuevo();
  const id = producto(app, { costo: 156666.67 });
  const pr = presupuestar(app, id);
  ok(app.gas.api_vender({ op_id: op(), medio: 'Efectivo', presupuesto: pr.op_id, items: [{ producto_id: id, cantidad: 1, precio: 1000 }] }));
  const p = await abrir(app);
  boton(p, 'ultimas', 'Corregir').click();
  assert.equal(p.$('de-presupuesto').hidden, true);
  p.tocar('tab-stock');
  boton(p, 'productos', 'Radiador').click();
  assert.match(p.$('d-datos').textContent.replace(/\u00a0/g, ' '), /\$ 156\.667/);
  p.window.cambiarPrecios();
  p.escribir('pp-porcentaje', '10');
  p.$('pp-porcentaje').dispatchEvent(new p.window.Event('input'));
  p.tocar('pp-guardar');
  p.tocar('pp-guardar');
  await p.esperar(80);
  assert.match(p.$('aviso').textContent, /^Cambiado 1 precio\./);
  assert.deepEqual(p.errores, []);
});
