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
  assert.equal(app.gas.api_guardarProducto({ op_id: '12345678', rubro: 'Otros', nombre: 'x', stock: 1 }).ok, true);
});

test('superficie: si se le ocultan los costos al empleado, ninguna api_* se los manda', () => {
  const COSTO = 777123, app = cargarProyecto({ destino: 'prueba', costosOcultos: true });
  const alta = { rubro: 'Otros', nombre: 'x', costo: COSTO, stock: 3 };
  app.gas.api_guardarProducto({ ...alta, op_id: 'producto-1' });
  assert.ok(JSON.stringify(app.gas.api_productos()).includes(COSTO), 'el dueño sí los ve');
  const venta = { medio: 'Efectivo', items: [{ producto_id: 'producto-1', cantidad: 1, precio: 5 }] };
  app.gas.api_vender({ ...venta, op_id: 'venta-del-dueno' });
  app.gas.api_cambiarFallado({ op_id: 'falla-del-dueno', producto_id: 'producto-1' });
  app.gas.api_presupuestar({ op_id: 'presupuesto-1', items: venta.items });
  app.gas.api_guardarProducto({ ...alta, op_id: 'precio-inicial', id: 'producto-1', precio: 5 });
  app.comoUsuario('hijo@test.com');
  const pedidos = {
    api_vender: venta, api_anular: { ref: 'venta-del-dueno' }, api_cambiarFallado: { producto_id: 'producto-1' },
    api_resolverFalla: { ref: 'falla-del-dueno', repuesto: true }, api_marcarPedido: { producto_id: 'producto-1' },
    api_guardarProducto: { ...alta, id: 'producto-1' }, api_ajustarStock: { producto_id: 'producto-1', motivo: 'conteo', cantidad: 9 },
    api_comprar: { medio: 'Efectivo', factura: 'con_iva', items: [{ producto_id: 'producto-1', cantidad: 1, importe: 7 }] },
    api_anotarSalida: { tipo: 'gasto', detalle: 'Luz', monto: 5, medio: 'Efectivo' }, api_dejarDeRepetir: { nombre: 'Luz' },
    api_contarCaja: { contado: 100 }, api_anotarPerdido: { detalle: 'x' }, api_borrarPerdido: { detalle: 'x' },
    api_presupuestar: { items: venta.items }, api_borrarPresupuesto: { ref: 'presupuesto-1' },
    api_cambiarPrecios: { cambios: [{ producto_id: 'producto-1', antes: 5, precio: 6 }] } };
  const permitidas = [];
  for (const n of publicas().filter((x) => x.startsWith('api_'))) {
    const r = app.gas[n]({ op_id: 'hijo-' + n.slice(4, 12), ...pedidos[n] });
    if (r.ok) permitidas.push(n);
    assert.doesNotMatch(JSON.stringify(r), /costo|777123/i, n);
  }
  // Una api_* nueva necesita datos validos en `pedidos`: si no, no se prueba lo que responde.
  assert.deepEqual(permitidas, publicas().filter((x) => x.startsWith('api_') && !['api_autoprueba', 'api_plata'].includes(x)));
  assert.doesNotMatch(app.gas.doGet().getContent(), /777123/);
});
