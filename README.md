# App Stock

App de stock, ventas y caja para un local de radiadores, electroventiladores y calefacción.
Google Sheets guarda los datos, Apps Script es el servidor y GitHub Actions despliega.

- Qué se construye y en qué orden: [`docs/PLAN.md`](docs/PLAN.md)
- Qué falta: [`docs/PENDIENTES.md`](docs/PENDIENTES.md)
- Por qué se decidió cada cosa: [`docs/DECISIONES.md`](docs/DECISIONES.md)

## Puesta en marcha (una sola vez)

Hace falta Node 22 o más. Se crean dos apps separadas, cada una con su planilla: **prueba** y **main** (la real).

1. Activar la **Google Apps Script API** en <https://script.google.com/home/usersettings>, con la cuenta dueña.
2. En la terminal:

   ```
   git clone https://github.com/faculahittette/app-stock
   cd app-stock
   npm install
   npx clasp login
   npm run preparar -- prueba
   npm run preparar -- main
   git add deploy.json
   git commit -m "Ids de las apps"
   git push
   ```

   Si ya se entró a clasp con esta cuenta, `npx clasp login` se saltea. `preparar` crea la planilla, sube el código y anota los ids en `deploy.json`. Los ids no son secretos.
   Si se corta, se puede volver a correr: sigue con la misma planilla.
3. En GitHub, *Settings → Secrets and variables → Actions → New repository secret*: nombre `CLASPRC_JSON`,
   valor el contenido de `~/.clasprc.json` (Mac: `pbcopy < ~/.clasprc.json` lo copia; Windows: `%USERPROFILE%\.clasprc.json`). **No pegarlo en ningún otro lado:** da acceso a los
   proyectos de Apps Script de la cuenta.
4. En cada proyecto (el link lo muestra `preparar`): *Configuración del proyecto → Propiedades de la secuencia
   de comandos → Agregar*. Propiedad `USUARIOS`, valor con este formato:

   ```
   ana@gmail.com:admin, beto@gmail.com:dueno, caro@gmail.com:empleado
   ```
   Opcional: propiedad `NOMBRE_LOCAL`, el nombre que aparece en los mensajes de WhatsApp. No va en el código
   porque este repo es público.
5. Compartir cada planilla, como **editor**, con esas mismas personas.

La primera vez, Google le pide a cada uno aceptar los permisos y puede avisar que la app no está verificada
(*Configuración avanzada → Ir a App Stock*).

## Roles

| Rol | Ve costos y ganancias | Mantenimiento |
| --- | --- | --- |
| `admin` | Sí | Sí |
| `dueno` | Sí | No |
| `empleado` | Sí | No |

Quien no está en `USUARIOS` ve "No tenés permisos". Para que el empleado no vea costos en la app alcanza
con sacarlo de `PERMISOS.VEN_COSTOS`; igual podría verlos si abre la planilla.

## Comandos

```bash
npm test                    # todos los tests, incluido el linter
npm run preparar -- prueba  # crea una app en Google (una sola vez por destino)
npm run deploy              # lo corre GitHub Actions; necesita DEPLOY_TARGET
```

Todo lo que llega a `main`, por push o por merge, despliega la app real si pasan los tests; lo que llega a
`prueba`, la de prueba. El link no cambia nunca. Si solo cambió documentación, no despliega. Para forzarlo:
*Actions → CI → Run workflow*.
Para volver atrás: `git revert` y push.
