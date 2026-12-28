'use strict';
/**
 * Arnes de tests: carga src/*.js como Apps Script (un solo espacio global) con
 * dobles en memoria de los servicios de Google.
 *
 *   const app = cargarProyecto();
 *   app.comoUsuario('dueno@test.com');
 *   app.gas.api_productos();
 */
process.env.TZ = 'America/Argentina/Buenos_Aires';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');

const SRC = path.join(__dirname, '..', 'src');

/** Planilla en memoria detras de la API de Sheets. batchUpdate es todo o nada, como la real. */
class PlanillaFalsa {
  constructor() {
    this.hojas = [{ id: 0, titulo: 'Hoja 1', filas: [] }];
    this.accesos = 0;
    this.lecturas = 0;
    this.sinCuota = 0;          // cuantas lecturas seguidas rechaza por cuota
    this.fallarAntes = false;     // la proxima escritura falla sin guardar
    this.fallarDespues = false;   // la proxima escritura guarda, pero la respuesta se pierde
  }
  hoja(titulo) { return this.hojas.find((h) => h.titulo === titulo); }

  servicio() {
    const usar = (fn) => (...a) => { this.accesos++; return fn(...a); };
    const leerHoja = (titulo) => {
      const h = this.hoja(titulo);
      if (!h) throw new Error('Unable to parse range: ' + titulo);
      return h.filas.length ? { values: h.filas.map(recortar) } : {};
    };
    const lectura = (fn) => usar((...a) => {
      if (this.sinCuota > 0) {
        this.sinCuota--;
        throw new Error("Quota exceeded for quota metric 'Read requests' and limit 'Read requests per minute per user'");
      }
      this.lecturas++;
      return fn(...a);
    });
    return {
      Spreadsheets: {
        get: usar(() => ({ sheets: this.hojas.map((h) => ({ properties: { sheetId: h.id, title: h.titulo } })) })),
        batchUpdate: usar(({ requests }) => this.aplicar(requests)),
        Values: {
          get: lectura((_id, titulo) => leerHoja(titulo)),
          batchGet: lectura((_id, { ranges }) => ({ valueRanges: ranges.map(leerHoja) }))
        }
      }
    };
  }

  /** Lo que se usa de SpreadsheetApp: el id y copiar las hojas a otra planilla (this.copias). */
  clasico() {
    this.copias = [];
    const hojaDe = (h) => ({
      getName: () => h.titulo,
      setName(t) { h.titulo = t; return this; },
      copyTo(destino) { const n = structuredClone(h); destino.hojas.push(n); return hojaDe(n); }
    });
    return {
      getActive: () => ({ getId: () => 'planilla', getSheets: () => this.hojas.map(hojaDe) }),
      create: (nombre) => {
        if (this.fallarCopia) throw new Error('Service error: Drive');
        const c = { nombre, hojas: [{ titulo: 'Hoja 1', filas: [] }] };
        c.getSheets = () => c.hojas.map(hojaDe);
        c.deleteSheet = () => { c.hojas.shift(); };
        this.copias.push(c);
        return c;
      }
    };
  }

  aplicar(pedidos) {
    if (this.fallarAntes) { this.fallarAntes = false; throw new Error('Service unavailable'); }
    const copia = structuredClone(this.hojas);
    pedidos.forEach((p) => {
      if (p.addSheet) {
        const { sheetId, title } = p.addSheet.properties;
        if (copia.some((h) => h.id === sheetId || h.titulo === title)) throw new Error('Ya existe la hoja ' + title);
        copia.push({ id: sheetId, titulo: title, filas: [] });
      } else if (p.appendCells) {
        const h = copia.find((x) => x.id === p.appendCells.sheetId);
        if (!h) throw new Error('No grid with id: ' + p.appendCells.sheetId);
        p.appendCells.rows.forEach((r) => h.filas.push(r.values.map((c) => Object.values(c.userEnteredValue || { v: '' })[0])));
      } else if (p.updateCells) {
        const { sheetId, startRowIndex: f, startColumnIndex: c } = p.updateCells.range;
        const h = copia.find((x) => x.id === sheetId);
        if (!h) throw new Error('No grid with id: ' + sheetId);
        h.filas[f][c] = Object.values(p.updateCells.rows[0].values[0].userEnteredValue || { v: '' })[0];
      } else throw new Error('Pedido que el doble no conoce: ' + Object.keys(p));
    });
    this.hojas = copia;
    if (this.fallarDespues) { this.fallarDespues = false; throw new Error('Deadline exceeded'); }
  }
}

