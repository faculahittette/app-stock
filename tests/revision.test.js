'use strict';
/** Casos que encontro la revision de la etapa 4. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarProyecto, plano } = require('./harness');

let n = 0;
const op = () => 'op-revision-' + (++n);
const ok = (r) => { assert.equal(r.ok, true, r.error); return plano(r); };
const nuevo = () => cargarProyecto({ ahora: '2026-12-24T15:00:00Z' });
const producto = (app, d = {}) => ok(app.gas.api_guardarProducto({ op_id: op(), rubro: 'Radiadores', nombre: 'R' + n, stock: 0, ...d })).id;
const comprar = (app, items, d = {}) => app.gas.api_comprar({ op_id: op(), medio: 'Efectivo', factura: 'sin_factura', items, ...d });
const de = (producto_id, cantidad, importe) => ({ producto_id, cantidad, importe });
const vender = (app, id, precio = 500, d = {}) => app.gas.api_vender({ op_id: op(), medio: 'Efectivo', items: [{ producto_id: id, cantidad: 1, precio }], ...d });
const salida = (app, d) => app.gas.api_anotarSalida({ op_id: op(), medio: 'Efectivo', tipo: 'gasto', ...d });
const anular = (app, ref) => app.gas.api_anular({ op_id: op(), ref });
const ficha = (app, id) => ok(app.gas.api_productos()).productos.find((p) => p.id === id);
const plata = (app, periodo) => ok(app.gas.api_plata({ periodo }));
const contar = (app, contado) => ok(app.gas.api_contarCaja({ op_id: op(), contado }));
const ultimas = (app) => ok(app.gas.api_inicio()).ultimas;
const stock = (app, id) => app.gas.stockPorProducto_()[id] || 0;

test('corregir una venta vieja no cambia la ganancia de ese mes, y es un solo paso', () => {
  const app = nuevo();
  const id = producto(app, { stock: 5, costo: 100 });
  const v = ok(vender(app, id, 500, { fecha: '2026-11-10' }));
  ok(comprar(app, [de(id, 4, 900)]));
  const antes = plata(app, '2026-11').ganancia;
  const nueva = ok(vender(app, id, 500, { fecha: '2026-11-10', corrige: v.op_id }));
  assert.equal(plata(app, '2026-11').ganancia, antes);
  assert.deepEqual([stock(app, id), ultimas(app).filter((m) => m.tipo === 'venta' && !m.cerrada).length], [8, 1]);
  assert.equal(vender(app, id, 500, { corrige: v.op_id }).ok, false, 'no se corrige dos veces');
  ok(anular(app, nueva.op_id));
  assert.deepEqual([stock(app, id), plata(app, '2026-11').ganancia, plata(app).entro], [9, 0, 0]);
});

test('corregir: si falla, la carga de antes queda como estaba', () => {
  const app = nuevo();
  const id = producto(app, { stock: 5, costo: 100 });
  const v = ok(vender(app, id));
  app.planilla.fallarAntes = true;
  assert.equal(vender(app, id, 900, { corrige: v.op_id }).ok, false);
  assert.deepEqual([stock(app, id), plata(app).entro], [4, 500]);
});

test('corregir una compra deja stock, costo y caja como si se hubiera cargado bien', () => {
  const app = nuevo();
  const id = producto(app, { stock: 1, costo: 100 });
  const c = ok(comprar(app, [de(id, 1, 10000), { nombre: 'Nuevo', rubro: 'Radiadores', cantidad: 2, importe: 50 }]));
  const creado = ok(app.gas.api_productos()).productos.find((p) => p.nombre === 'Nuevo').id;
  ok(comprar(app, [de(id, 1, 100), de(creado, 2, 50)], { corrige: c.op_id }));
  assert.deepEqual([stock(app, id), ficha(app, id).costo, ficha(app, id).ultimo, plata(app).salio], [2, 100, 100, 200]);
  assert.deepEqual([stock(app, creado), ficha(app, creado).costo], [2, 50]);
});

test('corregir una venta de un presupuesto lo deja vendido', () => {
  const app = nuevo();
  const items = [{ detalle: 'Tapa', cantidad: 1, precio: 100 }];
  const p = ok(app.gas.api_presupuestar({ op_id: op(), items }));
  const v = ok(app.gas.api_vender({ op_id: op(), medio: 'Efectivo', items, presupuesto: p.op_id }));
  ok(app.gas.api_vender({ op_id: op(), medio: 'Tarjeta', items, presupuesto: p.op_id, corrige: v.op_id }));
  assert.equal(ok(app.gas.api_inicio()).presupuestos.length, 0);
});

test('anular compras en cualquier orden devuelve el costo, con y sin ventas en el medio', () => {
  for (const orden of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
    for (const conVentas of [false, true]) {
      const app = nuevo();
      const id = producto(app, { stock: 1, costo: 100 });
      const compras = [10000, 100, 400].map((importe) => {
        const c = ok(comprar(app, [de(id, 1, importe)]));
        if (conVentas) ok(vender(app, id));
        return c.op_id;
      });
      orden.forEach((k) => ok(anular(app, compras[k])));
      assert.deepEqual([ficha(app, id).costo, ficha(app, id).ultimo], [100, 100], orden + ' ' + conVentas);
    }
  }
});

test('anular una compra con otra posterior saca solo su aporte al costo', () => {
  const app = nuevo();
  const id = producto(app, { stock: 1, costo: 100 });
  const a = ok(comprar(app, [de(id, 1, 10000)]));
  ok(comprar(app, [de(id, 1, 100)]));
  ok(anular(app, a.op_id));
  assert.deepEqual([ficha(app, id).costo, ficha(app, id).ultimo], [100, 100]);
});

test('anular la compra que creó un producto lo saca del catálogo y deja volver a cargarlo', () => {
  const app = nuevo();
  const item = { nombre: 'Nuevo', rubro: 'Radiadores', cantidad: 1, importe: 100 };
  ok(anular(app, ok(comprar(app, [item])).op_id));
  assert.equal(ok(app.gas.api_productos()).productos.length, 0);
  ok(comprar(app, [item]));
});

test('caja: solo se puede anular el último conteo', () => {
  const app = nuevo();
  contar(app, 1000);
  contar(app, 900);
  const [segundo, primero] = ultimas(app);
  assert.deepEqual([primero.fija, segundo.fija], [true, undefined]);
  assert.match(anular(app, primero.op_id).error, /último conteo/);
  ok(anular(app, segundo.op_id));
  assert.equal(plata(app).caja, 1000);
});

test('rotura: aparece en la lista, se puede anular, y sin costo se avisa', () => {
  const app = nuevo();
  const id = producto(app, { stock: 2, costo: 100 });
  ok(app.gas.api_ajustarStock({ op_id: op(), producto_id: id, motivo: 'rotura', cantidad: 1 }));
  const [rotura] = ultimas(app);
  assert.deepEqual([rotura.tipo, rotura.monto, plata(app).ganancia], ['rotura', undefined, -100]);
  ok(anular(app, rotura.op_id));
  assert.deepEqual([stock(app, id), plata(app).ganancia], [2, 0]);
  const sin = producto(app, { stock: 2 });
  ok(app.gas.api_ajustarStock({ op_id: op(), producto_id: sin, motivo: 'rotura', cantidad: 1 }));
  assert.equal(plata(app).sinDato, 1);
});

test('gasto de todos los meses: destildarlo lo saca; anular el que lo activó también', () => {
  const app = nuevo();
  ok(salida(app, { detalle: 'Alquiler', monto: 5, fecha: '2026-11-01', repite: true }));
  ok(salida(app, { detalle: 'Alquiler', monto: 5, repite: false }));
  assert.deepEqual(plata(app).fijos, []);
  const regalo = ok(salida(app, { detalle: 'Regalo', monto: 5, repite: true }));
  ok(anular(app, regalo.op_id));
  assert.deepEqual(plata(app).fijos, []);
  ok(salida(app, { detalle: 'Luz', monto: 5, repite: true }));
  const otra = ok(salida(app, { detalle: 'Luz', monto: 5, repite: true }));
  ok(anular(app, otra.op_id));
  assert.deepEqual(plata(app).fijos, ['Luz']);
});

test('gasto con factura A: la ganancia resta sin el IVA y la caja el total', () => {
  const app = nuevo();
  ok(salida(app, { detalle: 'Internet', monto: 12100, iva: 2100 }));
  assert.deepEqual([plata(app).ganancia, plata(app).salio], [-10000, 12100]);
  assert.equal(ok(app.gas.api_inicio()).gastos.find((g) => g.nombre === 'Internet').iva, 2100);
  assert.equal(salida(app, { detalle: 'x', monto: 10, iva: 11 }).ok, false);
});

test('plata: un mes que no existe se rechaza', () => {
  assert.equal(nuevo().gas.api_plata({ periodo: 'zzz' }).ok, false);
});

test('al azar con todo mezclado: stock y caja cierran, y anular todo vuelve al principio', () => {
  const app = nuevo();
  const ids = [1, 2, 3].map((i) => producto(app, { nombre: 'P' + i, stock: 20, costo: 100 }));
  const vivas = [], stockEsperado = () => ids.map((id) => 20 + vivas.reduce((s, v) => s + (v.id === id ? v.u : 0), 0));
  let semilla = 7;
  const azar = (t) => (semilla = (semilla * 48271) % 2147483647) % t;
  const crear = {
    venta: (id, cantidad, monto, extra) => ({ r: app.gas.api_vender({ op_id: op(), medio: 'Efectivo', items: [{ producto_id: id, cantidad, precio: monto }], ...extra }), id, u: -cantidad, caja: cantidad * monto }),
    compra: (id, cantidad, monto, extra) => ({ r: comprar(app, [de(id, cantidad, monto)], extra), id, u: cantidad, caja: -cantidad * monto }),
    gasto: (id, cantidad, monto, extra) => ({ r: salida(app, { detalle: 'Luz', monto, ...extra }), u: 0, caja: -monto }),
    retiro: (id, cantidad, monto, extra) => ({ r: salida(app, { tipo: 'retiro', monto, ...extra }), u: 0, caja: -monto }),
    rotura: (id) => { const o = op(); return { r: app.gas.api_ajustarStock({ op_id: o, producto_id: id, motivo: 'rotura', cantidad: 1 }), op_id: o, id, u: -1, caja: 0 }; }
  };
  const tipos = Object.keys(crear);
  for (let k = 0; k < 150; k++) {
    const que = vivas.length ? azar(4) : 0, id = ids[azar(3)], cantidad = azar(3) + 1, monto = (azar(20) + 1) * 100;
    if (que < 2) {
      const tipo = tipos[azar(tipos.length)], x = crear[tipo](id, cantidad, monto);
      x.r = ok(x.r);
      vivas.push({ ...x, tipo, op_id: x.op_id || x.r.op_id });
    } else {
      const i = azar(vivas.length), v = vivas[i];
      if (que === 2 || v.tipo === 'rotura') { ok(anular(app, v.op_id)); vivas.splice(i, 1); }
      else {
        const x = crear[v.tipo](id, cantidad, monto, { corrige: v.op_id });
        x.r = ok(x.r);
        vivas[i] = { ...x, tipo: v.tipo, op_id: x.r.op_id };
      }
    }
    assert.deepEqual(ids.map((p) => stock(app, p)), stockEsperado(), 'vuelta ' + k);
    assert.equal(plata(app).caja, vivas.reduce((s, v) => s + v.caja, 0), 'vuelta ' + k);
  }
  while (vivas.length) ok(anular(app, vivas.splice(azar(vivas.length), 1)[0].op_id));
  ids.forEach((id) => assert.deepEqual([stock(app, id), ficha(app, id).costo], [20, 100]));
  const p = plata(app);
  assert.deepEqual([p.caja, p.entro, p.salio, p.ganancia], [0, 0, 0, 0]);
});

test('corregir el gasto que activó «todos los meses» no lo saca; la casilla nueva manda, también con otro nombre', () => {
  const app = nuevo();
  const g = ok(salida(app, { detalle: 'Alquiler', monto: 5, repite: true }));
  const h = ok(salida(app, { detalle: 'Alquiler', monto: 6, repite: true, corrige: g.op_id }));
  assert.deepEqual(plata(app).fijos, ['Alquiler']);
  const i = ok(salida(app, { detalle: 'Alquiler local', monto: 6, repite: true, corrige: h.op_id }));
  assert.deepEqual(plata(app).fijos, ['Alquiler local']);
  ok(salida(app, { detalle: 'Alquiler local', monto: 6, repite: false, corrige: i.op_id }));
  assert.deepEqual(plata(app).fijos, []);
});

test('corregir una compra conserva el precio vigente, y anular la corregida lo devuelve', () => {
  const app = nuevo();
  const id = producto(app, { stock: 1, costo: 100, precio: 200 });
  const c = ok(comprar(app, [{ ...de(id, 1, 900), precio: 1500 }]));
  const d = ok(comprar(app, [de(id, 1, 900)], { medio: 'Tarjeta', corrige: c.op_id }));
  assert.equal(ficha(app, id).precio, 1500);
  ok(anular(app, d.op_id));
  assert.deepEqual([ficha(app, id).precio, ficha(app, id).costo], [200, 100]);
});

test('corregir o cargar una compra vieja no pisa el último costo, el proveedor ni «Ya lo pedí» de la más nueva', () => {
  const app = nuevo();
  const id = producto(app, { stock: 1, costo: 100 });
  const vieja = ok(comprar(app, [de(id, 1, 100)], { fecha: '2026-11-01', proveedor: 'Viejo' }));
  ok(comprar(app, [de(id, 1, 900)], { proveedor: 'Nuevo' }));
  ok(app.gas.api_marcarPedido({ op_id: op(), producto_id: id, pedido: true }));
  ok(comprar(app, [de(id, 1, 100)], { fecha: '2026-11-01', proveedor: 'Viejo', corrige: vieja.op_id }));
  const p = ficha(app, id);
  assert.deepEqual([p.ultimo, p.proveedor, p.pedido], [900, 'Nuevo', true]);
});

test('anular todas las compras vuelve al costo inicial aunque la foto incluya una ya anulada', () => {
  for (let semilla = 1; semilla <= 40; semilla++) {
    const app = nuevo();
    const id = producto(app, { stock: 5, costo: 1000 });
    const vivas = [];
    let s = semilla * 101;
    const azar = (t) => (s = (s * 48271) % 2147483647) % t;
    for (let k = 0; k < 12; k++) {
      if (azar(3) || !vivas.length) vivas.push(ok(comprar(app, [de(id, azar(3) + 1, (azar(9) + 1) * 1000)])).op_id);
      else ok(anular(app, vivas.splice(azar(vivas.length), 1)[0]));
      if (!azar(4)) vender(app, id);
    }
    while (vivas.length) ok(anular(app, vivas.splice(azar(vivas.length), 1)[0]));
    assert.equal(ficha(app, id).costo, 1000, 'semilla ' + semilla);
  }
});

test('un costo cambiado a mano entre dos compras se respeta al anular la segunda', () => {
  const app = nuevo();
  const id = producto(app, { nombre: 'A', stock: 1, costo: 100 });
  ok(anular(app, ok(comprar(app, [de(id, 1, 900)])).op_id));
  ok(app.gas.api_guardarProducto({ op_id: op(), id, rubro: 'Radiadores', nombre: 'A', costo: 200 }));
  ok(anular(app, ok(comprar(app, [de(id, 1, 900)])).op_id));
  assert.equal(ficha(app, id).costo, 200);
});

test('al azar: el costo nunca sale del rango entre lo pagado que sigue vigente y el costo inicial', () => {
  for (let semilla = 1; semilla <= 150; semilla++) {
    const app = nuevo();
    const ids = [1, 2].map((i) => producto(app, { nombre: 'P' + i, stock: 5, costo: 1000 }));
    const vivas = [];
    let s = semilla * 101;
    const azar = (t) => (s = (s * 48271) % 2147483647) % t;
    for (let k = 0; k < 14; k++) {
      const id = ids[azar(2)];
      if (azar(3) || !vivas.length) {
        const costo = (azar(9) + 1) * 800;
        vivas.push({ id, costo, op_id: ok(comprar(app, [de(id, azar(3) + 1, costo)])).op_id });
      } else ok(anular(app, vivas.splice(azar(vivas.length), 1)[0].op_id));
      if (!azar(3) && stock(app, ids[0]) > 0) vender(app, ids[0]);
      ids.forEach((p) => {
        const rango = [1000, ...vivas.filter((v) => v.id === p).map((v) => v.costo)], costo = ficha(app, p).costo;
        assert.ok(costo >= Math.min(...rango) && costo <= Math.max(...rango), 'semilla ' + semilla + ' vuelta ' + k + ': ' + costo + ' fuera de ' + rango);
      });
    }
  }
});

test('anular la corrección de la compra que dio de alta un producto también lo saca del catálogo', () => {
  const app = nuevo();
  const nombres = () => ok(app.gas.api_productos()).productos.map((p) => p.nombre);
  const c = ok(comprar(app, [{ nombre: 'Nuevo', rubro: 'Radiadores', cantidad: 1, importe: 100 }]));
  const id = ok(app.gas.api_productos()).productos[0].id;
  const d = ok(comprar(app, [de(id, 2, 100)], { corrige: c.op_id }));
  const e = ok(comprar(app, [de(id, 3, 100)], { corrige: d.op_id }));
  ok(anular(app, e.op_id));
  assert.deepEqual(nombres(), []);
});

test('un producto dado de alta, corregida la compra y vendido, se queda en el catálogo', () => {
  const app = nuevo();
  const c = ok(comprar(app, [{ nombre: 'Nuevo', rubro: 'Radiadores', cantidad: 1, importe: 100 }]));
  const id = ok(app.gas.api_productos()).productos[0].id;
  const d = ok(comprar(app, [de(id, 2, 100)], { corrige: c.op_id }));
  ok(anular(app, ok(vender(app, id)).op_id));
  ok(anular(app, d.op_id));
  assert.equal(ok(app.gas.api_productos()).productos.length, 1);
});
