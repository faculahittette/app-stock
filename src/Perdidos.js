/** «Me pidieron y no había»: muestra que ventas se pierden, para decidir que traer. */

function api_anotarPerdido(datos) {
  return api_('api_anotarPerdido', PERMISOS.TODOS, function(usuario) {
    const d = datos || {}, fecha = hoy_();
    const detalle = String(d.detalle || '').trim().replace(/\s+/g, ' ').slice(0, LARGO_MAXIMO.nombre);
    if (!detalle) throw errorDeUso_('Escribí qué te pidieron.');
    return registrarOperacion_(
      { op_id: d.op_id, tipo: 'no_habia', fecha: fecha, usuario: usuario, datos: { detalle: detalle } },
      function() {
        return {
          pedidos: [pedidoAgregar_(HOJAS.PERDIDOS,
            [{ op_id: d.op_id, fecha: fecha, detalle: detalle, usuario: usuario.mail, activo: true }])],
          resultado: { detalle: detalle }
        };
      });
  });
}

/** Saca de la lista todas las veces que se pidio eso. */
function api_borrarPerdido(datos) {
  return api_('api_borrarPerdido', PERMISOS.TODOS, function(usuario) {
    const d = datos || {}, detalle = String(d.detalle || '');
    return registrarOperacion_(
      { op_id: d.op_id, tipo: 'no_habia_baja', fecha: hoy_(), usuario: usuario, datos: { detalle: detalle } },
      function() {
        const iguales = filas_(HOJAS.PERDIDOS).filter(function(f) { return clave_(f.fila.detalle) === clave_(detalle); });
        return {
          pedidos: [].concat.apply([], iguales.map(function(f) { return pedidosActualizar_(HOJAS.PERDIDOS, f.n, { activo: false }); })),
          resultado: { detalle: detalle }
        };
      });
  });
}

/** [{ detalle, veces }] de lo mas nuevo a lo mas viejo, juntando lo que es lo mismo. Pura. */
function perdidosAgrupados_(filas) {
  const grupos = {}, orden = [];
  filas.filter(function(f) { return f.activo === true; }).reverse().forEach(function(f) {
    const k = clave_(f.detalle);
    if (!grupos[k]) { grupos[k] = { detalle: f.detalle, veces: 0 }; orden.push(k); }
    grupos[k].detalle = f.detalle;      // queda como se escribio la primera vez
    grupos[k].veces++;
  });
  return orden.map(function(k) { return grupos[k]; });
}
