/**
 * Dos apps separadas, cada una con su proyecto de Apps Script y su planilla:
 *   main   -> la real, la que usa el local (rama main)
 *   prueba -> para probar cambios sin tocar datos reales (rama prueba)
 */
export const DESTINOS = ['main', 'prueba'];

export const urlDeApp = (deploymentId) => 'https://script.google.com/macros/s/' + deploymentId + '/exec';

export const estaConfigurado = (ids) =>
  !!ids && [ids.scriptId, ids.deploymentId].every((v) => !!v && !v.startsWith('REEMPLAZAR'));

export function idsDe(config, destino) {
  if (!DESTINOS.includes(destino)) throw new Error('Destino desconocido: "' + destino + '". Tiene que ser main o prueba.');
  if (!estaConfigurado(config[destino])) {
    throw new Error('Faltan los ids de "' + destino + '" en deploy.json. Se crean con: npm run preparar -- ' + destino);
  }
  if (DESTINOS.some((d) => d !== destino && config[d].scriptId === config[destino].scriptId)) {
    throw new Error('main y prueba apuntan al mismo proyecto en deploy.json: la prueba escribiría en los datos reales.');
  }
  return config[destino];
}

export const archivoClasp = (scriptId) => JSON.stringify({ scriptId, rootDir: 'src' }, null, 2) + '\n';

/** src/Despliegue.js: le dice al codigo en que app esta corriendo. */
export const archivoDespliegue = (destino) =>
  '// Generado por scripts/deploy.mjs. No editar ni commitear.\nvar DESPLIEGUE = ' + JSON.stringify({ destino }) + ';\n';
