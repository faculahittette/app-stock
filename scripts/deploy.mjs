/** npm run deploy  (lo corre GitHub Actions). DEPLOY_TARGET: main o prueba. DEPLOY_FORZAR=true despliega siempre. */
import { leerConfig } from './clasp.mjs';
import { idsDe, urlDeApp } from './destino.mjs';
import { subir } from './subir.mjs';
import { appCambio, commitActual, descripcionDe, desplegado } from './version.mjs';

/** Limite de Google: 200 versiones por script. Cada deploy crea una. */
const AVISO_VERSIONES = 150;

function desplegar() {
  const destino = process.env.DEPLOY_TARGET || '';
  const ids = idsDe(leerConfig(), destino);
  const antes = desplegado(ids);
  if (process.env.DEPLOY_FORZAR !== 'true' && !appCambio(antes)) {
    console.log('::notice title=Sin deploy::La app no cambió desde ' + antes + ', que es lo que está desplegado.');
    return;
  }
  const r = subir({ destino, ...ids, descripcion: descripcionDe(commitActual()) });
  console.log('::notice title=Desplegado::' + destino + ' en la versión ' + r.versionNumber + ': ' + urlDeApp(r.deploymentId));
  if (r.versionNumber >= AVISO_VERSIONES) {
    console.log('::warning title=Versiones de Apps Script::Vas por la ' + r.versionNumber +
      ' y Google admite 200 guardadas. Borrá las viejas en Historial del proyecto.');
  }
}

try {
  desplegar();
} catch (e) {
  console.error('\n✗ ' + e.message + '\n');
  process.exit(1);
}
