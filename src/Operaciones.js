/**
 * Toda carga pasa por aca: una operacion se guarda una sola vez, aunque el
 * celular la mande dos (doble toque, o reintento porque se perdio la respuesta).
 */

const OP_ID_VALIDO = /^[a-zA-Z0-9-]{8,64}$/;

/**
 * Guarda una operacion y sus filas, todo junto.
 *
 * @param {Object} op  { op_id, tipo, fecha 'YYYY-MM-DD', usuario, datos }
 * @param {Function} armar  () => { pedidos, resultado }. Corre dentro del lock y
 *   no escribe: devuelve los pedidos (pedidoAgregar_) y lo que se le responde a la app.
 * @return {Object} resultado; el original si la operacion ya estaba guardada.
 */
function registrarOperacion_(op, armar) {
  if (typeof op.op_id !== 'string' || !OP_ID_VALIDO.test(op.op_id)) throw new Error('op_id invalido: ' + op.op_id);
  const datos = JSON.stringify(op.datos);
  return conLock_(function() {
    const previa = leer_(HOJAS.OPERACIONES).filter(function(o) { return o.op_id === op.op_id; })[0];
    if (previa) {
      if (previa.tipo !== op.tipo || previa.datos !== datos) {
        throw errorDeUso_('Esto ya se había guardado con otros datos. Fijate en lo último que cargaste.');
      }
      return JSON.parse(previa.resultado);
    }
    const nueva = armar();
    aplicar_(nueva.pedidos.concat(pedidoAgregar_(HOJAS.OPERACIONES, [{
      op_id: op.op_id,
      tipo: op.tipo,
      fecha: op.fecha,
      periodo: periodoDe_(op.fecha),
      creado: ahora_(),
      usuario: op.usuario.mail,
      datos: datos,
      resultado: JSON.stringify(nueva.resultado)
    }])));
    return nueva.resultado;
  });
}
