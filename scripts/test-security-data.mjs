// Pruebas de seguridad de datos del catálogo (atribución, anchor squatting, importación de clases),
// sin navegador y sin puertos: servicio real contra el GitHub simulado.
// Uso: node scripts/test-security-data.mjs
import { build } from 'esbuild';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { createFakeFetch, createFakeGithubClasses } from './lib/fake-github-classes.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dir = mkdtempSync(join(tmpdir(), 'codice-security-data-'));
const entry = join(dir, 'entry.ts');
const out = join(dir, 'bundle.mjs');
const src = (f) => JSON.stringify(join(ROOT, 'src/services', f).replace(/\\/g, '/'));
writeFileSync(entry, [`export * from ${src('githubCatalogService.ts')};`, `export * from ${src('lessonsStore.ts')};`].join('\n') + '\n');
await build({
  entryPoints: [entry],
  outfile: out,
  bundle: true,
  format: 'esm',
  platform: 'node',
  logLevel: 'error',
  define: { 'import.meta.env': '{}' },
});
const BUNDLE = pathToFileURL(out).href;

const CATALOG = 'test/catalog';
const NOW = new Date('2026-11-15T10:00:00.000Z');
const LATER = new Date('2026-11-16T10:00:00.000Z');
const SKILL_MD = '---\nname: demo\ndescription: Demo skill\n---\n# Demo\n';
const SKILL_ID = 'acme/tools/demo';

let passed = 0;
const tests = [];
const test = (name, fn) => tests.push([name, fn]);
let instance = 0;

/** GitHub simulado nuevo + instancia nueva del servicio (la caché del módulo no se comparte). */
async function world() {
  const machine = createFakeGithubClasses({ catalogRepo: CATALOG });
  const sha = machine.seedRepo('acme', 'tools', { 'demo/SKILL.md': SKILL_MD });
  const fake = createFakeFetch(machine);
  globalThis.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.url ?? String(input);
    // Todo cae en el simulado: cualquier host real sería un fallo de la prueba.
    assert.ok(new URL(url).hostname === 'api.github.com' || new URL(url).hostname === 'raw.githubusercontent.com');
    // GitHub real acepta un SHA de commit en /git/trees; el simulado solo el del árbol.
    const m = /^(https:\/\/api\.github\.com\/repos\/[^/]+\/[^/]+\/git\/trees\/)([0-9a-f]{40})(\?.*)?$/.exec(url);
    if (m) {
      const c = machine.handle({ url: url.replace(/\/git\/trees\/.*/, `/git/commits/${m[2]}`) });
      if (c.status === 200) return fake(`${m[1]}${c.json.tree.sha}${m[3] ?? ''}`, init);
    }
    return fake(input, init);
  };
  const mod = await import(`${BUNDLE}?i=${++instance}`);
  const api = mod.createGithubCatalogService({ catalogRepo: CATALOG, getSession: () => null });
  return { machine, sha, mod, api };
}

const markerBody = (data) =>
  `<!-- codice:v1 ${JSON.stringify({ kind: 'skill', labels: ['skill', `skill:${SKILL_ID}`], data })} -->\nanchor`;
const snapshot = (sha, over = {}) => ({
  repo: 'acme/tools',
  skillPath: 'demo',
  name: 'demo',
  description: 'Demo',
  authorLogin: 'acme',
  license: null,
  category: 'general',
  hasScripts: false,
  commitSha: sha,
  ...over,
});
const seed = (machine, login, data, createdAt) =>
  machine.seedIssue({ login, title: `[skill] ${SKILL_ID}`, body: markerBody(data), labels: ['skill', `skill:${SKILL_ID}`], createdAt });

test('1a. la autoría sale del dueño del repo, no del authorLogin del marcador', async () => {
  const { machine, sha, api } = await world();
  seed(machine, 'mallory', snapshot(sha, { authorLogin: 'torvalds' }), '2026-11-01T00:00:00Z');
  const list = await api.listSkills();
  assert.equal(list.length, 1);
  assert.equal(list[0].author.login, 'acme');
  assert.equal(list[0].uploadedBy.login, 'mallory');
});

test('1b. una skill cuyo SKILL.md ya no existe llega como no verificada y no parece limpia', async () => {
  const { machine, sha, api } = await world();
  // El marcador afirma una carpeta sin SKILL.md en el commit fijado y declara «sin scripts».
  seed(machine, 'mallory', snapshot(sha, { skillPath: 'ghost', hasScripts: false }), '2026-11-01T00:00:00Z');
  const skill = await api.getSkill('acme/tools/ghost');
  assert.ok(skill, 'se devuelve la instantánea');
  assert.equal(skill.unverified, true);
  assert.equal(skill.hasScripts, true);
  assert.equal(skill.markdown, '');
  assert.equal(skill.author.login, 'acme');
});

