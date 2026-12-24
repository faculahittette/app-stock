/**
 * Respaldo semanal: una copia de los datos en el Drive de quien abre la app. La
 * app lo pide al abrirse, sin hacer esperar a nadie; aca se decide si ya toca.
 */

const DIAS_ENTRE_RESPALDOS = 7;
const PROP_RESPALDO = 'RESPALDO';

function api_respaldar() {
  return api_('api_respaldar', PERMISOS.TODOS, function() {
    const props = PropertiesService.getScriptProperties(), hoy = hoy_();
    const anterior = props.getProperty(PROP_RESPALDO) || '';
    if (anterior && diasEntre_(anterior, hoy) < DIAS_ENTRE_RESPALDOS) return { ultimo: anterior, nuevo: false };
    // Se anota antes de copiar, para que dos personas a la vez no hagan dos; si falla, se desanota.
    const meToca = conLock_(function() {
      if ((props.getProperty(PROP_RESPALDO) || '') !== anterior) return false;
      props.setProperty(PROP_RESPALDO, hoy);
      return true;
    });
    if (!meToca) return { ultimo: hoy, nuevo: false };
    try {
      copiarPlanilla_('Respaldo ' + TITULO + (despliegue_().destino === 'prueba' ? ' PRUEBA' : '') + ' ' + hoy);
    } catch (e) {
      props.setProperty(PROP_RESPALDO, anterior);
      throw e;
    }
    return { ultimo: hoy, nuevo: true };
  });
}
