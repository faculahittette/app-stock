'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const RAIZ = path.join(__dirname, '..');
const SIN = { scriptId: 'REEMPLAZAR', deploymentId: 'REEMPLAZAR' };
const CONFIG = { main: { scriptId: 's1', deploymentId: 'd1' }, prueba: { scriptId: 's2', deploymentId: 'd2' } };
const destino = () => import('../scripts/destino.mjs');

test('deploy: cada destino usa sus propios ids', async () => {
  const { idsDe } = await destino();
  assert.deepEqual(idsDe(CONFIG, 'main'), CONFIG.main);
  assert.deepEqual(idsDe(CONFIG, 'prueba'), CONFIG.prueba);
});

test('deploy: sin destino, desconocido o sin ids, falla en vez de adivinar', async () => {
  const { idsDe } = await destino();
  assert.throws(() => idsDe(CONFIG, ''), /desconocido/);
  assert.throws(() => idsDe(CONFIG, 'toString'), /desconocido/);
  assert.throws(() => idsDe({ ...CONFIG, main: SIN }, 'main'), /npm run preparar -- main/);
});

test('deploy: main y prueba nunca pueden compartir proyecto', async () => {
  const { idsDe } = await destino();
  assert.throws(() => idsDe({ main: CONFIG.main, prueba: { scriptId: 's1', deploymentId: 'd2' } }, 'prueba'), /mismo proyecto/);
});

test('deploy: el código sabe en qué app corre', async () => {
  const { archivoDespliegue } = await destino();
  assert.equal(vm.runInNewContext(archivoDespliegue('prueba') + 'DESPLIEGUE.destino'), 'prueba');
});

test('deploy: si clasp no responde JSON, es un error aunque termine en 0', async () => {
  const { leerJson } = await import('../scripts/clasp.mjs');
  assert.throws(() => leerJson('', 'push'), /clasp push no terminó bien/);
  assert.throws(() => leerJson('No credentials found.', 'push'), /No credentials/);
  assert.deepEqual(leerJson('aviso\n{\n "a": 1\n}\n', 'x'), { a: 1 });
  assert.deepEqual(leerJson('[]', 'push'), []);
});

test('version: el commit desplegado se lee de la implementación del link, no de otra', async () => {
  const { desplegado, descripcionDe } = await import('../scripts/version.mjs');
  const sha = 'a'.repeat(40), otro = 'b'.repeat(40);
  const lista = [{ deploymentId: 'head', description: '' }, { deploymentId: 'd2', description: descripcionDe({ sha: otro, asunto: 'x' }) },
    { deploymentId: 'd1', description: descripcionDe({ sha, asunto: 'ñ'.repeat(200) }) }];
  assert.equal(desplegado(CONFIG.main, () => lista), sha);
  assert.equal(desplegado(CONFIG.main, () => [{ deploymentId: 'd1', description: 'Primera versión' }]), '');
  assert.throws(() => desplegado(CONFIG.main, () => []), /No existe la implementación/);
});

test('version: despliega si cambió la app desde lo desplegado, con push o con merge, y no por documentación', async () => {
  const { appCambio, commitActual } = await import('../scripts/version.mjs');
  const { execFileSync } = require('node:child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'version-'));
  const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...a], { cwd: dir, stdio: 'pipe' });
  const commit = (archivo, texto) => {
    fs.mkdirSync(path.dirname(path.join(dir, archivo)), { recursive: true });
    fs.writeFileSync(path.join(dir, archivo), texto);
    git('add', '-A'); git('commit', '-qm', texto);
    return commitActual(dir).sha;
  };
  git('init', '-qb', 'main');
  const base = commit('src/A.js', 'uno');
  assert.equal(appCambio(base, dir), false);
  commit('docs/x.md', 'docs');
  assert.equal(appCambio(base, dir), false);
  git('checkout', '-qb', 'cambio');
  commit('src/A.js', 'dos');
  git('checkout', '-q', 'main');
  assert.equal(appCambio(base, dir), false);
  git('merge', '-q', '--no-ff', '-m', 'merge', 'cambio');
  assert.equal(appCambio(base, dir), true);
  commit('docs/x.md', 'más docs');          // el deploy del merge no llego a correr
  assert.equal(appCambio(base, dir), true);
  assert.equal(appCambio('', dir), true);
  assert.equal(appCambio('c'.repeat(40), dir), true);
});

function carpeta() {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'subir-'));
  fs.mkdirSync(path.join(raiz, 'src'));
  return raiz;
}

test('subir: primero sube el código y después actualiza la misma implementación', async () => {
  const { subir } = await import('../scripts/subir.mjs');
  const raiz = carpeta(), llamadas = [];
  subir({ destino: 'prueba', scriptId: 's2', deploymentId: 'd2', descripcion: 'x' }, { raiz, clasp: (a) => {
    llamadas.push(a.join(' '));
    return a[0] === 'push' ? [] : { deploymentId: 'd2', versionNumber: 3 };
  } });
  assert.deepEqual(llamadas, ['push -f', 'create-deployment -d x -i d2']);
  assert.equal(JSON.parse(fs.readFileSync(path.join(raiz, '.clasp.json'))).scriptId, 's2');
  assert.match(fs.readFileSync(path.join(raiz, 'src/Despliegue.js'), 'utf8'), /"prueba"/);
});

test('subir: si Google no confirma la versión, falla', async () => {
  const { subir } = await import('../scripts/subir.mjs');
  assert.throws(() => subir({ destino: 'main', scriptId: 's', deploymentId: 'd', descripcion: 'x' },
    { raiz: carpeta(), clasp: () => ({}) }), /no confirmó/);
});

test('preparar: crea la planilla fuera del repo y guarda los ids del destino pedido', async () => {
  const { preparar } = await import('../scripts/preparar.mjs');
  let config = { main: SIN, prueba: SIN }, donde;
  preparar('prueba', {
    leer: () => structuredClone(config), guardar: (c) => { config = structuredClone(c); },
    clasp: (_a, cwd) => { donde = cwd; return { scriptId: 's2' }; },
    subir: (o) => { assert.equal(o.scriptId, 's2'); return { deploymentId: 'd2', versionNumber: 1 }; }
  });
  assert.deepEqual(config, { main: SIN, prueba: CONFIG.prueba });
  assert.ok(donde && !donde.startsWith(RAIZ));
  assert.equal(fs.existsSync(donde), false);
});

test('preparar: si se corta a la mitad, al repetirlo sigue con la misma planilla', async () => {
  const { preparar } = await import('../scripts/preparar.mjs');
  let config = { main: SIN, prueba: SIN }, creadas = 0, anda = false;
  const deps = {
    leer: () => structuredClone(config), guardar: (c) => { config = structuredClone(c); },
    clasp: () => { creadas++; return { scriptId: 's1' }; },
    subir: () => { if (!anda) throw new Error('sin red'); return { deploymentId: 'd1', versionNumber: 1 }; }
  };
  assert.throws(() => preparar('main', deps), /sin red/);
  anda = true;
  assert.deepEqual(preparar('main', deps), CONFIG.main);
  assert.equal(creadas, 1);
  assert.throws(() => preparar('main', deps), /ya está preparado/);
});

test('repo: credenciales, datos reales y archivos generados no se commitean', () => {
  const ignorados = fs.readFileSync(path.join(RAIZ, '.gitignore'), 'utf8').split('\n');
  for (const x of ['.clasprc.json', '.clasp.json', 'src/Despliegue.js', '*.xlsx', '*.csv']) assert.ok(ignorados.includes(x), x);
});
