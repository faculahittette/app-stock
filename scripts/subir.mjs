/** Sube src/ al proyecto de un destino y crea o actualiza su implementacion. */
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { clasp as claspReal, RAIZ } from './clasp.mjs';
import { archivoClasp, archivoDespliegue } from './destino.mjs';

/** Sin deploymentId crea una implementacion nueva. Devuelve { deploymentId, versionNumber }. */
export function subir({ destino, scriptId, deploymentId, descripcion }, { clasp = claspReal, raiz = RAIZ } = {}) {
  writeFileSync(path.join(raiz, '.clasp.json'), archivoClasp(scriptId));
  writeFileSync(path.join(raiz, 'src', 'Despliegue.js'), archivoDespliegue(destino));
  clasp(['push', '-f']);
  const r = clasp(['create-deployment', '-d', descripcion, ...(deploymentId ? ['-i', deploymentId] : [])]);
  if (!r.deploymentId || !r.versionNumber) throw new Error('Google no confirmó la implementación: ' + JSON.stringify(r));
  if (deploymentId && r.deploymentId !== deploymentId) throw new Error('Se actualizó otra implementación: ' + r.deploymentId);
  return r;
}
