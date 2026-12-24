'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarProyecto, plano } = require('./harness');

let n = 0;
const op = () => 'op-prueba-' + (++n);
const BASE = { rubro: 'Radiadores', nombre: 'Radiador', autos: 'Gol 2008 a 2016' };
const guardar = (app, d = {}) => plano(app.gas.api_guardarProducto({ op_id: op(), ...BASE, ...d }));
const lista = (app) => plano(app.gas.api_productos()).productos;
const ajustar = (app, producto_id, motivo, cantidad, op_id = op()) => plano(app.gas.api_ajustarStock({ op_id, producto_id, motivo, cantidad }));

test('productos: se carga con lo mínimo; lo demás queda vacío y el aviso arranca en 1', () => {
  const app = cargarProyecto();
  const { id } = guardar(app, { autos: undefined });
  assert.deepEqual(lista(app), [{ id, rubro: 'Radiadores', nombre: 'Radiador', autos: '', codigo: '', marca: '', proveedor: '', precio: '',
    minimo: 1, stock: 0, pedido: false, costo: '', ultimo: '' }]);
  assert.equal(app.filas('stock_mov').length, 0);
});

test('productos: cambiar datos no toca el stock y no crea otro', () => {
  const app = cargarProyecto();
  const { id } = guardar(app, { stock: 4, precio: 100 });
  assert.equal(guardar(app, { id, precio: 250.5, minimo: 0, stock: 99 }).ok, true);
  const [p, ...otros] = lista(app);
  assert.deepEqual([p.precio, p.minimo, p.stock, otros.length], [250.5, 0, 4, 0]);
});

test('productos: un id que no existe se rechaza sin escribir', () => {
  const app = cargarProyecto();
  assert.match(guardar(app, { id: 'no-existe' }).error, /ya no está/);
  assert.equal(app.filas('productos').length + app.filas('operaciones').length, 0);
});

test('productos: datos inválidos se rechazan con un mensaje claro y sin escribir', () => {
  const app = cargarProyecto();
  for (const [d, error] of [[{ rubro: 'Otra cosa' }, /rubro/], [{ nombre: '  ' }, /qué producto/], [{ precio: '100' }, /el precio/],
    [{ precio: -1 }, /el precio/], [{ costo: 1e12 }, /el costo/], [{ minimo: 1.5 }, /el aviso/], [{ stock: 2.5 }, /Cuántos/],
    [{ precio: null, stock: NaN }, /Cuántos/]]) {
    const r = guardar(app, d);
    assert.match(r.error, error);
    assert.equal(r.incierto, false);
  }
  assert.equal(app.planilla.accesos, 0);
});

test('productos: el mismo producto no se carga dos veces, ni por código ni por nombre', () => {
  const app = cargarProyecto();
  const { id } = guardar(app, { codigo: 'RD-101, 5U0 121' });
  assert.match(guardar(app, { nombre: 'Otro', codigo: 'rd101' }).error, /Ya está cargado.*código/);
  assert.match(guardar(app, { nombre: 'RADIADOR ', autos: 'gol 2008 a 2016' }).error, /Ya está cargado.*marca/);
  assert.equal(guardar(app, { marca: 'Valeo' }).ok, true);
  assert.equal(guardar(app, { nombre: 'Sin código' }).ok, true);
  assert.equal(guardar(app, { nombre: 'Tampoco tiene' }).ok, true);
  assert.equal(guardar(app, { id, codigo: 'RD-101' }).ok, true, 'cambiar uno no choca consigo mismo');
});

test('productos: dado de baja sale de la lista, conserva sus movimientos y se puede volver a cargar', () => {
  const app = cargarProyecto();
  const { id } = guardar(app, { stock: 2 });
  guardar(app, { id, activo: false });
  assert.deepEqual(lista(app), []);
  assert.equal(app.filas('stock_mov').length, 1);
  assert.equal(guardar(app).ok, true);
});

