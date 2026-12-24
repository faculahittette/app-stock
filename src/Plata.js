/**
 * La pestaña Plata: que entro y salio en un mes, y si se gano. La ganancia va sin
 * IVA y cuenta la mercaderia recien cuando se vende; la caja, con IVA.
 */

/** datos: { periodo 'YYYY-MM' ('' = el actual) }. */
function api_plata(datos) {
  return api_('api_plata', PERMISOS.VEN_COSTOS, function(usuario) {
    const actual = periodoDe_(hoy_()), periodo = String((datos || {}).periodo || actual);
    const libro = leer_(HOJAS.LIBRO), cerradas = cerradas_(libro), visibles = visibles_(libro);
    const delMes = visibles.filter(function(l) { return l.fecha.slice(0, 7) === periodo; });
    const meses = [actual].concat(visibles.map(function(l) { return l.fecha.slice(0, 7); }))
      .filter(function(m, i, todos) { return todos.indexOf(m) === i; }).sort().reverse();
    const vigentes = vigentes_(libro);
    const totales = entradasYSalidas_(vigentes.filter(function(l) { return l.fecha.slice(0, 7) === periodo; }));
    const resultado = gananciaDe_(periodo, libro, vigentes);
    return {
      periodo: periodo, meses: meses, entro: totales.entro, salio: totales.salio,
      ganancia: resultado.ganancia, sinDato: resultado.sinDato, caja: efectivoEsperado_(libro),
      contada: vigentes.some(function(l) { return l.tipo === 'caja'; }),
      movimientos: movimientos_(usuario, delMes.slice().reverse(), cerradas)
        .sort(function(a, b) { return b.fecha.localeCompare(a.fecha); }),
      fijos: leer_(HOJAS.GASTOS_FIJOS).filter(function(f) { return f.activo === true; }).map(function(f) { return f.nombre; })
    };
  });
}

/** Sin contar las diferencias de caja, que no son ni una venta ni un pago. Pura. */
function entradasYSalidas_(vigentes) {
  let entro = 0, salio = 0;
  vigentes.filter(function(l) { return l.tipo !== 'caja'; }).forEach(function(l) {
    if (l.monto > 0) entro += l.monto; else salio -= l.monto;
  });
  return { entro: centavos_(entro), salio: centavos_(salio) };
}

/** { ganancia, sinDato: ventas que no se pudieron contar por no saber el costo }. */
function gananciaDe_(periodo, libro, vigentes) {
  const delMes = function(f) { return f.fecha.slice(0, 7) === periodo; };
  let ganancia = 0;
  const sinDato = {};
  // Las anulaciones estan como renglones contrarios: sumar todo alcanza.
  leer_(HOJAS.ITEMS).filter(delMes).forEach(function(i) {
    if (i.costo === '') { if (i.cantidad > 0) sinDato[i.op_id] = true; return; }
    ganancia += i.cantidad * (i.precio / (1 + i.iva / 100) - i.costo);
  });
  const stockMov = leer_(HOJAS.STOCK_MOV);
  stockMov.filter(delMes).forEach(function(m) {
    if (m.motivo === 'rotura') ganancia += m.cantidad * Number(m.costo);
  });
  vigentes.filter(delMes).forEach(function(l) {
    if (l.tipo === 'gasto') ganancia += l.monto;
    if (l.tipo !== 'falla_perdida') return;
    stockMov.filter(function(m) { return m.op_id === l.ref; })
      .forEach(function(m) { ganancia += m.cantidad * Number(m.costo); });
  });
  const vivas = vigentes.map(function(l) { return l.op_id; });
  return { ganancia: centavos_(ganancia),
    sinDato: Object.keys(sinDato).filter(function(id) { return vivas.indexOf(id) !== -1; }).length };
}
