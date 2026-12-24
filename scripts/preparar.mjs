/**
 * Crea en Google la planilla y la app de un destino, una sola vez:
 *   npx clasp login
 *   npm run preparar -- prueba
 *   npm run preparar -- main
 * Deja los ids en deploy.json (no son secretos: se commitean).
 */
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { clasp as claspReal, leerConfig, guardarConfig } from './clasp.mjs';
import { DESTINOS, estaConfigurado, urlDeApp } from './destino.mjs';
import { subir as subirReal } from './subir.mjs';

const TITULOS = { main: 'App Stock', prueba: 'App Stock PRUEBA' };

export function preparar(destino, { clasp = claspReal, subir = subirReal, leer = leerConfig, guardar = guardarConfig } = {}) {
  if (!DESTINOS.includes(destino)) throw new Error('Usá: npm run preparar -- prueba   (o main)');
  const config = leer();
  if (estaConfigurado(config[destino])) throw new Error('"' + destino + '" ya está preparado. No hace falta repetirlo.');

  // Si la vez anterior se corto despues de crear la planilla, se sigue con esa.
  let { scriptId } = config[destino];
  if (scriptId.startsWith('REEMPLAZAR')) {
    // En una carpeta temporal: create-script baja un manifest que pisaria el nuestro.
    const tmp = mkdtempSync(path.join(os.tmpdir(), 'app-stock-'));
    try {
      scriptId = clasp(['create-script', '--type', 'sheets', '--title', TITULOS[destino]], tmp).scriptId;
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
    if (!scriptId) throw new Error('Google no devolvió el id del proyecto.');
    config[destino] = { ...config[destino], scriptId };
    guardar(config);
  }
  const { deploymentId } = subir({ destino, scriptId, descripcion: 'Primera versión' });
  config[destino] = { scriptId, deploymentId };
  guardar(config);
  return config[destino];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const destino = process.argv[2];
    const ids = preparar(destino);
    console.log('\n✓ Listo "' + destino + '".\n\n1. Autorizá a los usuarios en:\n   https://script.google.com/d/' + ids.scriptId +
      '/edit\n   Configuración del proyecto > Propiedades de la secuencia de comandos > agregar USUARIOS' +
      '\n2. Abrí la app:\n   ' + urlDeApp(ids.deploymentId) + '\n');
  } catch (e) {
    console.error('\n✗ ' + e.message + '\n');
    process.exit(1);
  }
}
