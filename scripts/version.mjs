/**
 * Que commit esta desplegado. Se anota en la descripcion de la implementacion y
 * se le pregunta a Google, en vez de comparar con el push anterior: si un deploy
 * fallo o GitHub lo salteo por llegar varios juntos, el siguiente lo recupera.
 */
import { execFileSync } from 'node:child_process';
import { clasp as claspReal, RAIZ } from './clasp.mjs';

/** Lo que cambia la app desplegada. Un cambio en docs/ o tests/ no despliega. */
const RUTAS_APP = ['src', 'scripts', 'deploy.json', 'package-lock.json'];

const git = (args, cwd) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

export function commitActual(cwd = RAIZ) {
  const [sha, asunto] = git(['log', '-1', '--format=%H%n%s'], cwd).split('\n');
  return { sha, asunto };
}

export const descripcionDe = ({ sha, asunto }) => ('[' + sha + '] ' + asunto).slice(0, 100);

/** Commit desplegado, o '' si no se sabe (la primera version, que sube `preparar`). */
export function desplegado({ scriptId, deploymentId }, clasp = claspReal) {
  const actual = clasp(['list-deployments', scriptId]).find((d) => d.deploymentId === deploymentId);
  if (!actual) throw new Error('No existe la implementación de deploy.json. El link de la app dejaría de funcionar: revisá deploymentId.');
  return (/^\[([0-9a-f]{40})\]/.exec(actual.description || '') || [])[1] || '';
}

/** true si la app cambio desde el commit `desde`, o si no se puede saber. */
export function appCambio(desde, cwd = RAIZ) {
  if (!desde) return true;
  try {
    git(['cat-file', '-e', desde + '^{commit}'], cwd);
  } catch {
    return true;
  }
  return git(['diff', '--name-only', desde, 'HEAD', '--', ...RUTAS_APP], cwd) !== '';
}
