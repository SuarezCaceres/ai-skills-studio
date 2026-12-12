// Comprobaciones puras de la spec 009 que comparten el smoke tras desplegar
// (scripts/smoke-deploy.mjs, Node) y la prueba de carga (scripts/load/api-load.js, k6).
// Sin imports de Node: k6 también carga este módulo, así que solo usa JavaScript estándar.

/** Alias conocidos de producción (para mensajes y pruebas; la guardia real es la lista de permitidos). */
export const PRODUCTION_HOSTS = [
  'codice-oauth.vercel.app',
  'codice-oauth-suarezcaceres-projects.vercel.app',
  'codice-oauth-git-main-suarezcaceres-projects.vercel.app',
];

/** Origen inventado (dominio reservado `.invalid`) para comprobar que CORS rechaza lo ajeno. */
export const FOREIGN_ORIGIN = 'https://smoke-check.invalid';

/** Petición cacheable al proxy que usan el smoke y el escenario (a) de la carga. */
export const SKILLS_SH_PROBE_PATH = '/api/skills-sh?mode=list&view=all-time&page=0';

/** Hosts que ninguna prueba automatizada puede tocar (docs/rules/testing.md). */
export const FORBIDDEN_HOSTS = [
  'github.com',
  'githubusercontent.com',
  'youtube.com',
  'youtube-nocookie.com',
  'ytimg.com',
  'googlevideo.com',
  'generativelanguage.googleapis.com',
];

/**
 * Alias de rama de una preview de Vercel (`codice-oauth-git-<rama>-suarezcaceres-projects.vercel.app`),
 * salvo el de `main`, que sirve producción.
 */
const PREVIEW_BRANCH_ALIAS = /^codice-oauth-git-(?!main-)[a-z0-9-]+-suarezcaceres-projects\.vercel\.app$/;
const LOCAL_HOSTS = ['localhost', '127.0.0.1'];

