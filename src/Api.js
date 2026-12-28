/**
 * Contrato entre las pantallas y el servidor.
 *
 * Toda funcion publica (las que llama google.script.run) se llama api_* y es
 * una sola linea: return api_('api_x', PERMISOS.ALGUNO, function(usuario) { ... }).
 * Asi ninguna se saltea el control de permisos (tests/superficie.test.js).
 *
 * OJO: en Apps Script una funcion es privada solo si su nombre TERMINA en "_".
 * Empezar con "_" no la protege: se la puede llamar desde el navegador.
 *
 * Nunca tira: responde { ok: true, ... } o { ok: false, error }. `incierto: true`
 * avisa que no se sabe si llego a guardar: la app conserva la carga y su op_id
 * para reintentar sin duplicar. Solo datos simples: un Date adentro hace que
 * Google devuelva null sin avisar.
 */

const SIN_PERMISO = 'No tenés permisos para hacer esto.';
const ERROR_INESPERADO = 'Algo falló y no se pudo completar. Probá de nuevo en un rato.';

/** Error cuyo mensaje esta escrito para la persona. Los demas se muestran con un texto generico. */
function errorDeUso_(mensaje) {
  const e = new Error(mensaje);
  e.deUso = true;
  return e;
}

function api_(nombre, roles, fn) {
  try {
    olvidarFoto_();
    const usuario = usuarioActual_();
    if (!usuario || roles.indexOf(usuario.rol) === -1) return { ok: false, error: SIN_PERMISO };
    return Object.assign({ ok: true }, fn(usuario));
  } catch (e) {
    console.error(nombre + ': ' + (e && e.stack ? e.stack : e));
    const deUso = !!(e && e.deUso);
    return { ok: false, error: deUso ? e.message : ERROR_INESPERADO, incierto: !deUso || !!e.incierto };
  }
}
