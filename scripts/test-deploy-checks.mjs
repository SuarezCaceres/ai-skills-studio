// Pruebas unitarias en Node de la spec 009: guardián del entorno del CI y
// comprobaciones puras que comparten el smoke y la prueba de carga.
// Uso: node scripts/test-deploy-checks.mjs
import assert from 'node:assert/strict';
import { findEnvLeaks, ENV_FILES } from './ci-check-env.mjs';
import {
  checkSecurityHeaders,
  classifyOauthPreflight,
  classifySkillsShResponse,
  isAllowedConsoleError,
  isForbiddenHost,
  isAllowedLoadTarget,
  isProductionHost,
  SMOKE_URLS,
  smokeUrlFor,
  summarize,
} from './lib/deploy-checks.mjs';

let passed = 0;
let failed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  ok  ${name}`);
  } catch (err) {
    failed++;
    console.log(`  FAIL ${name}\n       ${err.message}`);
  }
}

console.log('ci-check-env (C2)');

test('un entorno sin .env ni VITE_* no tiene fugas', () => {
  const leaks = findEnvLeaks({ PATH: '/usr/bin', CI: 'true', NODE_ENV: 'test' }, () => false);
  assert.deepEqual(leaks, []);
});

test('detecta cada archivo .env presente', () => {
  const present = new Set(['.env.local', '.env']);
  const leaks = findEnvLeaks({}, (f) => present.has(f));
  assert.deepEqual(leaks, ['archivo .env', 'archivo .env.local']);
  assert.ok(ENV_FILES.includes('.env.production.local'));
});

test('detecta variables VITE_* con valor y nunca muestra el valor', () => {
  const leaks = findEnvLeaks(
    { VITE_GITHUB_CLIENT_ID: 'Ov23secreto', VITE_CATALOG_REPO: 'dueño/catalogo', HOME: '/root' },
    () => false
  );
  assert.deepEqual(leaks, ['variable VITE_CATALOG_REPO', 'variable VITE_GITHUB_CLIENT_ID']);
  assert.ok(leaks.every((l) => !l.includes('Ov23secreto') && !l.includes('catalogo')));
});

test('una VITE_* vacía no cuenta y el prefijo distingue mayúsculas', () => {
  const leaks = findEnvLeaks({ VITE_EMPTY: '', vite_lower: 'x', MY_VITE_X: 'x' }, () => false);
  assert.deepEqual(leaks, []);
});

console.log('deploy-checks · guardia de producción (C5)');

test('isProductionHost reconoce los 3 alias de producción con o sin esquema, puerto o barra', () => {
  for (const u of [
    'https://codice-oauth.vercel.app',
    'https://CODICE-OAUTH.vercel.app/api/skills-sh?mode=list',
    'codice-oauth.vercel.app',
    'https://codice-oauth.vercel.app:443/',
    'https://codice-oauth.vercel.app./',
    'https://user@codice-oauth-suarezcaceres-projects.vercel.app',
    'https://codice-oauth-git-main-suarezcaceres-projects.vercel.app',
  ]) {
    assert.equal(isProductionHost(u), true, u);
  }
});

test('isProductionHost no marca como producción los alias de rama de previews ni localhost', () => {
  for (const u of ['https://codice-oauth-git-develop-suarezcaceres-projects.vercel.app', 'http://localhost:4173']) {
    assert.equal(isProductionHost(u), false, u);
  }
});

test('isAllowedLoadTarget acepta solo localhost y alias de rama de previews', () => {
  for (const u of [
    'https://codice-oauth-git-develop-suarezcaceres-projects.vercel.app',
    'https://codice-oauth-git-feat-009-ci-y-pruebas-de-entorno-suarezcaceres-projects.vercel.app/api/skills-sh',
    'codice-oauth-git-develop-suarezcaceres-projects.vercel.app',
    'http://localhost:4173',
    'http://127.0.0.1:5173/',
  ]) {
    assert.equal(isAllowedLoadTarget(u), true, u);
  }
});

test('isAllowedLoadTarget rechaza producción, la URL única de un despliegue y cualquier host ajeno', () => {
  for (const u of [
    'https://codice-oauth.vercel.app',
    'https://codice-oauth-suarezcaceres-projects.vercel.app',
    'https://codice-oauth-git-main-suarezcaceres-projects.vercel.app',
    // URL única: puede ser un despliegue de producción y desde fuera no se distingue.
    'https://codice-oauth-abc123xyz-suarezcaceres-projects.vercel.app/',
    'https://codice-oauth-git-develop-suarezcaceres-projects.vercel.app.evil.test',
    'https://evil.test/codice-oauth-git-develop-suarezcaceres-projects.vercel.app',
    'https://localhost.evil.test',
    '',
    null,
    undefined,
    'https://',
  ]) {
    assert.equal(isAllowedLoadTarget(u), false, String(u));
  }
});

test('isProductionHost no se deja engañar por subdominios ni rutas que contienen el host', () => {
  assert.equal(isProductionHost('https://codice-oauth.vercel.app.evil.test'), false);
  assert.equal(isProductionHost('https://preview.test/codice-oauth.vercel.app'), false);
});

test('isProductionHost ante una URL vacía o ilegible responde true (no lanzar la carga)', () => {
  for (const u of ['', '   ', null, undefined, 'https://', '://nada']) {
    assert.equal(isProductionHost(u), true, String(u));
  }
});

test('isForbiddenHost corta GitHub, YouTube y Gemini con sus subdominios', () => {
  assert.equal(isForbiddenHost('https://api.github.com/repos/x/y/issues'), true);
  assert.equal(isForbiddenHost('https://avatars.githubusercontent.com/u/1'), true);
  assert.equal(isForbiddenHost('https://i.ytimg.com/vi/abc/hqdefault.jpg'), true);
  assert.equal(isForbiddenHost('https://www.youtube-nocookie.com/embed/abc'), true);
  assert.equal(isForbiddenHost('https://generativelanguage.googleapis.com/v1'), true);
  assert.equal(isForbiddenHost('https://notgithub.com/'), false);
  assert.equal(isForbiddenHost('https://codice-oauth.vercel.app/'), false);
});

console.log('deploy-checks · smoke (C4)');

test('smokeUrlFor: la punta de main va a producción y la de develop a su preview', () => {
  const heads = { main: 'aaa', develop: 'bbb' };
  assert.equal(smokeUrlFor('aaa', heads), SMOKE_URLS.main);
  assert.equal(smokeUrlFor('bbb', heads), SMOKE_URLS.develop);
  assert.equal(isProductionHost(SMOKE_URLS.main), true);
  assert.equal(isAllowedLoadTarget(SMOKE_URLS.develop), true);
});

test('smokeUrlFor: otra rama, un commit superado o datos vacíos no se comprueban', () => {
  assert.equal(smokeUrlFor('ccc', { main: 'aaa', develop: 'bbb' }), null);
  assert.equal(smokeUrlFor('', { main: '', develop: '' }), null);
  assert.equal(smokeUrlFor(undefined, {}), null);
  assert.equal(smokeUrlFor('aaa', undefined), null);
});

test('checkSecurityHeaders acepta las cabeceras de producción (Headers u objeto, sin distinguir mayúsculas)', () => {
  const plain = {
    'X-Frame-Options': 'deny',
    'Content-Security-Policy': "frame-ancestors 'none'",
    'X-Content-Type-Options': 'nosniff',
  };
  assert.deepEqual(checkSecurityHeaders(plain), []);
  assert.deepEqual(checkSecurityHeaders(new Headers(plain)), []);
});

test('checkSecurityHeaders informa de cada cabecera ausente o débil', () => {
  const problems = checkSecurityHeaders({
    'X-Frame-Options': 'SAMEORIGIN',
    'Content-Security-Policy': "frame-ancestors 'self'",
  });
  assert.equal(problems.length, 3);
  assert.match(problems[0], /SAMEORIGIN/);
  assert.match(problems[1], /frame-ancestors/);
  assert.match(problems[2], /nada/);
});

test('classifySkillsShResponse: 200 con skills es ok y 200 sin lista falla', () => {
  assert.equal(classifySkillsShResponse(200, 'application/json; charset=utf-8', { skills: [{}, {}] }).level, 'ok');
  assert.equal(classifySkillsShResponse(200, 'application/json', { items: [] }).level, 'fail');
});

test('classifySkillsShResponse: 403 de origen y 502 de skills.sh son aviso, no fallo', () => {
  const forbidden = classifySkillsShResponse(403, 'application/json', { error: 'origin_not_allowed' });
  assert.equal(forbidden.level, 'warn');
  assert.match(forbidden.reason, /ALLOWED_ORIGINS/);
  const upstream = classifySkillsShResponse(502, 'application/json', { error: 'upstream_unavailable' });
  assert.equal(upstream.level, 'warn');
  assert.match(upstream.reason, /terceros/);
});

test('classifySkillsShResponse: otros 5xx, 400, 403 distintos y HTML fallan', () => {
  assert.equal(classifySkillsShResponse(500, 'application/json', { error: 'boom' }).level, 'fail');
  assert.equal(classifySkillsShResponse(504, 'application/json', null).level, 'fail');
  assert.equal(classifySkillsShResponse(502, 'application/json', { error: 'otra_cosa' }).level, 'fail');
  assert.equal(classifySkillsShResponse(400, 'application/json', { error: 'invalid_mode' }).level, 'fail');
  assert.equal(classifySkillsShResponse(403, 'application/json', { error: 'forbidden' }).level, 'fail');
  const html = classifySkillsShResponse(200, 'text/html', null);
  assert.equal(html.level, 'fail');
  assert.match(html.reason, /sin JSON/);
});

test('classifyOauthPreflight solo acepta 403', () => {
  assert.equal(classifyOauthPreflight(403).level, 'ok');
  for (const s of [200, 204, 404, 405, 500]) assert.equal(classifyOauthPreflight(s).level, 'fail', String(s));
});

test('isAllowedConsoleError tolera la barra de Vercel y los cortes a hosts prohibidos, nada más', () => {
  assert.equal(isAllowedConsoleError('pageerror: TypeError en https://vercel.live/x.js'), false);
  assert.equal(isAllowedConsoleError("Refused to load the script 'https://vercel.live/_next-live/feedback/feedback.js'"), true);
  assert.equal(isAllowedConsoleError('Failed to load resource: net::ERR_FAILED https://api.github.com/repos/x'), true);
  assert.equal(isAllowedConsoleError('Failed to load resource: net::ERR_FAILED https://cdn.example.com/x.js'), false);
  assert.equal(isAllowedConsoleError('pageerror: Cannot read properties of undefined'), false);
  assert.equal(isAllowedConsoleError(''), false);
});

test('summarize: los avisos no hacen fallar y un solo fallo sí', () => {
  assert.deepEqual(summarize([{ level: 'ok' }, { level: 'warn' }]), { ok: true, failed: 0, warned: 1, total: 2 });
  assert.equal(summarize([{ level: 'ok' }, { level: 'fail' }]).ok, false);
});

console.log(`\n${passed} pruebas correctas, ${failed} fallidas`);
process.exit(failed ? 1 : 0);
