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

/**
 * Precio con un aumento (o rebaja) en %. Redondea a $10, $100 o $500 segun el tamaño, para
 * arriba al subir y para abajo al bajar. Pura; la usa la pantalla.
 */
function precioConAumento_(precio, porcentaje) {
  const exacto = Math.round(precio * (100 + porcentaje)) / 100;
  const paso = exacto <= 1000 ? 10 : exacto <= 10000 ? 100 : 500;
  return (porcentaje < 0 ? Math.floor : Math.ceil)(exacto / paso) * paso;
}

/**
 * Cambia precios de a muchos. datos: { op_id, cambios: [{ producto_id, antes, precio }] }.
 * La pantalla manda exactamente lo que se vio: si algun precio ya no es `antes`, no cambia ninguno.
 */
function api_cambiarPrecios(datos) {
  return api_('api_cambiarPrecios', PERMISOS.TODOS, function(usuario) {
    const d = datos || {};
    if (!Array.isArray(d.cambios) || !d.cambios.length) throw errorDeUso_('No hay precios para cambiar.');
    const cambios = d.cambios.map(function(c) {
      const precio = numero_(c.precio, 'el precio', { max: MONTO_MAXIMO });
      if (!precio) throw errorDeUso_('Revisá los precios: ninguno puede quedar en cero.');
      return { producto_id: String(c.producto_id), antes: c.antes, precio: precio };
    });
    return registrarOperacion_(
      { op_id: d.op_id, tipo: 'precios', fecha: hoy_(), usuario: usuario, datos: { cambios: cambios } },
      function() {
        const filas = filas_(HOJAS.PRODUCTOS);
        return {
          pedidos: [].concat.apply([], cambios.map(function(c) {
            const f = buscarProducto_(filas, c.producto_id);
            if (f.fila.precio !== c.antes) throw errorDeUso_('Los precios cambiaron mientras mirabas. Volvé a calcular.');
            return pedidosActualizar_(HOJAS.PRODUCTOS, f.n, { precio: c.precio });
          })),
          resultado: { cantidad: cambios.length }
        };
      });
  });
}
