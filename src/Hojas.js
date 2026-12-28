/**
 * Unico acceso a la planilla. El resto del codigo no conoce Sheets: pide filas
 * como objetos y entrega filas como objetos.
 *
 * Usa la API de Sheets porque su batchUpdate es atomico: una venta que toca
 * varias hojas entra entera o no entra. Los textos se escriben como texto
 * literal, asi que '2026-12' no se vuelve fecha ni '=A1' se vuelve formula.
 */

/**
 * Layout: unica definicion de hojas y columnas. `id` lo elige la app al crear la hoja.
 * Una columna nueva va siempre al final: asegurarHojas_ la agrega sola a las hojas que ya existen.
 */
const HOJAS = {
  OPERACIONES: {
    id: 1001, nombre: 'operaciones',
    columnas: ['op_id', 'tipo', 'fecha', 'periodo', 'creado', 'usuario', 'datos', 'resultado']
  },
  // 1002 fue la hoja de prueba de la etapa 1: no reusar ese id.
  PRODUCTOS: {
    id: 1003, nombre: 'productos',
    columnas: ['id', 'rubro', 'nombre', 'autos', 'codigo', 'marca', 'costo', 'precio', 'minimo', 'activo', 'pedido', 'ultimo_costo', 'proveedor']
  },
  // El stock de un producto es la suma de `cantidad`: no se guarda en otro lado.
  STOCK_MOV: {
    id: 1004, nombre: 'stock_mov',
    columnas: ['op_id', 'fecha', 'producto_id', 'cantidad', 'motivo', 'costo', 'usuario']
  },
  // Una fila por hecho del negocio. `monto` es lo que entro (+) o salio (-) de plata, con IVA.
  // `ref` apunta a la operacion que esta fila anula o resuelve. `iva`: el de un gasto con factura A.
  LIBRO: {
    id: 1005, nombre: 'libro',
    columnas: ['op_id', 'fecha', 'creado', 'tipo', 'detalle', 'medio', 'monto', 'ref', 'usuario', 'iva']
  },
  // Renglones de cada venta. Precio con IVA; costo sin IVA, el de ese momento ('' = no se sabe).
  ITEMS: {
    id: 1006, nombre: 'items',
    columnas: ['op_id', 'fecha', 'producto_id', 'detalle', 'cantidad', 'precio', 'costo', 'iva']
  },
  // Renglones de cada compra. `costo` sin IVA; `importe` como figura en la factura (ver facturas_).
  // `antes` y `despues`: la ficha del producto, para poder anular.
  COMPRAS: {
    id: 1007, nombre: 'compras',
    columnas: ['op_id', 'fecha', 'producto_id', 'detalle', 'cantidad', 'costo', 'importe', 'factura', 'proveedor', 'antes', 'despues']
  },
  // Gastos que se pagan todos los meses: la app pregunta por los que faltan.
  GASTOS_FIJOS: {
    id: 1008, nombre: 'gastos_fijos',
    columnas: ['nombre', 'activo', 'op_id']      // op_id: la carga que lo activo
  },
  // «Me pidieron y no habia»: las ventas que se pierden.
  PERDIDOS: {
    id: 1009, nombre: 'no_habia',
    columnas: ['op_id', 'fecha', 'detalle', 'usuario', 'activo']
  },
  // `items`: los renglones en JSON. `venta`: el op_id de la venta si se concreto.
  PRESUPUESTOS: {
    id: 1010, nombre: 'presupuestos',
    columnas: ['op_id', 'fecha', 'items', 'total', 'venta', 'borrado', 'usuario']
  }
};

const PROP_ESQUEMA = 'ESQUEMA';

function idPlanilla_() { return SpreadsheetApp.getActive().getId(); }

/** Valor de JS -> celda de la API. Falla ante lo que no sea un dato simple. Pura. */
function celda_(v) {
  if (v === '' || v === null || v === undefined) return {};
  if (typeof v === 'string') return { userEnteredValue: { stringValue: v } };
  if (typeof v === 'number' && isFinite(v)) return { userEnteredValue: { numberValue: v } };
  if (typeof v === 'boolean') return { userEnteredValue: { boolValue: v } };
  throw new Error('No se puede guardar en la planilla: ' + v);
}

/** Pedido que agrega `filas` (objetos) al final de `hoja`. Pura. */
function pedidoAgregar_(hoja, filas) {
  return {
    appendCells: {
      sheetId: hoja.id,
      fields: 'userEnteredValue',
      rows: filas.map(function(fila) {
        Object.keys(fila).forEach(function(k) {
          if (hoja.columnas.indexOf(k) === -1) throw new Error('La hoja ' + hoja.nombre + ' no tiene la columna ' + k);
        });
        return { values: hoja.columnas.map(function(c) { return celda_(fila[c]); }) };
      })
    }
  };
}

/** Pedidos que cambian solo las columnas de `campos` en el renglon `n` (de filas_). Pura. */
function pedidosActualizar_(hoja, n, campos) {
  return Object.keys(campos).map(function(c) {
    const col = hoja.columnas.indexOf(c);
    if (col === -1) throw new Error('La hoja ' + hoja.nombre + ' no tiene la columna ' + c);
    return {
      updateCells: {
        range: { sheetId: hoja.id, startRowIndex: n, endRowIndex: n + 1, startColumnIndex: col, endColumnIndex: col + 1 },
        fields: 'userEnteredValue',
        rows: [{ values: [celda_(campos[c])] }]
      }
    };
  });
}

