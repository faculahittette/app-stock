# App Stock: instrucciones para Claude

App de stock, ventas y caja de un local chico. Conversación en español rioplatense.
El usuario principal casi no usa tecnología: **si cargar es tedioso, no lo hace**. Ante la duda, menos pasos.

## Forma de trabajo

- Este repo es la única fuente de verdad. Leer `docs/PENDIENTES.md` al empezar y actualizarlo al terminar,
  en el mismo commit. El plan está en `docs/PLAN.md`; toda decisión nueva va a `docs/DECISIONES.md`.
- Primero el test que falla, después el código. Cada bug corregido lleva su test.
- `npm test` en verde antes de cada push. Commits chicos, en español. A `main` lo que está listo para el
  local; los cambios grandes, primero a `prueba`.
- No decir "desplegado" sin haber visto el job `deploy` en verde y sin aviso de "Sin deploy".
- Cada etapa termina con una pausa: Facundo la prueba antes de seguir.
- SOLID, DRY, KISS. Un archivo por responsabilidad.
- Nunca commitear datos reales, mails ni credenciales. Los tests usan datos inventados.
- `faculahittette/gastos_mensuales` es solo referencia de lectura: no se modifica.

## Código

- **Una función de Apps Script es privada solo si su nombre TERMINA en `_`.** Las demás se pueden llamar desde
  el navegador. Públicas: `doGet` y `api_*`, nada más (`tests/superficie.test.js`).
- Toda `api_*` es `return api_('nombre', PERMISOS.X, function(usuario) { … })`. Nunca tira.
- Costos y ganancias: el servidor los saca de la respuesta si el rol no está en `PERMISOS.VEN_COSTOS`
  (hoy están los tres; Facundo puede pedir sacar al empleado, y los tests lo cubren con `costosOcultos`).
  No alcanza con ocultarlos en la pantalla.
- Errores para la persona: `errorDeUso_('texto que diga qué hacer')`. Los demás salen con un texto genérico y el
  detalle queda en el log.
- Solo `Hojas.js` conoce la planilla. Columnas: solo en `HOJAS`; nunca por número. Una columna nueva va al final:
  se agrega sola a las planillas que ya existen.
- Toda carga pasa por `registrarOperacion_`: escribe todo junto o nada, y el mismo `op_id` no se guarda dos veces.
- En la pantalla, toda carga usa `crearCarga('api_x')` y `enviar(…)`: conserva el `op_id` hasta que el servidor confirma,
  y emite `guardado`. Los productos se leen de `catalogo` (`Catalogo.html`). Lo difícil de deshacer: `conConfirmacion`.
- Fechas: texto `'YYYY-MM-DD'` y mes `'YYYY-MM'`. Nunca un `Date` en la planilla ni en una respuesta.
- Colores solo en `Estilos.html`. Texto que viene de datos: `textContent`, nunca `innerHTML`.
- Un permiso nuevo en `appsscript.json` obliga a todos a aceptar de nuevo: avisar antes.
- Todos los archivos comparten un espacio global: un nombre repetido pisa al otro (lo controla el linter).

## Negocio (no romper)

- El stock de un producto es siempre la suma de `stock_mov` (`stockPorProducto_`): no se guarda en otro lado.
- El stock no se edita, se mueve: venta descuenta, compra suma, todo queda como movimiento.
- Aviso de reposición para **todos** los productos: cuando `stock <= mínimo`. Cada producto tiene el suyo; arranca en 1.
- Comprar mercadería no es un gasto: se vuelve costo cuando se vende. El costo queda congelado en la venta.
- La ganancia se calcula sin IVA; la caja, con IVA.
- Nada se borra: se anula con el movimiento inverso (`api_anular`), con la fecha original. `libro.ref` dice qué fila
  anuló o resolvió a cuál; una operación con `ref` apuntándole está cerrada.
- `libro` = plata con IVA; `items` = renglones con precio con IVA y costo sin IVA congelado (`''` = no se sabe);
  `stock_mov` = unidades. Nunca se mezclan. Los números del plan son tests en `tests/ventas.test.js`.
- Una venta nunca se traba por falta de stock o de producto cargado: avisa y sigue.