/** La API no manda las celdas vacias del final de cada fila. */
function recortar(fila) {
  const r = fila.slice();
  while (r.length && r[r.length - 1] === '') r.pop();
  return r;
}

function propiedadesFalsas() {
  const m = new Map();
  return { getProperty: (k) => m.get(k) ?? null, setProperty: (k, v) => { m.set(k, String(v)); } };
}

function htmlFalso(contexto) {
  const leer = (n) => fs.readFileSync(path.join(SRC, n + '.html'), 'utf8');
  const salida = (contenido) => {
    const o = { getContent: () => contenido, setTitle: () => o, addMetaTag: () => o };
    return o;
  };
  return {
    createHtmlOutput: salida,
    createHtmlOutputFromFile: (n) => salida(leer(n)),
    createTemplateFromFile: (n) => {
      const t = { evaluate: () => salida(leer(n).replace(/<\?!=([\s\S]*?)\?>/g, (_, expr) => {
        contexto().__t = t;
        return vm.runInContext('with (__t) { (' + expr + ') }', contexto());
      })) };
      return t;
    }
  };
}

/** Fecha y hora de Buenos Aires de un Date real, con el patron de Apps Script. */
function formatDate(d, zona, patron) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: zona, hourCycle: 'h23', year: 'numeric',
    month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(d).map((x) => [x.type, x.value]));
  return patron.replace('yyyy', p.year).replace('MM', p.month).replace('dd', p.day)
    .replace('HH', p.hour).replace('mm', p.minute).replace('ss', p.second);
}

/** Codigo del servidor. Sin Despliegue.js: lo genera el deploy. */
function archivosDelProyecto() {
  return fs.readdirSync(SRC).filter((f) => f.endsWith('.js') && f !== 'Despliegue.js').sort().map((f) => path.join(SRC, f));
}

const USUARIOS = 'admin@test.com:admin, dueno@test.com:dueno, hijo@test.com:empleado';

/**
 * opciones: usuarios (propiedad USUARIOS), destino ('prueba' | 'main'),
 * ahora (ISO: congela el reloj), archivos (orden de carga),
 * costosOcultos (como si al empleado se le quitara VEN_COSTOS).
 */
function cargarProyecto(opciones = {}) {
  const planilla = new PlanillaFalsa();
  const props = propiedadesFalsas();
  props.setProperty('USUARIOS', opciones.usuarios ?? USUARIOS);
  const estado = { mail: 'dueno@test.com', lockOcupado: false, tomas: 0, liberaciones: 0, errores: [], esperas: [] };
  const RelojReal = Date;
  const Reloj = !opciones.ahora ? Date : class extends RelojReal {
    constructor(...a) { super(...(a.length ? a : [opciones.ahora])); }
  };
  const contexto = vm.createContext({
    Date: Reloj,
    SpreadsheetApp: planilla.clasico(),
    Sheets: planilla.servicio(),
    Session: { getActiveUser: () => ({ getEmail: () => estado.mail }) },
    PropertiesService: { getScriptProperties: () => props },
    Utilities: { formatDate, getUuid: () => crypto.randomUUID(), sleep: (ms) => { estado.esperas.push(ms); } },
    LockService: { getScriptLock: () => ({
      tryLock: () => { if (estado.lockOcupado) return false; estado.tomas++; return true; },
      releaseLock: () => { estado.liberaciones++; }
    }) },
    console: { log() {}, error: (m) => estado.errores.push(String(m)) },
    ...(opciones.destino ? { DESPLIEGUE: { destino: opciones.destino } } : {})
  });
  contexto.HtmlService = htmlFalso(() => contexto);
  (opciones.archivos || archivosDelProyecto()).forEach((f) =>
    vm.runInContext(fs.readFileSync(f, 'utf8'), contexto, { filename: f }));
  if (opciones.costosOcultos) vm.runInContext("PERMISOS.VEN_COSTOS = [ROLES.ADMIN, ROLES.DUENO]", contexto);
  return {
    gas: contexto, planilla, props, estado,
    comoUsuario(mail) { estado.mail = mail; return this; },
    /** Filas de datos de una hoja, sin encabezado. */
    filas: (titulo) => plano(planilla.hoja(titulo)?.filas || []).slice(1),
    constante: (n) => vm.runInContext(n, contexto)
  };
}

/** Copia sin prototipos del contexto aislado, para deepEqual. */
const plano = (x) => JSON.parse(JSON.stringify(x));

module.exports = { cargarProyecto, archivosDelProyecto, plano, SRC };
