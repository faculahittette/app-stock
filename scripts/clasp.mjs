/** Unica puerta a clasp y a deploy.json. */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const CLASP = fileURLToPath(new URL('../node_modules/@google/clasp/build/src/index.js', import.meta.url));

/**
 * Corre clasp y devuelve su respuesta JSON. No se confia en el codigo de salida:
 * clasp 3.4.1 termina en 0 ante algunos errores, y el deploy quedaria en verde
 * sin haber desplegado. Si no hay JSON, fallo.
 */
export function clasp(args, cwd = RAIZ) {
  const salida = execFileSync(process.execPath, [CLASP, '--json', ...args],
    { cwd, encoding: 'utf8', stdio: ['inherit', 'pipe', 'inherit'] });
  return leerJson(salida, args[0]);
}

export function leerJson(salida, comando) {
  const desde = salida.search(/^[[{]/m);
  try {
    return JSON.parse(salida.slice(desde < 0 ? salida.length : desde));
  } catch {
    throw new Error('clasp ' + comando + ' no terminó bien. Respondió: ' + (salida.trim() || '(nada)'));
  }
}

const DEPLOY = new URL('../deploy.json', import.meta.url);
export const leerConfig = () => JSON.parse(readFileSync(DEPLOY, 'utf8'));
export const guardarConfig = (c) => writeFileSync(DEPLOY, JSON.stringify(c, null, 2) + '\n');
