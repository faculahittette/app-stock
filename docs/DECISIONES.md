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

## Supuestos sin confirmar

Repuestos solo de auto · unas 15 ventas por día · el recargo va sobre el costo sin IVA · compras pagadas en el
momento. Las preguntas completas están en `PLAN.md`.
