/** npm run deploy  (lo corre GitHub Actions). DEPLOY_TARGET: main o prueba. */
import { leerConfig } from './clasp.mjs';
import { idsDe, urlDeApp } from './destino.mjs';
import { subir } from './subir.mjs';

/** Limite de Google: 200 versiones por script. Cada deploy crea una. */
const AVISO_VERSIONES = 150;

try {
  const destino = process.env.DEPLOY_TARGET || '';
  const ids = idsDe(leerConfig(), destino);
  const r = subir({ destino, ...ids, descripcion: (process.env.DEPLOY_DESC || 'deploy').slice(0, 100) });
  console.log('✓ ' + destino + ' en la versión ' + r.versionNumber + ': ' + urlDeApp(r.deploymentId));
  if (r.versionNumber >= AVISO_VERSIONES) {
    console.log('::warning title=Versiones de Apps Script::Vas por la ' + r.versionNumber +
      ' y Google admite 200 guardadas. Borrá las viejas en Historial del proyecto.');
  }
} catch (e) {
  console.error('\n✗ ' + e.message + '\n');
  process.exit(1);
}
