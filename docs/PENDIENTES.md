# Pendientes

## Etapa 0: diseño
- [x] Facundo aprobó la maqueta de Inicio, Vender y Stock (24/12)
- [x] OK a Comprar y Plata (24/12)

## Etapa 1: base
- [x] Permisos, guardado sin duplicados, tests y CI
- [x] Las dos apps desplegadas y `USUARIOS` cargado
- [x] El dueño es editor de las dos planillas (24/12)
- [x] Un push de Claude llega solo a la app real, con el mismo link (24/12, versión 3)
- [x] La autoprueba pasa en Google (24/12, 3 de 3 en la app de prueba)
- [x] Una cuenta que no está en `USUARIOS` ve "No tenés permisos" (24/12)
- [x] Doble toque: el botón se bloquea y se guarda una sola vez (Facundo, 24/12)
- [ ] Probar en el celular con modo avión

## Etapa 2: productos y stock
- [x] Catálogo, búsqueda, alta, conteo, roturas y baja
- [x] La autoprueba pasa en Google con los productos (24/12, 4 de 4)
- [ ] El dueño encuentra 5 productos reales sin ayuda
- [x] OK de Facundo y pasada a `main` (24/12)
- [ ] Borrar a mano la hoja `notas` de las dos planillas (ya no se usa)

## Etapa 3: ventas
- [x] Venta, manguera, algo sin cargar, anulación, cambio por falla, «Para pedir», aviso de venta repetida, respaldo
- [x] La autoprueba pasa en Google (24/12, 5 de 5) y el respaldo apareció en Drive
- [ ] El dueño carga una venta en menos de 15 segundos
- [x] OK de Facundo y pasada a `main` (24/12)
- [ ] Probar cómo se restaura un respaldo

## Etapa 4: compras, gastos y Plata (en `prueba`)
- [x] Compras, gastos, gastos de todos los meses, retiros, pago de IVA, caja y pestaña Plata
- [x] Anular y corregir desde la app, también cargas viejas (Plata las lista todas)
- [x] La autoprueba pasa en Google (7 comprobaciones, app de prueba, 28/12)
- [x] Revisión de Opus: plata, stock y permisos, y sus correcciones
- [ ] Facundo: un día completo de prueba cierra sin diferencias; después pasa a `main`
- [x] Gastos con factura A (restan sin IVA)

## Etapa 5: Inicio (en `prueba`)
- [x] Ganancia del mes, efectivo en la caja y mercadería al costo por rubro; avisa lo que no se pudo contar
- [ ] Facundo: los números coinciden con una cuenta hecha a mano

## Etapa 6: ayudas (en `prueba`)
- [x] Faltantes por WhatsApp por proveedor, «Me pidieron y no había», presupuestos y cambio de precios de a muchos
- [ ] Un presupuesto llega por WhatsApp desde el celular y se convierte en venta
- [x] Revisión de Opus de las etapas 5 y 6, y sus correcciones

## Prueba del 28/12
- [x] Caja, compra con IVA, precio propuesto, corregir y anular, factura A, presupuesto y suba de precios (Facundo)
- [x] Corregido lo que falló: cuota de Google, botones de confirmar, datos viejos tras guardar y detalles de pantalla
- [x] La autoprueba pasa en Google (7 de 7, dos corridas)
- [x] Segunda ronda: corregidos los detalles; los WhatsApp llevan cantidades y el nombre del local
- [x] Versión 10 de prueba pasada a la app real (28/12, deploy en verde)
- [ ] Cargar `NOMBRE_LOCAL` en las propiedades del script de cada app (ver README) para que salga el nombre
- [ ] Sin hacer: que el WhatsApp de faltantes abra el chat del proveedor (haría falta guardar su teléfono)

## Etapa 7: antes de cargar el stock real
- [ ] Pasar la propiedad de las planillas a la cuenta del dueño; Facundo queda como editor (pausado por Facundo hasta
  terminar la app). Compartir > Transferir propiedad, y él acepta por mail; el script sigue a la planilla. Primero la
  de prueba: después, abrir la app con el mismo link y hacer un deploy. Si anda, la real

## Cada tanto
- [ ] Versiones guardadas de Apps Script: el máximo es 200 por proyecto (el deploy avisa desde la 150)
