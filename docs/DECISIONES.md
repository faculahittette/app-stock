# Decisiones

Las del negocio y su explicación están en `PLAN.md`. Acá, las técnicas y los supuestos.

| Fecha | Decisión | Por qué |
| --- | --- | --- |
| 24/12/2026 | Google Sheets + Apps Script, cada persona con su cuenta | Tres usuarios y volumen chico; muestra "No tenés permisos" sin construir un login. Se revisa si hay empleados de afuera de la familia, si hace falta vender sin internet o si una pantalla tarda más de 4 s |
| 24/12/2026 | El empleado ve todo, costos y ganancias incluidos | Es el hijo del dueño y va a recibir mercadería. Facundo: si el dueño pide restringirlo, se cambia (`PERMISOS.VEN_COSTOS`) |
| 24/12/2026 | La lista de usuarios va en las propiedades del script | Permite rechazar a un extraño sin leer la planilla, y los mails quedan fuera del repo |
| 24/12/2026 | Se escribe con `batchUpdate` de la API de Sheets | [Es atómico](https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets/batchUpdate): reemplaza al "cabecera al final" del brief. La autoprueba lo comprueba en Google |
| 24/12/2026 | `main` y `prueba` son proyectos distintos, cada uno con su planilla | Con un solo proyecto compartirían configuración y lock, y la prueba escribiría en datos reales |
| 24/12/2026 | El deploy exige respuesta JSON de clasp | clasp 3.4.1 puede terminar en 0 ante un error: el deploy quedaría verde sin desplegar |
| 24/12/2026 | El deploy compara contra el commit que Google tiene desplegado, no contra el push anterior | Si un deploy falla o GitHub saltea uno porque llegaron varios juntos, el siguiente lo recupera |
| 24/12/2026 | Sin permiso de Drive | Pediría a todos acceso a todo su Drive. El respaldo se resuelve con `Spreadsheet.copy` |
| 24/12/2026 | Aviso de reposición para todos los productos, con mínimo propio que arranca en 1 | Pedido de Facundo |
| 24/12/2026 | Sin importador de Excel | El dueño lleva todo de memoria; se arranca con un conteo |
| 24/12/2026 | Etapas 0 a 3 con Opus 5.6; 4 a 6 con Sonnet 5.6 y revisión de Opus | Aprobado por Facundo |
| 24/12/2026 | El stock se calcula sumando `stock_mov`; no se guarda en `productos` | Un solo dato: no puede quedar distinto de sus movimientos, y sobra la verificación nocturna |
| 24/12/2026 | Autos y códigos van como texto en el producto, sin hojas aparte | Cargar es escribir "Gol 2008 a 2016"; la búsqueda entiende el rango de años |
| 24/12/2026 | Un producto se da de alta solo con rubro y nombre; precio, costo y el resto son opcionales | El dueño tiene todo en la cabeza: si la ficha pide mucho, no la carga |
| 24/12/2026 | El conteo inicial es la misma alta de productos: pide cuántos hay y sigue con el próximo del rubro | No hay catálogo previo contra el cual contar |
| 24/12/2026 | El respaldo semanal pasa a la etapa 3 | Hasta que haya ventas alcanza con el historial de versiones de Google Sheets |
| 24/12/2026 | Presupuestos por WhatsApp: la app abre WhatsApp con el texto escrito y el dueño toca enviar | Elegido por Facundo: gratis, sin API de WhatsApp Business. Se convierte en venta con un toque (etapa 6) |
| 24/12/2026 | Una anulación lleva la fecha de la venta original | Corrige un error de carga: ese día y ese mes quedan como si no hubiera pasado. `creado` guarda cuándo se anuló |
| 24/12/2026 | La primera venta de un producto sin precio le pone el precio cobrado | Un dato menos para cargar |
| 24/12/2026 | El nombre del producto incluye el auto; "otros autos" es opcional | Al probarla, Facundo lo escribió así |
| 24/12/2026 | El respaldo semanal lo dispara la app al abrirse y copia hoja por hoja, sin activador ni `Spreadsheet.copy` | `copy` duplica también el proyecto de Apps Script; por eso hay 9 proyectos de la app de finanzas. La copia queda en el Drive de quien abrió la app |
| 24/12/2026 | Corregir es una sola operación (`corrige`): anula la anterior y guarda la nueva | No se pierde la carga si se cierra la app en el medio, y los productos conservan el costo de ese momento |
| 24/12/2026 | Anular una compra con otras posteriores saca solo su aporte al costo promedio | Restaurar la foto anterior dejaba el costo mal |
| 24/12/2026 | Solo se anula el último conteo de caja | Los conteos se calculan sobre el anterior |
| 24/12/2026 | La rotura queda en el libro con monto 0 | Se puede ver y anular como cualquier carga |
| 24/12/2026 | Gasto con factura A: se guarda el importe de IVA, sugerido al 21% y editable | Algunos servicios tienen otra alícuota |
| 24/12/2026 | El proveedor es un dato del producto; lo completa la compra | Arma la lista de faltantes por proveedor y el cambio de precios sin otra hoja |
| 24/12/2026 | Presupuestos y faltantes salen por un enlace `wa.me`, con la persona eligiendo el contacto | Gratis y sin conectar cuentas (decisión de Facundo) |
| 24/12/2026 | La compra guarda cómo estaba la ficha (`compras.antes`) | Anularla devuelve costo, precio y «Ya lo pedí», salvo lo que haya cambiado después |
| 24/12/2026 | Tres tipos de factura en la compra: sin IVA, con IVA y sin factura | Sin factura A el IVA no se recupera y es parte del costo |
| 24/12/2026 | Proveedores y gastos habituales salen de lo ya cargado, sin hoja propia | Nada que mantener; solo los gastos de todos los meses se anotan en `gastos_fijos` |
| 24/12/2026 | El cierre de caja es contar el efectivo; la diferencia queda como movimiento `caja` | No cuenta como entrada, salida ni ganancia. El primer conteo es la plata inicial |
| 24/12/2026 | El aumento de precios redondea a $10 hasta $1.000, a $100 hasta $10.000 y a $500 desde ahí; una rebaja, para abajo | Con $500 fijo una rebaja chica podía subir un precio bajo |
| 24/12/2026 | Al corregir una compra se conserva el precio de venta vigente salvo que se marque otro | Corregir el medio de pago no tiene que cambiar precios |
| 24/12/2026 | Último costo, proveedor y «Ya lo pedí» los define la compra más nueva: por fecha y, a igual fecha, por orden de carga | Cargar o corregir una vieja no baja el precio sugerido |
| 28/12/2026 | La planilla se lee entera de una vez, se reutiliza hasta escribir, y ante la cuota de Google se reintenta | Con una lectura por hoja, unas pocas cargas seguidas superaban las 60 por minuto |
| 28/12/2026 | El movimiento de caja muestra lo contado, no la diferencia | La persona veía un número que no había escrito |
| 28/12/2026 | El retiro no ofrece tarjeta; «¿Cuándo fue?» va antes de los botones que guardan | Salió de la prueba en el celular |
| 28/12/2026 | El nombre del local va en la propiedad `NOMBRE_LOCAL`, no en el código | El repo es público |
| 28/12/2026 | La lista de faltantes pide lo necesario para volver a superar el mínimo | Se puede editar en WhatsApp antes de mandar |

## Supuestos sin confirmar

Repuestos solo de auto · unas 15 ventas por día · el recargo va sobre el costo sin IVA · compras pagadas en el
momento. Las preguntas completas están en `PLAN.md`.