function hostOf(urlOrHost) {
  const raw = String(urlOrHost ?? '').trim();
  if (!raw) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`;
  // Sin depender de URL (k6 no la trae completa): esquema://[usuario@]host[:puerto][/...]
  const match = /^[a-z][a-z0-9+.-]*:\/\/(?:[^@/?#]*@)?([^/:?#]+)(?::\d+)?(?:[/?#]|$)/i.exec(withScheme);
  return match ? match[1].toLowerCase().replace(/\.$/, '') : null;
}

/**
 * ¿La URL apunta a producción? Ante una URL ilegible responde `true`:
 * es más seguro no lanzar la carga que lanzarla contra lo desconocido.
 */
export function isProductionHost(urlOrHost) {
  const host = hostOf(urlOrHost);
  if (!host) return true;
  return PRODUCTION_HOSTS.includes(host);
}

/**
 * ¿Se puede lanzar la carga contra esta URL? Lista de PERMITIDOS: solo `localhost` y los alias de rama de
 * previews (nunca el de `main`). Se rechaza todo lo demás, incluida la URL única de un despliegue
 * (`codice-oauth-<hash>-…`), porque desde fuera no se distingue si es de preview o de producción.
 */
export function isAllowedLoadTarget(urlOrHost) {
  const host = hostOf(urlOrHost);
  if (!host) return false;
  return LOCAL_HOSTS.includes(host) || PREVIEW_BRANCH_ALIAS.test(host);
}

/** URLs fijas que comprueba el smoke automático (spec 009, C4). */
export const SMOKE_URLS = {
  main: 'https://codice-oauth.vercel.app',
  develop: 'https://codice-oauth-git-develop-suarezcaceres-projects.vercel.app',
};

/**
 * URL que corresponde al commit que Vercel acaba de desplegar: producción si es la punta de `main`,
 * la preview de `develop` si es la punta de `develop` y `null` para cualquier otro (otra rama o un commit ya superado).
 */
export function smokeUrlFor(sha, heads) {
  if (!sha) return null;
  if (sha === heads?.main) return SMOKE_URLS.main;
  if (sha === heads?.develop) return SMOKE_URLS.develop;
  return null;
}

/** ¿El host es uno de los prohibidos o un subdominio suyo? */
export function isForbiddenHost(urlOrHost) {
  const host = hostOf(urlOrHost);
  if (!host) return false;
  return FORBIDDEN_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
}

function headerGetter(headers) {
  if (headers && typeof headers.get === 'function') return (name) => headers.get(name);
  const lower = {};
  for (const [k, v] of Object.entries(headers ?? {})) lower[k.toLowerCase()] = v;
  return (name) => lower[name.toLowerCase()] ?? null;
}

/** Devuelve los problemas de las cabeceras de seguridad de la página (vacío si están bien). */
export function checkSecurityHeaders(headers) {
  const get = headerGetter(headers);
  const problems = [];
  const xfo = String(get('x-frame-options') ?? '').trim();
  if (xfo.toUpperCase() !== 'DENY') problems.push(`X-Frame-Options debe ser DENY (llegó «${xfo || 'nada'}»)`);
  const csp = String(get('content-security-policy') ?? '');
  if (!/frame-ancestors\s+'none'/i.test(csp)) problems.push("Content-Security-Policy debe incluir frame-ancestors 'none'");
  const nosniff = String(get('x-content-type-options') ?? '').trim();
  if (nosniff.toLowerCase() !== 'nosniff') problems.push(`X-Content-Type-Options debe ser nosniff (llegó «${nosniff || 'nada'}»)`);
  return problems;
}

/**
 * Clasifica la respuesta de `/api/skills-sh`:
 *  - ok:   200 JSON con lista de skills.
 *  - warn: 403 `origin_not_allowed` (el dominio no está en ALLOWED_ORIGINS) o
 *          502 `upstream_unavailable` (skills.sh, un tercero, está caído).
 *  - fail: cualquier otro caso (5xx propio, HTML en vez de JSON, 400 a una petición válida…).
 */
export function classifySkillsShResponse(status, contentType, body) {
  const isJson = /application\/json/i.test(String(contentType ?? ''));
  if (!isJson) return { level: 'fail', reason: `respuesta ${status} sin JSON (¿la función no está desplegada?)` };
  const error = body && typeof body === 'object' ? body.error : undefined;
  if (status === 200) {
    return body && Array.isArray(body.skills)
      ? { level: 'ok', reason: `200 con ${body.skills.length} skills` }
      : { level: 'fail', reason: '200 sin lista de skills' };
  }
  if (status === 403 && error === 'origin_not_allowed') {
    return { level: 'warn', reason: '403 origin_not_allowed: el dominio no está en ALLOWED_ORIGINS' };
  }
  if (status === 502 && error === 'upstream_unavailable') {
    return { level: 'warn', reason: '502 upstream_unavailable: skills.sh no responde (servicio de terceros)' };
  }
  return { level: 'fail', reason: `respuesta inesperada ${status}${error ? ` (${error})` : ''}` };
}

/** El preflight de `/api/github-oauth` con un origen ajeno debe rechazarse con 403. */
export function classifyOauthPreflight(status) {
  return status === 403
    ? { level: 'ok', reason: '403 ante un origen ajeno' }
    : { level: 'fail', reason: `se esperaba 403 ante un origen ajeno y llegó ${status}` };
}

/**
 * Errores de consola tolerados en un despliegue real:
 *  - la barra de comentarios de Vercel (vercel.live) que solo existe en previews y la CSP bloquea;
 *  - peticiones que el propio smoke corta a hosts prohibidos (GitHub, YouTube…).
 */
export function isAllowedConsoleError(text) {
  const t = String(text ?? '');
  // Solo los rechazos de la CSP a la barra de comentarios de Vercel, no cualquier mensaje que la nombre.
  if (/^Refused to (?:load|connect|frame|execute)[\s\S]*vercel\.live/i.test(t)) return true;
  if (/net::ERR_FAILED|net::ERR_BLOCKED_BY_CLIENT/i.test(t) && FORBIDDEN_HOSTS.some((h) => t.includes(h))) return true;
  return false;
}

/** Resume una lista de resultados `{ name, level, reason }` en un código de salida. */
export function summarize(results) {
  const failed = results.filter((r) => r.level === 'fail');
  const warned = results.filter((r) => r.level === 'warn');
  return { ok: failed.length === 0, failed: failed.length, warned: warned.length, total: results.length };
}
