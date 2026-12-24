/**
 * Linter del codigo del servidor (src/*.js).
 *
 * En Apps Script todos los .js comparten UN espacio global: una funcion de otro
 * archivo no es "indefinida", y una segunda definicion pisa a la primera en
 * silencio. ESLint mira archivo por archivo, asi que aca
 * se juntan en el orden de carga real y se analizan como un solo
 * programa. Cada problema se informa con su archivo y linea originales.
 *
 * Uso: node scripts/lint.mjs   (corre dentro de npm test)
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Linter } from 'eslint';

const require = createRequire(import.meta.url);
const { archivosDelProyecto } = require('../tests/harness.js');

/** Servicios de Apps Script y lo que genera el deploy. */
const GLOBALES_APPS_SCRIPT = ['SpreadsheetApp', 'Sheets', 'Utilities',
  'HtmlService', 'MailApp', 'ScriptApp', 'LockService', 'CacheService', 'PropertiesService', 'Session', 'Logger',
  'MimeType', 'Charts', 'console', 'DESPLIEGUE'];

export const REGLAS = {
  'no-undef': 'error',
  'no-redeclare': ['error', { builtinGlobals: false }],
  'no-dupe-keys': 'error',
  'no-dupe-args': 'error',
  'no-duplicate-case': 'error',
  'no-unreachable': 'error',
  'no-func-assign': 'error',
  'no-const-assign': 'error',
  'no-self-assign': 'error',
  'no-unsafe-finally': 'error',
  'no-empty': ['error', { allowEmptyCatch: false }],
  'use-isnan': 'error',
  'valid-typeof': 'error',
  'no-cond-assign': 'error'
};

/**
 * Un catch que no usa el error lo traga en silencio: hay que avisarlo (devolverlo,
 * guardarlo) o dejarlo en el log con console.error.
 */
const errorIgnorado = {
  meta: { type: 'problem', messages: { ignorado: 'catch que ignora el error: avisalo o dejalo en el log (console.error)' } },
  create(context) {
    return {
      CatchClause(node) {
        const usado = node.param && context.sourceCode.getDeclaredVariables(node)
          .some((v) => v.references.length > 0);
        if (!usado) context.report({ node, messageId: 'ignorado' });
      }
    };
  }
};

/** Junta los archivos y devuelve { texto, ubicar(linea) -> { archivo, linea } }. */
export function juntar(archivos) {
  const tramos = [];
  let texto = '', linea = 1;
  archivos.forEach((f) => {
    const contenido = readFileSync(f, 'utf8').replace(/\s*$/, '\n');
    tramos.push({ archivo: path.relative(process.cwd(), f), desde: linea });
    texto += contenido;
    linea += contenido.split('\n').length - 1;
  });
  return {
    texto,
    ubicar(l) {
      const t = tramos.filter((x) => x.desde <= l).pop();
      return { archivo: t.archivo, linea: l - t.desde + 1 };
    }
  };
}

export function lint(archivos) {
  const { texto, ubicar } = juntar(archivos);
  const globals = Object.fromEntries(GLOBALES_APPS_SCRIPT.map((g) => [g, 'readonly']));
  const mensajes = new Linter().verify(texto, {
    languageOptions: { ecmaVersion: 2020, sourceType: 'script', globals },
    plugins: { app: { rules: { 'error-ignorado': errorIgnorado } } },
    rules: Object.assign({ 'app/error-ignorado': 'error' }, REGLAS)
  });
  return mensajes.map((m) => {
    const u = ubicar(m.line);
    return u.archivo + ':' + u.linea + ':' + m.column + '  ' + m.message + '  (' + (m.ruleId || 'sintaxis') + ')';
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const archivos = archivosDelProyecto();
  const problemas = lint(archivos);
  if (problemas.length) {
    console.error(problemas.join('\n'));
    console.error('\n✗ lint: ' + problemas.length + ' problema(s) en src/');
    process.exit(1);
  }
  console.log('✓ lint: ' + archivos.length + ' archivos de src/ sin problemas');
}
