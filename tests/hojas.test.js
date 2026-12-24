'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarProyecto, plano } = require('./harness');

test('hojas: se crean solas una vez, con su encabezado', () => {
  const app = cargarProyecto();
  app.gas.asegurarHojas_();
  assert.deepEqual(plano(app.planilla.hoja('stock_mov').filas),
    [['op_id', 'fecha', 'producto_id', 'cantidad', 'motivo', 'costo', 'usuario']]);
  const accesos = app.planilla.accesos;
  app.gas.asegurarHojas_();
  assert.equal(app.planilla.accesos, accesos, 'la segunda vez no consulta la planilla');
});

test('hojas: si una ya existe, crea solo la que falta y conserva los datos', () => {
  const app = cargarProyecto();
  app.gas.api_guardarProducto({ op_id: '12345678', rubro: 'Otros', nombre: 'x' });
  app.planilla.hojas = app.planilla.hojas.filter((h) => h.titulo !== 'operaciones');
  app.props.setProperty('ESQUEMA', '');
  app.gas.asegurarHojas_();
  assert.equal(app.filas('productos').length, 1);
  assert.ok(app.planilla.hoja('operaciones'));
});

test('hojas: un pedido inválido no deja escrita la parte válida', () => {
  const { gas, planilla, filas, constante } = cargarProyecto();
  gas.asegurarHojas_();
  const antes = JSON.stringify(planilla.hojas);
  const buena = gas.pedidoAgregar_(constante('HOJAS').STOCK_MOV, [{ motivo: 'x' }]);
  assert.throws(() => gas.aplicar_([buena, { appendCells: { sheetId: 9, rows: [] } }]));
  assert.equal(JSON.stringify(planilla.hojas), antes);
  assert.equal(filas('stock_mov').length, 0);
});

test('hojas: los textos se mandan como texto literal, también los que parecen fecha o fórmula', () => {
  const { gas } = cargarProyecto();
  for (const v of ['2026-12', '=1+1', '0012', 'VERDADERO']) {
    assert.deepEqual(plano(gas.celda_(v)), { userEnteredValue: { stringValue: v } });
  }
});

test('hojas: no se puede guardar un Date, NaN, infinito ni un objeto', () => {
  const { gas } = cargarProyecto();
  for (const v of [new Date(), NaN, Infinity, {}, []]) assert.throws(() => gas.celda_(v), /No se puede guardar/);
  assert.deepEqual(plano(gas.celda_(0)), { userEnteredValue: { numberValue: 0 } });
  assert.deepEqual(plano(gas.celda_(false)), { userEnteredValue: { boolValue: false } });
});

test('hojas: una columna que no existe falla en vez de perder el dato', () => {
  const { gas, constante } = cargarProyecto();
  assert.throws(() => gas.pedidoAgregar_(constante('HOJAS').STOCK_MOV, [{ motibo: 'x' }]), /no tiene la columna motibo/);
});

test('hojas: si alguien cambió las columnas a mano, avisa y no lee corrido', () => {
  const app = cargarProyecto();
  app.gas.asegurarHojas_();
  app.planilla.hoja('stock_mov').filas[0].reverse();
  const r = app.gas.api_productos();
  assert.equal(r.ok, false);
  assert.match(r.error, /cambió las columnas de la hoja "stock_mov"/);
});

test('hojas: las celdas vacías del final se leen como vacías, no como indefinidas', () => {
  const app = cargarProyecto();
  app.gas.asegurarHojas_();
  app.planilla.hoja('stock_mov').filas.push(['id']);
  assert.deepEqual(plano(app.gas.leer_(app.constante('HOJAS').STOCK_MOV)), 
    [{ op_id: 'id', fecha: '', producto_id: '', cantidad: '', motivo: '', costo: '', usuario: '' }]);
});

test('hojas: cada hoja tiene id, nombre y columnas únicos', () => {
  const hojas = Object.values(cargarProyecto().constante('HOJAS'));
  assert.equal(new Set(hojas.map((h) => h.id)).size, hojas.length);
  assert.equal(new Set(hojas.map((h) => h.nombre)).size, hojas.length);
  hojas.forEach((h) => assert.equal(new Set(h.columnas).size, h.columnas.length, h.nombre));
});

test('autoprueba: pasa entera en prueba, y no corre en la app real', () => {
  const prueba = cargarProyecto({ destino: 'prueba' }).comoUsuario('admin@test.com');
  const r = plano(prueba.gas.api_autoprueba());
  assert.equal(r.pruebas.length, 5);
  assert.deepEqual(r.pruebas.filter((p) => !p.paso), []);
  const real = cargarProyecto({ destino: 'main' }).comoUsuario('admin@test.com');
  assert.match(real.gas.api_autoprueba().error, /solo corre en la app de prueba/);
  assert.equal(real.planilla.accesos, 0);
});

test('hojas: actualizar cambia solo esas columnas de ese renglón, aunque haya renglones vacíos en el medio', () => {
  const app = cargarProyecto(), { PRODUCTOS } = app.constante('HOJAS');
  app.gas.asegurarHojas_();
  app.planilla.hoja('productos').filas.push(['a', 'Otros', 'uno'], [], ['b', 'Otros', 'dos', 'autos']);
  const { n } = app.gas.filas_(PRODUCTOS)[1];
  app.gas.aplicar_(app.gas.pedidosActualizar_(PRODUCTOS, n, { nombre: 'nuevo', autos: '' }));
  assert.deepEqual(app.filas('productos'), [['a', 'Otros', 'uno'], [], ['b', 'Otros', 'nuevo', '']]);
  assert.throws(() => app.gas.pedidosActualizar_(PRODUCTOS, n, { precioo: 1 }), /no tiene la columna precioo/);
});

test('hojas: una columna nueva se agrega sola a la hoja que ya existe, sin tocar los datos', () => {
  const app = cargarProyecto();
  app.gas.api_guardarProducto({ op_id: '12345678', rubro: 'Otros', nombre: 'x' });
  const hoja = app.planilla.hoja('productos'), completas = [...hoja.filas[0]];
  hoja.filas = hoja.filas.map((f) => f.slice(0, completas.length - 1));   // como quedo con la version anterior
  app.props.setProperty('ESQUEMA', '');
  assert.equal(app.gas.api_productos().productos.length, 1);
  assert.deepEqual([...app.planilla.hoja('productos').filas[0]], completas);
});
