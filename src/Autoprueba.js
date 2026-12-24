/**
 * Comprueba contra el Google real lo que los tests solo simulan. Escribe filas,
 * asi que corre unicamente en la app de prueba.
 */

function api_autoprueba() {
  return api_('api_autoprueba', PERMISOS.SOLO_ADMIN, function(usuario) {
    if (despliegue_().destino !== 'prueba') throw errorDeUso_('La autoprueba solo corre en la app de prueba.');
    asegurarHojas_();
    return { pruebas: AUTOPRUEBAS.map(function(p) { return correrPrueba_(p, usuario); }) };
  });
}

function correrPrueba_(prueba, usuario) {
  const inicio = Date.now();
  let error = '';
  try {
    prueba.fn(usuario);
  } catch (e) {
    error = e.message || String(e);
    console.error('autoprueba "' + prueba.nombre + '": ' + error);
  }
  return { nombre: prueba.nombre, paso: !error, error: error, ms: Date.now() - inicio };
}

function comprobar_(condicion, mensaje) { if (!condicion) throw new Error(mensaje); }

const AUTOPRUEBAS = [
  { nombre: 'Un guardado con error no deja nada escrito', fn: function() {
    const antes = leer_(HOJAS.NOTAS).length;
    let fallo = false;
    try {
      aplicar_([
        pedidoAgregar_(HOJAS.NOTAS, [{ op_id: 'autoprueba-atomica', texto: 'no tiene que quedar' }]),
        pedidoAgregar_({ id: 999999, nombre: 'inexistente', columnas: ['x'] }, [{ x: 'x' }])
      ]);
    } catch (e) {
      console.log('Error esperado: ' + e.message);
      fallo = true;
    }
    comprobar_(fallo, 'Google acepto un pedido invalido');
    comprobar_(leer_(HOJAS.NOTAS).length === antes, 'quedo escrita la parte valida');
  } },
  { nombre: 'La misma operacion dos veces se guarda una sola', fn: function(usuario) {
    const id = Utilities.getUuid();
    const guardar = function() {
      registrarOperacion_({ op_id: id, tipo: 'autoprueba', fecha: hoy_(), usuario: usuario, datos: {} }, function() {
        return { pedidos: [], resultado: {} };
      });
    };
    guardar();
    guardar();
    comprobar_(leer_(HOJAS.OPERACIONES).filter(function(o) { return o.op_id === id; }).length === 1, 'se duplico');
  } },
  { nombre: 'El mes y los textos raros se guardan como texto', fn: function(usuario) {
    const id = Utilities.getUuid();
    registrarOperacion_({ op_id: id, tipo: 'autoprueba', fecha: '2026-12-01', usuario: usuario, datos: '=1+1' },
      function() { return { pedidos: [], resultado: {} }; });
    const o = leer_(HOJAS.OPERACIONES).filter(function(x) { return x.op_id === id; })[0];
    comprobar_(o.periodo === '2026-12' && o.fecha === '2026-12-01', 'la fecha cambio: ' + o.fecha + ' / ' + o.periodo);
    comprobar_(o.datos === '"=1+1"', 'el texto cambio: ' + o.datos);
  } }
];
