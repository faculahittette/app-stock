# Pendientes

## Etapa 0: diseño
- [x] Facundo aprobó la maqueta de Inicio, Vender y Stock (24/12)
- [ ] OK a Comprar y Plata, antes de la etapa 4

## Etapa 1: base
- [x] Permisos, guardado sin duplicados, tests y CI
- [x] Las dos apps desplegadas y `USUARIOS` cargado
- [ ] Facundo: compartir las planillas como editor con quienes las van a usar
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
- [ ] La autoprueba pasa en Google (5 comprobaciones) y aparece el respaldo en Drive
- [ ] El dueño carga una venta en menos de 15 segundos
- [ ] Facundo da el OK: pasar de `prueba` a `main`
- [ ] Probar cómo se restaura un respaldo

## Etapa 4: compras, gastos y caja
- [ ] Una compra borra `pedido` del producto, igual que un conteo que sube el stock

## Etapa 5: resultado
- [ ] Avisar cuántas ventas quedaron sin costo conocido (`items.costo` vacío)

## Cada tanto
- [ ] Versiones guardadas de Apps Script: el máximo es 200 por proyecto (el deploy avisa desde la 150)
