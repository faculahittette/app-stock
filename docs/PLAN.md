# Plan de la app de stock y ventas

24 dic 2026 · @Facundo

La app se arma con Google Sheets y Apps Script, en siete etapas, y cada etapa queda usable. Se va a juzgar por una sola cosa: que el dueño cargue todos los días sin que le pese.

## Qué sabemos del negocio

| Tema | Respuesta | Qué implica en la app |
| --- | --- | --- |
| Usuarios | Dueño, hijo y Facundo como administrador | Tres cuentas autorizadas. Los tres ven todo; se le puede ocultar los costos al hijo si el dueño lo pide |
| Dispositivos | Compu y celular | Las mismas pantallas en los dos; en la compu, teclado y Enter |
| Volumen | Unas 1.000 unidades en total, o menos | El catálogo entra completo en el teléfono y la búsqueda es instantánea |
| Internet | Estable | No hace falta modo sin conexión |
| Compras y precios | En pesos; costo más un % según el producto, hasta cerca de 40% | Recargo por rubro, ajustable en cada producto; sin dólar en la primera versión |
| Fiado y señas | No | Toda venta se cobra en el momento; se eliminan las cuentas corrientes del brief |
| Impuestos | Responsable inscripto | La ganancia se calcula sin IVA; la caja, con IVA |
| Devoluciones | Solo cambia un producto fallado por uno nuevo | Operación propia: «Cambio por falla» |
| Servicios | Solo repara mangueras | Venta de servicio, sin stock |
| Depósito | Uno, en el local | Sin transferencias entre depósitos |
| Registro actual | Lleva todo en la cabeza | Se arranca de cero, con un conteo; no hay de dónde importar |
| Reposición | Lo que rota mucho lo controla; se olvida de pedir lo que se vende poco | La lista «Para pedir» pasa a la etapa 3 y aparece en la pantalla de entrada |

**Supuestos, porque todavía no hay respuesta:** los repuestos son de auto y hay unas 15 ventas por día. Se confirman antes de la etapa 2.

## Arquitectura

La recomendación es **Google Sheets + Apps Script, con cada persona entrando con su cuenta de Google**. Es la única opción que muestra «No tenés permisos» sin construir un login y sin sumar un servidor que mantener.

| Opción | Quién entra | Costos ocultos para el hijo | Costo y trabajo |
| --- | --- | --- | --- |
| **A. Sheets, cada uno con su cuenta (recomendada)** | Lista de mails autorizados | En la app sí; podría verlos si abre la planilla | $0; reutiliza lo ya probado |
| B. Sheets, todo corre con la cuenta dueña | PIN por persona, porque Google no garantiza el mail del visitante | Ocultos del todo | $0; hay que construir login y sesiones |
| C. Postgres + app web propia | Login de Google propio | Ocultos del todo | Plan gratis o pago; hosting, respaldos y login a cargo nuestro |

El ADR de `gastos_mensuales` pide reevaluar el Sheet cuando hay más de dos personas o permisos distintos, y acá pasan las dos cosas. Se mantiene igual porque son tres usuarios, el volumen es chico y ocultarle los costos al hijo es deseable, no crítico. Si eso cambia, la opción es C.

**Cuándo volver a discutirlo:** si hay empleados que no son de la familia, si hace falta vender sin internet o si una pantalla tarda más de 4 segundos.

### Cómo funcionan los permisos

- El servidor compara el mail con la lista autorizada **antes de tocar la planilla**. Quien no está ve «No tenés permisos» y nada más.
- Google pide aceptar permisos la primera vez, antes de mostrar cualquier pantalla de la app. Eso también le pasa a alguien sin acceso.
- La lista vive en la configuración del script, no en la planilla, porque un desconocido no puede leer la planilla.
- Cada función del servidor controla el rol y puede **quitar los costos de la respuesta** según el rol. Hoy los tres los ven. Si se le ocultan al hijo, no alcanza con ocultarlos en la pantalla.
- **Ojo con la compu del mostrador:** si padre e hijo comparten la sesión de Google, la app no los distingue. Para separar roles, cada uno necesita su perfil de Chrome.

### Tres cambios respecto del brief