test('productos: el empleado ve y carga lo mismo que el dueño, costos incluidos', () => {
  const app = cargarProyecto().comoUsuario('hijo@test.com');
  guardar(app, { costo: 500 });
  assert.equal(lista(app)[0].costo, 500);
});

test('productos: con los costos ocultos, el empleado carga y cambia, pero no puede poner ni pisar un costo', () => {
  const app = cargarProyecto({ costosOcultos: true });
  const { id } = guardar(app, { costo: 500 });
  app.comoUsuario('hijo@test.com');
  assert.equal(guardar(app, { id, precio: 900, costo: 1 }).ok, true);
  assert.equal(guardar(app, { nombre: 'Nuevo', costo: 1 }).ok, true);
  assert.deepEqual(lista(app.comoUsuario('dueno@test.com')).map((p) => [p.precio, p.costo]), [[900, 500], ['', '']]);
});

test('stock: contar dos veces corrige, no suma', () => {
  const app = cargarProyecto();
  const { id } = guardar(app, { stock: 3 });
  ajustar(app, id, 'conteo', 5);
  ajustar(app, id, 'conteo', 5);
  assert.equal(lista(app)[0].stock, 5);
  ajustar(app, id, 'conteo', 0);
  assert.equal(lista(app)[0].stock, 0);
  assert.deepEqual(app.filas('stock_mov').map((m) => m[3]), [3, 2, -5]);
});

test('stock: una rotura descuenta y guarda el costo de ese momento', () => {
  const app = cargarProyecto();
  const { id } = guardar(app, { stock: 3, costo: 500 });
  ajustar(app, id, 'rotura', 1);
  guardar(app, { id, costo: 900 });
  assert.equal(lista(app)[0].stock, 2);
  assert.deepEqual(app.filas('stock_mov')[1].slice(3, 6), [-1, 'rotura', 500]);
});

test('stock: reintentar el mismo ajuste no descuenta dos veces', () => {
  const app = cargarProyecto();
  const { id } = guardar(app, { stock: 3 });
  assert.deepEqual(ajustar(app, id, 'rotura', 1, 'mismo-op-id'), ajustar(app, id, 'rotura', 1, 'mismo-op-id'));
  assert.equal(lista(app)[0].stock, 2);
});

test('stock: un ajuste inválido no escribe nada', () => {
  const app = cargarProyecto();
  const { id } = guardar(app, { stock: 3 });
  for (const [m, c] of [['conteo', ''], ['conteo', -1], ['conteo', 1.5], ['conteo', undefined], ['rotura', 0], ['venta', 1], ['constructor', 1]]) {
    assert.equal(ajustar(app, id, m, c).ok, false, m + ' ' + c);
  }
  assert.equal(ajustar(app, 'no-existe', 'conteo', 1).ok, false);
  assert.equal(app.filas('stock_mov').length, 1);
});

test('stock: después de muchos ajustes al azar, siempre es la suma de los movimientos', () => {
  const app = cargarProyecto();
  const ids = ['a', 'b', 'c'].map((nombre) => guardar(app, { nombre, stock: 5 }).id), esperado = [5, 5, 5];
  let semilla = 7;
  const azar = (tope) => (semilla = (semilla * 48271) % 2147483647) % tope;
  for (let k = 0; k < 150; k++) {
    const i = azar(3), c = azar(9) + 1;
    if (azar(2)) { ajustar(app, ids[i], 'conteo', c); esperado[i] = c; } else { ajustar(app, ids[i], 'rotura', c); esperado[i] -= c; }
  }
  assert.deepEqual(lista(app).map((p) => p.stock), esperado);
});

test('precio: 40% de recargo más IVA, redondeado para arriba a $500', () => {
  const { gas } = cargarProyecto();
  assert.equal(gas.precioSugerido_(100000, 40), 169500);   // 169.400
  assert.equal(gas.precioSugerido_(50000, 0), 60500);      // justo: no sube
  assert.equal(gas.precioSugerido_(1, 40), 500);
});
