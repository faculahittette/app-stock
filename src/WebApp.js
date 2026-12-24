/** Entrada de la app web. Solo enruta: decide que pagina se sirve. */

const TITULO = 'App del local';

function doGet() {
  const usuario = usuarioActual_();
  return usuario
    ? pagina_('App', { arranque: json_({ rol: usuario.rol, destino: despliegue_().destino }) })
    : pagina_('SinPermiso', { arranque: json_({ mail: mailActual_() }) });
}

function pagina_(archivo, variables) {
  return HtmlService.createHtmlOutput(Object.assign(HtmlService.createTemplateFromFile(archivo), variables)
    .evaluate().getContent())
    .setTitle(TITULO)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** JSON seguro para poner dentro de un <script>. */
function json_(o) { return JSON.stringify(o).replace(/</g, '\\u003c'); }

/** Usado por las plantillas: contenido de otro .html de src/. */
function incluir_(nombre) { return HtmlService.createHtmlOutputFromFile(nombre).getContent(); }

/** Donde corre este codigo. DESPLIEGUE lo genera el deploy (src/Despliegue.js). */
function despliegue_() { return typeof DESPLIEGUE === 'undefined' ? { destino: 'local' } : DESPLIEGUE; }
