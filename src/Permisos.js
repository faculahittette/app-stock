/**
 * Quien puede entrar y con que rol.
 *
 * La app corre como la persona que la abre, asi que Google informa su mail. La
 * lista vive en la propiedad USUARIOS del script y NO en la planilla: a un
 * desconocido hay que rechazarlo sin leer la planilla (no tiene acceso a ella).
 *
 *   USUARIOS = "ana@gmail.com:admin, beto@gmail.com:dueno, caro@gmail.com:empleado"
 */

const ROLES = { ADMIN: 'admin', DUENO: 'dueno', EMPLEADO: 'empleado' };

const PERMISOS = {
  TODOS: [ROLES.ADMIN, ROLES.DUENO, ROLES.EMPLEADO],
  /** Quienes ven costos y ganancias. Hoy, todos: para ocultarselos al empleado alcanza con sacarlo de aca. */
  VEN_COSTOS: [ROLES.ADMIN, ROLES.DUENO, ROLES.EMPLEADO],
  SOLO_ADMIN: [ROLES.ADMIN]
};

function veCostos_(usuario) { return PERMISOS.VEN_COSTOS.indexOf(usuario.rol) !== -1; }

const PROP_USUARIOS = 'USUARIOS';

/** Texto de la propiedad -> { mail: rol }. Lo que no se entiende no da acceso. Pura. */
function parsearUsuarios_(texto) {
  const usuarios = {};
  String(texto || '').split(/[,;\n]/).forEach(function(par) {
    const partes = par.split(':');
    const mail = String(partes[0]).trim().toLowerCase();
    const rol = String(partes[1] || '').trim().toLowerCase();
    if (partes.length === 2 && mail.indexOf('@') > 0 && PERMISOS.TODOS.indexOf(rol) !== -1) usuarios[mail] = rol;
  });
  return usuarios;
}

/** Mail de la cuenta que abrio la app, en minusculas, o '' si Google no lo informa. */
function mailActual_() {
  return String(Session.getActiveUser().getEmail() || '').trim().toLowerCase();
}

/** { mail, rol } de quien usa la app, o null si no esta autorizado. No toca la planilla. */
function usuarioActual_() {
  const mail = mailActual_();
  if (!mail) return null;
  const usuarios = parsearUsuarios_(PropertiesService.getScriptProperties().getProperty(PROP_USUARIOS));
  return Object.prototype.hasOwnProperty.call(usuarios, mail) ? { mail: mail, rol: usuarios[mail] } : null;
}
