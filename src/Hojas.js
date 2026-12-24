/**
 * Unico acceso a la planilla. El resto del codigo no conoce Sheets: pide filas
 * como objetos y entrega filas como objetos.
 *
 * Usa la API de Sheets porque su batchUpdate es atomico: una venta que toca
 * varias hojas entra entera o no entra. Los textos se escriben como texto
 * literal, asi que '2026-12' no se vuelve fecha ni '=A1' se vuelve formula.
 */

/** Layout: unica definicion de hojas y columnas. `id` lo elige la app al crear la hoja. */
const HOJAS = {
  OPERACIONES: {
    id: 1001, nombre: 'operaciones',
    columnas: ['op_id', 'tipo', 'fecha', 'periodo', 'creado', 'usuario', 'datos', 'resultado']
  },
  // 1002 fue la hoja de prueba de la etapa 1: no reusar ese id.
  PRODUCTOS: {
    id: 1003, nombre: 'productos',
    columnas: ['id', 'rubro', 'nombre', 'autos', 'codigo', 'marca', 'costo', 'precio', 'minimo', 'activo']
  },
  // El stock de un producto es la suma de `cantidad`: no se guarda en otro lado.
  STOCK_MOV: {
    id: 1004, nombre: 'stock_mov',
    columnas: ['op_id', 'fecha', 'producto_id', 'cantidad', 'motivo', 'costo', 'usuario']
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
  if (pedidos.length) Sheets.Spreadsheets.batchUpdate({ requests: pedidos }, idPlanilla_());
}

/** Crea las hojas que falten. Solo consulta la planilla cuando cambio el layout. */
function asegurarHojas_() {
  const props = PropertiesService.getScriptProperties();
  const esquema = JSON.stringify(HOJAS);
  if (props.getProperty(PROP_ESQUEMA) === esquema) return;
  conLock_(function() {
    const existentes = Sheets.Spreadsheets.get(idPlanilla_(), { fields: 'sheets.properties(sheetId,title)' })
      .sheets.map(function(s) { return s.properties.sheetId; });
    const faltan = Object.keys(HOJAS).map(function(k) { return HOJAS[k]; })
      .filter(function(h) { return existentes.indexOf(h.id) === -1; });
    aplicar_([].concat.apply([], faltan.map(function(h) {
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

/** Filas de `hoja` como objetos. */
function leer_(hoja) { return filas_(hoja).map(function(f) { return f.fila; }); }

/**
 * [{ n, fila }]: `n` es el renglon para pedidosActualizar_, y solo vale dentro del
 * mismo conLock_. Falla si alguien cambio las columnas a mano.
 */
function filas_(hoja) {
  asegurarHojas_();
  const valores = Sheets.Spreadsheets.Values.get(idPlanilla_(), hoja.nombre,
    { valueRenderOption: 'UNFORMATTED_VALUE' }).values || [];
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
