/** Etapa 1: la carga mas chica posible, para probar la base de punta a punta. */

const NOTAS_VISIBLES = 5;
const NOTA_MAX = 200;

function api_notas() {
  return api_('api_notas', PERMISOS.TODOS, function() {
    return {
      notas: leer_(HOJAS.NOTAS).slice(-NOTAS_VISIBLES).reverse().map(function(n) {
        return { fecha: n.fecha, texto: n.texto };
      })
    };
  });
}

function api_guardarNota(datos) {
  return api_('api_guardarNota', PERMISOS.TODOS, function(usuario) {
    const texto = String((datos && datos.texto) || '').trim();
    if (!texto) throw errorDeUso_('Escribí algo antes de guardar.');
    if (texto.length > NOTA_MAX) throw errorDeUso_('Es muy largo: hasta ' + NOTA_MAX + ' letras.');
    const fecha = hoy_();
    return registrarOperacion_(
      { op_id: datos.op_id, tipo: 'nota', fecha: fecha, usuario: usuario, datos: { texto: texto } },
      function() {
        return {
          pedidos: [pedidoAgregar_(HOJAS.NOTAS, [
            { op_id: datos.op_id, fecha: fecha, texto: texto, usuario: usuario.mail }])],
          resultado: { fecha: fecha, texto: texto }
        };
      });
  });
}