/** Aplica todos los pedidos juntos: o entran todos o ninguno. */
function aplicar_(pedidos) {
  if (!pedidos.length) return;
  olvidarFoto_();
  conCuota_(function() { Sheets.Spreadsheets.batchUpdate({ requests: pedidos }, idPlanilla_()); });
}

/** Pausas antes de reintentar, en ms. Suman menos que lo que la pantalla espera. */
const ESPERAS_DE_CUOTA = [2000, 4000, 8000];

/** Google limita los pedidos por minuto y rechaza sin hacer nada: se puede reintentar. */
function conCuota_(pedir) {
  for (let intento = 0; ; intento++) {
    try {
      return pedir();
    } catch (e) {
      if (!/Quota exceeded|RATE_LIMIT/i.test(String(e.message))) throw e;
      console.error('cuota de Sheets: ' + e.message);
      if (intento >= ESPERAS_DE_CUOTA.length) {
        throw errorDeUso_('Google pidió esperar porque hubo muchos pedidos seguidos. Probá de nuevo en un minuto.');
      }
      Utilities.sleep(ESPERAS_DE_CUOTA[intento]);
    }
  }
}

/** Crea las hojas y columnas que falten. Solo consulta la planilla cuando cambio el layout. */
function asegurarHojas_() {
  const props = PropertiesService.getScriptProperties();
  const esquema = JSON.stringify(HOJAS);
  if (props.getProperty(PROP_ESQUEMA) === esquema) return;
  conLock_(function() {
    const existentes = Sheets.Spreadsheets.get(idPlanilla_(), { fields: 'sheets.properties(sheetId,title)' })
      .sheets.map(function(s) { return s.properties.sheetId; });
    aplicar_([].concat.apply([], Object.keys(HOJAS).map(function(k) {
      const h = HOJAS[k];
      if (existentes.indexOf(h.id) !== -1) return columnasQueFaltan_(h);
      const encabezado = {};
      h.columnas.forEach(function(c) { encabezado[c] = c; });
      return [
        { addSheet: { properties: { sheetId: h.id, title: h.nombre, gridProperties: { frozenRowCount: 1 } } } },
        pedidoAgregar_(h, [encabezado])
      ];
    })));
    props.setProperty(PROP_ESQUEMA, esquema);
  });
}

const FORMATO_DE_LECTURA = 'UNFORMATTED_VALUE';

/**
 * Todas las hojas, leidas de una vez: cuenta como un solo pedido. Vale mientras no
 * se escriba, y la olvidan cada llamada de la app y cada toma del lock.
 */
let foto = null;
function olvidarFoto_() { foto = null; }

function valores_(hoja) {
  if (!foto) {
    const nombres = Object.keys(HOJAS).map(function(k) { return HOJAS[k].nombre; });
    const leidas = conCuota_(function() {
      return Sheets.Spreadsheets.Values.batchGet(idPlanilla_(), { ranges: nombres, valueRenderOption: FORMATO_DE_LECTURA });
    }).valueRanges;
    foto = {};
    nombres.forEach(function(nombre, i) { foto[nombre] = leidas[i].values || []; });
  }
  return foto[hoja.nombre];
}

/** Pedidos para sumar las columnas nuevas. Si alguien toco el encabezado no hace nada: avisa filas_. */
function columnasQueFaltan_(hoja) {
  // De a una: mientras se crean las hojas todavia no estan todas.
  const actuales = (conCuota_(function() {
    return Sheets.Spreadsheets.Values.get(idPlanilla_(), hoja.nombre, { valueRenderOption: FORMATO_DE_LECTURA });
  }).values || [])[0] || [], nuevas = {};
  if (actuales.join() !== hoja.columnas.slice(0, actuales.length).join()) return [];
  hoja.columnas.slice(actuales.length).forEach(function(c) { nuevas[c] = c; });
  return pedidosActualizar_(hoja, 0, nuevas);
}

/**
 * Copia los datos a una planilla nueva, en el Drive de quien usa la app. Hoja por hoja y
 * no con Spreadsheet.copy, que copiaria tambien el codigo y dejaria un proyecto por respaldo.
 */
function copiarPlanilla_(nombre) {
  const copia = SpreadsheetApp.create(nombre), vacia = copia.getSheets()[0];
  SpreadsheetApp.getActive().getSheets().forEach(function(h) { h.copyTo(copia).setName('copia ' + h.getName()); });
  copia.deleteSheet(vacia);
  copia.getSheets().forEach(function(h) { h.setName(h.getName().replace(/^copia /, '')); });
}

/** Filas de `hoja` como objetos. */
function leer_(hoja) { return filas_(hoja).map(function(f) { return f.fila; }); }

/**
 * [{ n, fila }]: `n` es el renglon para pedidosActualizar_, y solo vale dentro del
 * mismo conLock_. Falla si alguien cambio las columnas a mano.
 */
function filas_(hoja) {
  asegurarHojas_();
  const valores = valores_(hoja);
  const encabezado = valores[0] || [];
  if (hoja.columnas.join() !== encabezado.join()) {
    throw errorDeUso_('Alguien cambió las columnas de la hoja "' + hoja.nombre + '" en la planilla. Avisale a Facu.');
  }
  return valores.map(function(r, n) {
    const fila = {};
    hoja.columnas.forEach(function(c, i) { fila[c] = r[i] === undefined ? '' : r[i]; });
    return { n: n, fila: fila };
  }).filter(function(f) { return f.n > 0 && valores[f.n].length; });
}
