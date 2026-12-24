/**
 * Fechas como texto: dia 'YYYY-MM-DD', periodo 'YYYY-MM'. Nunca se guardan ni
 * se mandan objetos Date, asi no hay corrimientos por zona horaria.
 */

const TZ = 'America/Argentina/Buenos_Aires';

function hoy_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }

/** Momento actual, para auditoria: 'YYYY-MM-DD HH:mm:ss'. */
function ahora_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss'); }

/** true si es 'YYYY-MM-DD' y ese dia existe. Pura. */
function esDia_(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s));
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.toISOString().slice(0, 10) === m[0];
}

/** Dias de `desde` a `hasta`. Pura. */
function diasEntre_(desde, hasta) { return Math.round((Date.parse(hasta) - Date.parse(desde)) / 86400000); }

/** Mes al que pertenece un dia. Pura. */
function periodoDe_(dia) {
  if (!esDia_(dia)) throw errorDeUso_('La fecha no es válida: ' + dia);
  return dia.slice(0, 7);
}

/** Dia elegido en una carga, o hoy. No admite dias que todavia no llegaron. */
function diaDeCarga_(fecha) {
  if (!fecha) return hoy_();
  if (!esDia_(fecha) || fecha > hoy_()) throw errorDeUso_('Revisá la fecha: tiene que ser de hoy o de un día anterior.');
  return fecha;
}
