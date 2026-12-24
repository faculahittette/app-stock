'use strict';
/**
 * Navegador simulado: abre lo que sirve doGet con google.script.run conectado al
 * servidor del harness. red.modo cambia que pasa con las llamadas:
 *   'bien' | 'sinRespuesta' (llega y guarda, no contesta) | 'cortada' (no llega)
 */
const { JSDOM, VirtualConsole } = require('jsdom');

/** Como google.script.run: con un Date en cualquier lado, la respuesta llega null. */
function serializar(v) {
  const conFecha = (x) => Object.prototype.toString.call(x) === '[object Date]' ||
    (x && typeof x === 'object' && Object.values(x).some(conFecha));
  return v === undefined || conFecha(v) ? null : JSON.parse(JSON.stringify(v));
}

const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

async function abrir(app, { guardado = {}, limiteMs, red = { modo: 'bien' } } = {}) {
  const errores = [], llamadas = [];
  const consola = new VirtualConsole();
  consola.on('jsdomError', (e) => errores.push(e.detail?.stack || e.message));
  consola.on('error', (...a) => errores.push(a.join(' ')));
  let html = app.gas.doGet().getContent();
  if (limiteMs) html = html.replace(/var LIMITE_MS = \d+/, 'var LIMITE_MS = ' + limiteMs);
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', url: 'https://n.script.googleusercontent.com/', virtualConsole: consola,
    beforeParse(w) {
      Object.entries(guardado).forEach(([k, v]) => w.localStorage.setItem(k, v));
      w.addEventListener('unhandledrejection', (e) => errores.push('promesa sin manejar: ' + e.reason));
      const run = (ok, ko) => new Proxy({}, { get: (_, n) => {
        if (n === 'withSuccessHandler') return (f) => run(f, ko);
        if (n === 'withFailureHandler') return (f) => run(ok, f);
        return (datos) => {
          llamadas.push({ fn: n, datos: serializar(datos) });
          const modo = red.modo;
          setTimeout(() => {
            if (modo === 'cortada') return ko(new w.Error('NetworkError'));
            const r = serializar(app.gas[n](serializar(datos)));
            if (modo !== 'sinRespuesta') ok(r);
          }, 0);
        };
      } });
      const historia = { push(estado) { historia.pila.push(estado); }, setChangeHandler(f) { historia.alVolver = f; }, pila: [] };
      w.google = { script: { get run() { return run(() => {}, () => {}); }, history: historia } };
    }
  });
  const w = dom.window;
  await pausa(20);
  return {
    window: w, errores, llamadas, red,
    $: (id) => w.document.getElementById(id),
    almacen: () => Object.fromEntries(Object.keys(w.localStorage).map((k) => [k, w.localStorage.getItem(k)])),
    escribir(id, v) { w.document.getElementById(id).value = v; },
    tocar(id) { w.document.getElementById(id).click(); },
    esperar: (ms = 40) => pausa(ms)
  };
}

module.exports = { abrir };
