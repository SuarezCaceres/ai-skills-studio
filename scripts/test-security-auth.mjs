// Pruebas de api/github-oauth.ts (PKCE, redirect_uri/Origin) y del borrado GDPR.
// Uso: node scripts/test-security-auth.mjs   (sin red externa: fetch simulado)
import { build } from 'esbuild';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dir = mkdtempSync(join(tmpdir(), 'security-auth-'));
const ALLOWED = 'https://app.example.test';
const OTHER = 'https://evil.example.com';
const VERIFIER = 'a'.repeat(64);

let failed = 0;
async function test(name, fn) {
  try {
    await fn();
    console.log(`  ok  ${name}`);
  } catch (err) {
    failed++;
    console.error(`  FAIL ${name}\n       ${err?.stack ?? err}`);
    process.exitCode = 1;
  }
}

const vars = globalThis['process']['env'];
vars.GITHUB_CLIENT_ID = 'id_test';
vars.GITHUB_CLIENT_SECRET = 'secret_test';
vars.ALLOWED_ORIGINS = `${ALLOWED},http://localhost:5173`;

let upstreamCalls = [];
globalThis.fetch = async (url, init) => {
  assert.equal(String(url), 'https://github.com/login/oauth/access_token');
  upstreamCalls.push(String(init.body));
  return new Response(
    JSON.stringify({ access_token: 'gho_tokentokentoken', token_type: 'bearer', scope: 'public_repo' }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
};

function post(body, origin = ALLOWED) {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  if (origin !== null) headers.set('Origin', origin);
  return new Request('https://api.example.test/api/github-oauth', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}
const valid = () => ({ code: 'abcdef1234567890', redirect_uri: `${ALLOWED}/`, code_verifier: VERIFIER });

await build({
  entryPoints: [join(ROOT, 'api/github-oauth.ts')],
  outfile: join(dir, 'oauth.mjs'),
  bundle: true,
  format: 'esm',
  platform: 'node',
  logLevel: 'error',
});
const { POST } = await import(pathToFileURL(join(dir, 'oauth.mjs')).href);

console.log('api/github-oauth.ts');
await test('flujo válido: 200 y reenvía code_verifier a GitHub', async () => {
  upstreamCalls = [];
  const res = await POST(post(valid()));
  assert.equal(res.status, 200);
  assert.equal((await res.json()).access_token, 'gho_tokentokentoken');
  assert.match(upstreamCalls[0], /code_verifier=a{64}/);
});
await test('rechaza canje sin code_verifier', async () => {
  upstreamCalls = [];
  const { code_verifier: _omit, ...rest } = valid();
  const res = await POST(post(rest));
  assert.equal(res.status, 400);
  assert.equal((await res.json()).error, 'invalid_code_verifier');
  assert.equal(upstreamCalls.length, 0);
});
await test('rechaza code_verifier malformado', async () => {
  const res = await POST(post({ ...valid(), code_verifier: 'corto' }));
  assert.equal(res.status, 400);
});
await test('rechaza redirect_uri de otro origen (aunque esté permitido)', async () => {
  upstreamCalls = [];
  const res = await POST(post({ ...valid(), redirect_uri: 'http://localhost:5173/' }));
  assert.equal(res.status, 400);
  assert.equal((await res.json()).error, 'invalid_redirect_uri');
  const res2 = await POST(post({ ...valid(), redirect_uri: `${OTHER}/` }));
  assert.equal(res2.status, 400);
  assert.equal(upstreamCalls.length, 0);
});
await test('rechaza Origin no permitido y petición sin Origin', async () => {
  upstreamCalls = [];
  assert.equal((await POST(post(valid(), OTHER))).status, 403);
  assert.equal((await POST(post(valid(), null))).status, 403);
  assert.equal(upstreamCalls.length, 0);
});

console.log('securityHardening.eraseAllPersonalData');
class MemStorage {
  constructor(init) {
    this.m = new Map(Object.entries(init));
  }
  get length() {
    return this.m.size;
  }
  key(i) {
    return [...this.m.keys()][i] ?? null;
  }
  getItem(k) {
    return this.m.get(k) ?? null;
  }
  setItem(k, v) {
    this.m.set(k, String(v));
  }
  removeItem(k) {
    this.m.delete(k);
  }
}
await build({
  entryPoints: [join(ROOT, 'src/utils/securityHardening.ts')],
  outfile: join(dir, 'sec.mjs'),
  bundle: true,
  format: 'esm',
  platform: 'node',
  logLevel: 'error',
});
const { eraseAllPersonalData } = await import(pathToFileURL(join(dir, 'sec.mjs')).href);
await test('borra todas las claves de la app y respeta las ajenas', () => {
  globalThis.localStorage = new MemStorage({
    ai_skills_studio_lessons_v1: '1',
    ai_skills_studio_component_assignments_v1: '1',
    ai_skills_studio_skills_sh_v1: '1',
    ai_skills_studio_workcopies_v1: '1',
    ai_skills_studio_users_v2: '1',
    ai_skills_studio_session_v1: '1',
    ai_skills_studio_futuro_v9: '1',
    ai_studio_visual_feedback_reviews_v2: '1',
    'codice-catalog:v1:tree': '1',
    otra_app: 'conservar',
  });
  globalThis.sessionStorage = new MemStorage({
    'codice-oauth-pending': '1',
    ai_orange_auth_ratelimit_v1: '1',
    ajena: 'x',
  });
  eraseAllPersonalData();
  assert.deepEqual([...localStorage.m.keys()], ['otra_app']);
  assert.deepEqual([...sessionStorage.m.keys()], ['ajena']);
});

if (failed) console.error(`\n${failed} prueba(s) fallaron`);
else console.log('\nTodas las pruebas pasaron');