1. **Guardar todo o nada.** El brief escribe hoja por hoja y limpia si algo queda a medias. La API de Sheets aplica un lote de cambios [de forma atómica](https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets/batchUpdate): o entra todo o no entra nada. Es más simple y más seguro. Se prueba en la etapa 1; si no funciona bien, queda el método del brief.
2. **Prueba separada de verdad.** La versión de prueba va en otro proyecto de Apps Script con su propia planilla. Compartir el proyecto mezclaría configuración, caché y bloqueos con las ventas reales.
3. **Deploy solo si cambió la app.** Google permite [200 versiones por script](https://developers.google.com/apps-script/guides/services/quotas) y hoy el flujo de finanzas gasta una en cada push, aunque solo cambie un documento.

### Qué se reutiliza de gastos\_mensuales

Revisado en el commit `eab2146`, el de referencia. Sus 395 tests pasan.

| Pieza | Estado | Qué falta |
| --- | --- | --- |
| CI y deploy | Sirve | Filtrar por cambios en la app; un proyecto por destino |
| Google y navegador simulados para tests | Sirve | Simular el guardado atómico y el servidor que no responde |
| Fechas y meses | Sirve | Abrir en el mes actual, no en el anterior |
| Bloqueo único, contrato de errores, caché, respaldo | Sirve | Solo renombrar |
| Navegación y sistema de diseño | Sirve | Textos y botones más grandes |
| `guardar` | Incompleto | Límite de tiempo y número de operación, para reintentar sin duplicar |
| Identificación por mail | Incompleto | Hoy deduce quién es, pero no bloquea a nadie |
| `mostrarUrlApp` | No copiar | Lee un campo `titulo` que ya no existe y falla |

## Carga fácil

La pantalla de entrada tiene tres botones grandes: **Vendí**, **Gasté** y **Compré**. Abajo hay cinco pestañas: Inicio, Vender, Comprar, Stock y Plata, que muestra lo que entró y salió por mes.

| Operación | Pasos | Lo que ya viene completo |
| --- | --- | --- |
| Venta | Buscar, tocar el producto, tocar el medio de pago | Fecha de hoy, cantidad 1, precio |
| Gasto frecuente | Tocar «Luz», confirmar el monto | Categoría, fecha, último monto |
| Gasto fijo | Responder «¿Pagaste el alquiler?» | Monto del mes anterior |
| Compra | Tocar todos los productos de la compra, escribir la cantidad y el costo de cada uno, tocar el medio de pago | Último costo; propone el precio nuevo |

Reglas que hacen que no abandone:

- **Una venta nunca se traba.** Si el producto no está cargado, se vende igual con una descripción y un precio, y queda en una lista «A completar».
- **Si no alcanza el stock, avisa pero deja vender.** Casi siempre significa que faltó cargar una compra.
- **Equivocarse no cuesta nada.** Después de guardar aparece «Deshacer», y cualquier operación se puede anular más tarde.
- **Cargar lo de ayer es un toque:** Hoy, Ayer u Otra fecha.
- **Texto grande y palabras de todos los días.** Nada de «egreso», «asiento» ni «movimiento».

**Meta:** una venta de un producto en menos de 15 segundos. Se mide con el dueño, no con nosotros, al cerrar la etapa 3.

## Para pedir

La app avisa siempre que haya que reponer algo. Es de lo que más le sirve al dueño, que hoy lo lleva de memoria.

- **El stock se mueve solo.** Cada venta descuenta y cada compra suma.
- **Avisa para todos los productos**, roten mucho o poco.
- **Cada producto tiene su mínimo.** Cuando el stock llega a ese número, entra en la lista. Todos arrancan en 1 y el dueño cambia solo los que necesite: 5 para uno que sale mucho, 1 para uno que sale poco.
- **Orden de la lista:** primero lo que no queda, después lo que está por terminarse.
- **«Ya lo pedí»** deja de avisar por ese producto. Si en 30 días no se cargó la compra, vuelve a avisar.
- **Sale de la lista** cuando el stock supera el mínimo, por una compra, una anulación o un ajuste.

## Funciones del día a día

| Función | Para qué sirve | Etapa |
| --- | --- | --- |
| Buscar producto | Contestar en segundos si hay y cuánto sale, por código, marca o auto | 2 |
| Conteo inicial por rubro | Cargar el stock caminando el local con el celular, de a partes | 2 |
| Ajuste de stock | Corregir una diferencia o anotar una rotura, con motivo | 2 |
| Venta y anulación | El corazón de la app | 3 |
| Reparación de mangueras | Venta de servicio, sin descontar stock | 3 |
| Cambio por falla | Entrega uno nuevo y deja el fallado pendiente de reclamo al proveedor | 3 |
| Gastos fijos y sueltos | Alquiler, luz, flete, insumos | 4 |
| Compras | Sube el stock, actualiza el costo y sugiere el precio | 4 |
| Retiros del dueño | Sacar plata de la caja sin que parezca un gasto | 4 |
| Cierre de caja diario | Compara el efectivo esperado con el contado | 4 |
| Inicio con resultado, caja y stock | Saber si se ganó plata y dónde está | 5 |
| Lista de faltantes para WhatsApp | Mandar «Para pedir» agrupada por proveedor | 6 |
| «Me pidieron y no había» | Un toque que muestra qué ventas se pierden | 6 |
| Presupuesto por WhatsApp | Se manda en texto y se convierte en venta con un toque | 6 |
| Actualización masiva de precios | Subir un % por proveedor, marca o rubro, con vista previa | 6 |

**Fuera de la primera versión:** factura electrónica, Mercado Libre, lector de código de barras, fotos de productos, cuentas corrientes y dólar.

## Reglas del negocio

Cada operación mueve tres números distintos, que nunca se mezclan. Ejemplo con un radiador comprado a $121.000 con IVA y vendido con 40% de recargo:

| Operación | Resultado (¿gané?) | Caja (¿entró plata?) | Stock (¿cuánto hay?) |
| --- | --- | --- | --- |
| Compra a $121.000 | 0 | −121.000 | +100.000 |
| Venta a $169.400 | +40.000 | +169.400 | −100.000 |
| Anulación de esa venta | −40.000 | −169.400 | +100.000 |
| Reparación de manguera a $24.200 | +20.000 | +24.200 | 0 |
| Rotura en el local | −100.000 | 0 | −100.000 |
| Cambio por falla, al entregarlo | 0 | 0 | −100.000, pasa a «fallados» |
| El proveedor repone el fallado | 0 | 0 | +100.000 |
| El proveedor no lo reconoce | −100.000 | 0 | 0 |
| Retiro del dueño de $50.000 | 0 | −50.000 | 0 |
| Pago del IVA a ARCA de $30.000 | 0 | −30.000 | 0 |

### IVA

El IVA que cobra no es ganancia: se paga a ARCA, descontando el de las compras. En el ejemplo la ganancia es $40.000. Restar $169.400 menos $121.000 daría $48.400, un 21% de más.

- Los precios se cargan y se muestran **con IVA**, que es lo que paga el cliente. El costo se carga como figura en la factura, con un selector «con IVA / sin IVA» que recuerda lo último de cada proveedor.
- La app guarda el importe sin IVA, la alícuota y el total. La alícuota arranca en el [21% general](https://yo-facturo.com/blog/iva-argentina-guia-completa-2026/) y se puede cambiar por producto.
- Si la compra vino sin factura A, el costo es el total pagado, porque ese IVA no se recupera.
- Los gastos restan por el total, salvo las categorías marcadas «con factura A».
- La app no reemplaza al contador ni calcula la declaración. Estas reglas conviene que las valide él.

### Costos y precios

- **Costo congelado:** cada venta guarda el costo de ese momento. Cambiarlo después no altera meses anteriores.
- **Costo promedio ponderado** para la ganancia; **última compra** para sugerir el precio.
- Si el stock estaba en cero o negativo, el promedio arranca de nuevo con la compra que entra.
- **Recargo, siempre sobre el costo.** 40% de recargo equivale a 28,6% de margen; la app usa solo la palabra «recargo».
- El precio sugerido se redondea y el dueño siempre puede cambiarlo.
- Una venta sin costo conocido no cuenta como ganancia pura: el Inicio avisa cuántas hay por completar.

### Datos

| Hoja | Contenido |
| --- | --- |
| `productos` | Datos, autos compatibles, códigos, costo, precio y stock mínimo |
| `operaciones`, `operacion_items` | Ventas, compras, cambios, gastos y retiros, con sus renglones |
| `stock_mov`, `caja_mov` | Libros donde solo se agregan filas. El stock es la suma de `stock_mov` |
| `gastos_fijos`, `proveedores`, `config` | Gastos recurrentes, proveedores, rubros y recargos |
| `pedidos`, `presupuestos` | Se crean en la etapa 6 |

Nada se borra: se anula con un movimiento inverso, y queda quién y cuándo.

## Pruebas

Cada regla lleva primero el test que falla y después el código. Nada se despliega con un test en rojo.

| Capa | Qué prueba | Cuándo corre |
| --- | --- | --- |
| Reglas puras | IVA, recargo, costo promedio, redondeo, meses | En cada push |
| Servidor con Google simulado | Cada operación completa, permisos, errores | En cada push |
| Pantallas en navegador simulado | Cada vista abre sin errores; venta, gasto y compra de punta a punta | En cada push |
| Secuencias al azar | Cientos de operaciones mezcladas; el stock y la caja siempre cierran | En cada push |
| Autoprueba en el Google real | Vende, anula y compara, en la planilla de prueba | Al cerrar cada etapa |
| Lista para el celular | Lo que solo se ve con la mano: tamaño, teclado, velocidad | Al cerrar cada etapa |

### Casos que no pueden faltar

**Permisos**

- Un mail no autorizado ve «No tenés permisos» y no se lee ni una celda.
- Un mail no autorizado que llama directo a una función del servidor también es rechazado.
- Si se le ocultan los costos al empleado, ninguna respuesta los contiene. El test recorre **todas** las funciones, así una nueva no se escapa.

**Guardar**

- Doble toque en Guardar: una sola venta.
- El servidor guardó pero la respuesta se perdió: al reintentar no se duplica.
- El servidor no responde: el botón se libera y no se pierde lo cargado.
- Falla a mitad de camino: no queda nada escrito.
- Dos ventas a la vez de la última unidad: la segunda avisa.

**Plata y stock**

- Cada fila de la tabla de reglas de arriba es un test, con esos mismos números.
- Cambiar un costo no altera la ganancia de una venta anterior.
- Anular deja todo como estaba. Anular dos veces no devuelve el stock dos veces.
- Venta con stock en cero y compra posterior: el promedio queda bien.
- Compra con IVA, sin IVA y sin factura A: tres costos distintos y correctos.

**Fechas**

- Venta el 31/12 a las 22 h: queda en diciembre.
- Venta con fecha 01/12: no cae en noviembre.
- Mes actual vacío: aparece igual y está elegido.
- Dos cambios de mes rápidos: se ve el último elegido.

**Búsqueda, conteo y reposición**

- «gol 2012 radiador» y «RADIADOR Gol 2012» dan lo mismo, con y sin acentos.
- Contar dos veces el mismo producto corrige el stock, no lo suma.
- Con mínimo 5, al bajar de 6 a 5 entra en «Para pedir»; con una compra que lo sube a 6, sale. Anular la venta también lo saca.

## Etapas

Cada etapa termina desplegada y con una pausa para que Facundo la pruebe. No se arranca la siguiente sin su visto bueno.

| Etapa | Qué queda andando | Se cierra cuando |
| --- | --- | --- |
| 0. Diseño | Propuesta visual de Entrada, Vender y Stock | Facundo la aprueba, idealmente después de mostrársela al dueño |
| 1. Base | Repo, tests, deploy, permisos y una pantalla que guarda una fila | Un push llega solo al celular, y una cuenta ajena ve «No tenés permisos» |
| 2. Productos y stock | Catálogo, búsqueda, conteo y ajustes | El dueño encuentra 5 productos reales sin ayuda |
| 3. Ventas | Venta, manguera, cambio por falla, anulación y «Para pedir» | El dueño carga una venta en menos de 15 segundos |
| 4. Plata | Gastos, compras, retiros y cierre de caja | Un día completo de prueba cierra sin diferencias |
| 5. Inicio | Resultado, caja y stock por mes | Los números coinciden con una cuenta hecha a mano |
| 6. Ayudas | Faltantes, presupuestos, «no había» y precios masivos | Un presupuesto llega por WhatsApp y se convierte en venta |
| 7. Uso real | Dos semanas de uso diario en el local | Se cargó todos los días que abrió, y 20 productos contados al azar coinciden |

### Lo que tiene que hacer Facundo para la etapa 1

1. Crear en GitHub un repo privado y vacío, por ejemplo `app-stock`, y darle acceso a Claude.
2. Activar la API de Apps Script en `script.google.com/home/usersettings`.
3. Correr en la compu los comandos del README del repo: crean la app de prueba y la real, cada una con su planilla.
4. Cargar el secreto de clasp en GitHub. **Nunca pegarlo en el chat.**
5. Pasar los mails de Google del dueño y del hijo.

## Con qué modelo implementarlo

**Opus 5.6 en las etapas 0 a 3; Sonnet 5.6 en las etapas 4 a 6, con revisión de Opus al cerrar cada una.**

- **Al principio conviene Opus.** Ahí se definen permisos, guardado atómico, costos y stock. Un error en esa base no se ve en pantalla: aparece meses después como un número mal.
- **Después alcanza Sonnet.** Las pantallas que siguen repiten patrones ya hechos, con las reglas y los tests escritos.
- **La revisión de Opus se concentra** en plata, stock y permisos, y corre antes de desplegar a la app real.

Según [Anthropic](https://www.anthropic.com/claude-opus-5-6-and-sonnet-5-6), Sonnet cuesta la mitad por token: US$ 2 y 10 por millón, contra US$ 4 y 20. En su prueba de programación FrontierCode 2.0, Opus saca 57,6% y Sonnet 52,1% a esfuerzo muy alto; a esfuerzo medio, 56% y 47%. Son pruebas generales y no miden este proyecto.

Si se prefiere no cambiar de modelo, la opción simple es Opus en todo. Sonnet en todo con una revisión al final no conviene: corregir la base tarde obliga a rehacer lo construido encima.

## Preguntas para el dueño

Ninguna frena las etapas 0 y 1. Las primeras cuatro cambian lo que se construye.

| # | Pregunta | Si no hay respuesta | Hace falta en |
| --- | --- | --- | --- |
| 1 | ¿Cómo factura hoy: página de ARCA, otro sistema, talonario? | La app guarda solo el número de factura | Etapa 3 |
| 2 | ¿El % lo aplica sobre el costo con IVA o sin IVA? ¿El precio que dice en el mostrador ya incluye IVA? | Sobre el costo sin IVA; el precio final lo incluye | Etapa 2 |
| 3 | ¿Son repuestos de auto? ¿La calefacción es de auto o también de casa? | Todo de auto | Etapa 2 |
| 4 | ¿Los proveedores le dan plazo para pagar? | Compra pagada en el momento | Etapa 4 |
| 5 | ¿Con qué cobra: efectivo, transferencia, Mercado Pago, tarjeta? ¿Cobra distinto con tarjeta? | Los cuatro, mismo precio | Etapa 3 |
| 6 | ¿Cuántas ventas hace en un día normal? | 15 | Etapa 3 |
| 7 | ¿Cuando cambia un fallado, el proveedor se lo reconoce? | A veces; queda pendiente de reclamo | Etapa 3 |
| 8 | ¿Lleva registro de la manguera y los acoples que usa al reparar? | No; se cargan como gasto de insumos | Etapa 3 |

La 1 es la más delicada: como inscripto tiene que facturar. Si ya carga cada venta en otro sistema, la app sería cargarla dos veces, y conviene buscar cómo evitarlo.

## Riesgos

| Riesgo | Qué hacemos |
| --- | --- |
| No la usa porque cargar cansa | Probar con él desde la etapa 0 y medir el tiempo de cada venta |
| El conteo inicial nunca se termina | Contar por rubro y empezar a vender sin tener todo cargado |
| Alguien edita la planilla a mano y rompe algo | No compartir el link y respaldar cada semana |
| La app queda en la cuenta personal de Facundo | Decidir la cuenta definitiva antes de la etapa 7; pasarla después probablemente cambie el link |
| No hay ningún registro previo para comparar | El conteo inicial es la base; en la etapa 7 se recuentan 20 productos al azar |
