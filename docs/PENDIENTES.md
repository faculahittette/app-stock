# Pendientes

## Etapa 0: diseño
- [ ] Facundo aprueba la maqueta (idealmente después de mostrársela al dueño)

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
- [ ] Al sumar costos: sacarlos de toda respuesta al empleado, con un test que recorra todas las `api_*`
- [ ] Sacar la pantalla y la hoja `notas`
- [ ] Respaldo semanal con `Spreadsheet.copy`, y probar cómo se restaura

## Etapa 3: ventas
- [ ] Venta igual a otra de hace menos de un minuto: preguntar "¿Es otra venta igual?". El `op_id` no lo cubre,
  porque es una carga nueva (propuesto a Facundo el 24/12)

## Cada tanto
- [ ] Versiones guardadas de Apps Script: el máximo es 200 por proyecto (el deploy avisa desde la 150)