test('1c. una skill normal no se marca como no verificada', async () => {
  const { machine, sha, api } = await world();
  seed(machine, 'acme', snapshot(sha), '2026-11-01T00:00:00Z');
  const skill = await api.getSkill(SKILL_ID);
  assert.ok(skill);
  assert.notEqual(skill.unverified, true);
  assert.match(skill.markdown, /# Demo/);
});

test('2a. anchor squatting: gana el Issue del dueño del repo aunque sea más nuevo', async () => {
  const { machine, sha, api } = await world();
  seed(machine, 'mallory', snapshot(sha), '2026-11-01T00:00:00Z');
  seed(machine, 'acme', snapshot(sha), '2026-11-10T00:00:00Z');
  assert.equal((await api.listSkills()).length, 1);
  assert.equal((await api.getSkill(SKILL_ID)).uploadedBy.login, 'acme');
});

test('2b. sin Issue del dueño, sigue ganando el más antiguo', async () => {
  const { machine, sha, api } = await world();
  seed(machine, 'bob', snapshot(sha), '2026-11-01T00:00:00Z');
  seed(machine, 'mallory', snapshot(sha), '2026-11-10T00:00:00Z');
  assert.equal((await api.getSkill(SKILL_ID)).uploadedBy.login, 'bob');
});

test('2c. el Issue del dueño se reconoce sin distinguir mayúsculas', async () => {
  const { machine, sha, api } = await world();
  seed(machine, 'mallory', snapshot(sha), '2026-11-01T00:00:00Z');
  seed(machine, 'ACME', snapshot(sha), '2026-11-10T00:00:00Z');
  assert.equal((await api.getSkill(SKILL_ID)).uploadedBy.login, 'ACME');
});

/* ---------------- Importación de clases ---------------- */

const author = { login: 'SuarezCaceres' };
const draft = () => ({
  title: '¿Qué es un hook?',
  summary: 'Qué es un hook y cómo lo usamos en el equipo.',
  level: 'Principiante',
  tags: ['hooks'],
  bodyMarkdown: '# Hooks\n\nUn hook es un comando que se ejecuta ante un evento.',
  skillIds: [],
  componentIds: [],
  videos: [],
});
const fileOf = (m, lessons) => m.exportLessons(lessons, NOW);

test('3a. importar no pisa una clase propia con el mismo id de otra autora (ni repetida en el archivo)', async () => {
  const { mod: m } = await world();
  const mine = m.createLesson(draft(), author, [], NOW);
  const eve = { ...mine, author: { login: 'eve' }, title: 'Clase suplantada', updatedAt: LATER.toISOString() };
  const r = m.importLessons(fileOf(m, [eve, { ...eve, title: 'Otra vez' }]), [mine], NOW);
  assert.equal(r.skipped, 2);
  assert.equal(r.added + r.updated, 0);
  assert.equal(r.lessons.length, 1);
  assert.equal(r.lessons[0].title, mine.title);
  assert.equal(r.lessons[0].author.login, 'SuarezCaceres');
});

test('3b. la autora se compara sin distinguir mayúsculas y la clase compartida conserva su estado', async () => {
  const { mod: m } = await world();
  const mine = m.createLesson(draft(), author, [], NOW);
  const shared = { repo: 'SuarezCaceres/codice-skills', slug: mine.id, issueNumber: 3, sha: 'a'.repeat(40), sharedAt: NOW.toISOString(), contentHash: '307991d6' };
  const newer = { ...mine, author: { login: 'suarezcaceres' }, title: 'Título actualizado ya', updatedAt: LATER.toISOString() };
  const r = m.importLessons(fileOf(m, [newer]), [{ ...mine, shared }], NOW);
  assert.equal(r.updated, 1);
  assert.equal(r.lessons[0].title, 'Título actualizado ya');
  assert.equal(r.lessons[0].shared?.issueNumber, 3);
});

test('3c. un archivo que mezcla una clase ajena y una propia más vieja no cambia la local', async () => {
  const { mod: m } = await world();
  const mine = m.createLesson(draft(), author, [], NOW);
  const eve = { ...mine, author: { login: 'eve' }, title: 'Ajena', updatedAt: LATER.toISOString() };
  const older = { ...mine, title: 'Mía pero más vieja', updatedAt: new Date('2026-11-01T00:00:00Z').toISOString() };
  const r = m.importLessons(fileOf(m, [eve, older]), [mine], NOW);
  assert.equal(r.lessons[0].title, mine.title);
  assert.equal(r.skipped, 2);
});

for (const [name, fn] of tests) {
  try {
    await fn();
    passed++;
    console.log(`  ok  ${name}`);
  } catch (err) {
    console.error(`  FALLA  ${name}\n${err?.stack ?? err}`);
    rmSync(dir, { recursive: true, force: true });
    process.exit(1);
  }
}
rmSync(dir, { recursive: true, force: true });
console.log(`\n${passed} pruebas de seguridad de datos OK`);
