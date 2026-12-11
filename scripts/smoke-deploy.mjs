#!/usr/bin/env node
// Smoke tras desplegar (spec 009, C4). Comprueba en SOLO LECTURA un despliegue real de Vercel:
// nunca inicia sesión, nunca publica y corta cualquier petición a GitHub o YouTube.
//
// Uso:  node scripts/smoke-deploy.mjs https://codice-oauth-git-develop-suarezcaceres-projects.vercel.app
//       (o con la variable TARGET_URL). Sale con 1 si alguna comprobación falla; los avisos no fallan.
import { appendFileSync } from 'node:fs';
import { chromium } from 'playwright';
import {
  FOREIGN_ORIGIN,
  SKILLS_SH_PROBE_PATH,
  checkSecurityHeaders,
  classifyOauthPreflight,
  classifySkillsShResponse,
  isAllowedConsoleError,
  isForbiddenHost,
  summarize,
} from './lib/deploy-checks.mjs';

const TIMEOUT_MS = 20_000;
const rawTarget = process.argv[2] ?? process.env.TARGET_URL ?? '';

let target;
try {
  target = new URL(rawTarget);
  if (target.protocol !== 'https:' && target.hostname !== 'localhost') throw new Error('solo https');
} catch {
  console.error('Uso: node scripts/smoke-deploy.mjs <https://url-del-despliegue>');
  process.exit(2);
}
const origin = target.origin;
const results = [];
const record = (name, level, reason) => {
  results.push({ name, level, reason });
  const icon = level === 'ok' ? '✔' : level === 'warn' ? '⚠' : '✘';
  console.log(`${icon} ${name}: ${reason}`);
};

async function timedFetch(url, init = {}) {
  return fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS), ...init });
}

console.log(`Smoke de solo lectura contra ${origin}\n`);

// 1. Documento principal y cabeceras de seguridad.
try {
  const res = await timedFetch(`${origin}/`);
  const type = res.headers.get('content-type') ?? '';
  if (res.status === 200 && /text\/html/i.test(type)) record('Portada', 'ok', '200 text/html');
  else record('Portada', 'fail', `se esperaba 200 text/html y llegó ${res.status} ${type}`);
  const problems = checkSecurityHeaders(res.headers);
  if (problems.length === 0) record('Cabeceras de seguridad', 'ok', "X-Frame-Options, frame-ancestors 'none' y nosniff");
  else record('Cabeceras de seguridad', 'fail', problems.join('; '));
} catch (err) {
  record('Portada', 'fail', `sin respuesta (${err.message})`);
}

// 2. Proxy de skills.sh: JSON y nunca un 5xx propio.
try {
  const res = await timedFetch(`${origin}${SKILLS_SH_PROBE_PATH}`, { headers: { Origin: origin } });
  let body = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  const verdict = classifySkillsShResponse(res.status, res.headers.get('content-type'), body);
  record('api/skills-sh', verdict.level, verdict.reason);
} catch (err) {
  record('api/skills-sh', 'fail', `sin respuesta (${err.message})`);
}

// 3. OAuth: un origen ajeno no pasa el preflight. No se llega a hablar con GitHub.
try {
  const res = await timedFetch(`${origin}/api/github-oauth`, {
    method: 'OPTIONS',
    headers: { Origin: FOREIGN_ORIGIN, 'Access-Control-Request-Method': 'POST' },
  });
  const verdict = classifyOauthPreflight(res.status);
  record('api/github-oauth (CORS)', verdict.level, verdict.reason);
} catch (err) {
  record('api/github-oauth (CORS)', 'fail', `sin respuesta (${err.message})`);
}

// 4. La SPA monta en un Chromium real, sin errores de consola fuera de la lista blanca.
const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.route('**/*', (route) =>
    isForbiddenHost(route.request().url()) ? route.abort('blockedbyclient') : route.continue()
  );
  const page = await context.newPage();
  const consoleErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(`${msg.text()} ${msg.location()?.url ?? ''}`.trim());
  });
  page.on('pageerror', (err) => consoleErrors.push(`pageerror: ${err.message}`));

  await page.goto(`${origin}/`, { waitUntil: 'load', timeout: TIMEOUT_MS });
  try {
    // El <title> es estático en index.html: lo que prueba que React montó es el landmark <main> con un encabezado.
    await page.locator('#root main').first().waitFor({ timeout: TIMEOUT_MS });
    const headings = await page.locator('#root main :is(h1, h2)').count();
    if (headings > 0) record('SPA', 'ok', `<main> montado con ${headings} encabezados`);
    else record('SPA', 'fail', '<main> montado pero sin encabezados h1/h2');
  } catch {
    record('SPA', 'fail', 'no apareció <main> dentro de #root: la aplicación no montó');
  }
  await page.waitForTimeout(1500); // deja aflorar errores de los chunks diferidos
  const unexpected = consoleErrors.filter((e) => !isAllowedConsoleError(e));
  const tolerated = consoleErrors.length - unexpected.length;
  if (unexpected.length === 0) record('Consola', 'ok', `sin errores${tolerated ? ` (${tolerated} tolerados por la lista blanca)` : ''}`);
  else record('Consola', 'fail', unexpected.slice(0, 5).join(' | '));
} finally {
  await browser.close();
}

const summary = summarize(results);
console.log(
  `\n${summary.ok ? '✔' : '✘'} ${summary.total - summary.failed - summary.warned} correctas, ${summary.warned} avisos, ${summary.failed} fallos`
);

if (process.env.GITHUB_STEP_SUMMARY) {
  // Solo texto propio (nombre fijo y estado): el detalle puede traer texto de la página remota
  // (errores de consola, cuerpos de respuesta) y se queda en el log del paso, no en el resumen.
  const label = { ok: '✅ correcta', warn: '⚠️ aviso', fail: '❌ fallo' };
  const rows = results.map((r) => `| ${r.name} | ${label[r.level]} |`).join('\n');
  appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    `### Smoke de solo lectura\n\n| Comprobación | Estado |\n|---|---|\n${rows}\n\nEl detalle de cada comprobación está en el log del paso «Smoke de solo lectura».\n`
  );
}
process.exit(summary.ok ? 0 : 1);
