/** Un solo lock para toda escritura. Reentrante: quien ya lo tiene, sigue. */

/** Menos que el limite del navegador (LIMITE_MS en Comun.html). */
const ESPERA_LOCK_MS = 20000;

let nivelLock = 0;

function conLock_(fn) {
  if (nivelLock > 0) return fn();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(ESPERA_LOCK_MS)) {
    const e = errorDeUso_('Se está guardando otra carga. Esperá unos segundos y probá de nuevo.');
    e.incierto = true;   // si esto era un reintento, el primer intento pudo haber guardado
    throw e;
  }
  nivelLock = 1;
  olvidarFoto_();     // lo leido antes del lock pudo haber cambiado
  try { return fn(); } finally { nivelLock = 0; lock.releaseLock(); }
}
