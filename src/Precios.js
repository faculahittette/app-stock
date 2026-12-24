/** Reglas de precio. El precio es lo que paga el cliente, con IVA; el costo se guarda sin IVA. */

const IVA_GENERAL = 21;

/** % que se le suma al costo, si no se elige otro. */
const RECARGO_HABITUAL = 40;

/**
 * Precio de venta para un costo sin IVA, redondeado para arriba a $500. Pura.
 * La pantalla usa esta misma funcion (App.html la incluye): no depende de nada de afuera.
 */
function precioSugerido_(costo, recargo) {
  const IVA = 21, REDONDEO = 500;
  const exacto = costo * (100 + recargo) * (100 + IVA) / 10000;
  return Math.ceil(Math.round(exacto * 100) / 100 / REDONDEO) * REDONDEO;
}
