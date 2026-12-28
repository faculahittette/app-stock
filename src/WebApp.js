/** Entrada de la app web. Solo enruta: decide que pagina se sirve. */

const TITULO = 'App del local';

function doGet() {
  const usuario = usuarioActual_();
  return usuario
    ? pagina_('App', { arranque: json_({
      rol: usuario.rol, veCostos: veCostos_(usuario), destino: despliegue_().destino,
      rubros: RUBROS, medios: MEDIOS, recargo: RECARGO_HABITUAL, facturas: facturas_(), local: nombreDelLocal_()
    }) })
    : pagina_('SinPermiso', { arranque: json_({ mail: mailActual_() }) });
}

function pagina_(archivo, variables) {
  return HtmlService.createHtmlOutput(Object.assign(HtmlService.createTemplateFromFile(archivo), variables)
    .evaluate().getContent())
    .setTitle(TITULO)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** 149000.5 -> '149.000,50'. Pura; la usa tambien la pantalla. */
function miles_(n) { return Number(n).toLocaleString('es-AR', n % 1 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : {}); }

/** Para los mensajes. Se carga en las propiedades del script: el repo es publico. */
function nombreDelLocal_() { return PropertiesService.getScriptProperties().getProperty('NOMBRE_LOCAL') || ''; }

/** JSON seguro para poner dentro de un <script>. */
function json_(o) { return JSON.stringify(o).replace(/</g, '\\u003c'); }

/** Usado por las plantillas: una regla pura del servidor, para no escribirla dos veces. */
function incluirFuncion_(fn) { return '<script>' + fn.toString() + '</script>'; }

/** Usado por las plantillas: contenido de otro .html de src/. */
function incluir_(nombre) { return HtmlService.createHtmlOutputFromFile(nombre).getContent(); }

/** Donde corre este codigo. DESPLIEGUE lo genera el deploy (src/Despliegue.js). */
function despliegue_() { return typeof DESPLIEGUE === 'undefined' ? { destino: 'local' } : DESPLIEGUE; }
