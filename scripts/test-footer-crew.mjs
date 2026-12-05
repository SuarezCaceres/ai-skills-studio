// Pruebas unitarias en Node de las funciones puras de la banda «Códice Studio» del pie (crewMath.ts).
// Uso: node scripts/test-footer-crew.mjs
import { build } from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dir = mkdtempSync(join(tmpdir(), 'footer-crew-'));
const out = join(dir, 'crewMath.mjs');

await build({
  entryPoints: [join(ROOT, 'src/components/footer/crewMath.ts')],
  outfile: out,
  bundle: true,
  format: 'esm',
  platform: 'node',
  logLevel: 'silent',
});

const { hash, clamp, layoutWord, seatPoint, lookAt, stepFloater, timeline } = await import(pathToFileURL(out).href);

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

test('hash es determinista y vive en [0, 1)', () => {
  for (let n = 0; n < 200; n++) {
    const h = hash(n);
    assert.ok(h >= 0 && h < 1);
    assert.equal(h, hash(n));
  }
});

test('clamp recorta a los extremos', () => {
  assert.equal(clamp(5, 0, 3), 3);
  assert.equal(clamp(-1, 0, 3), 0);
  assert.equal(clamp(2, 0, 3), 2);
});

test('layoutWord acumula avances y tracking, sin sumar tracking tras la última letra', () => {
  const r = layoutWord([100, 50, 80], -0.1, 200);
  assert.deepEqual(r.x, [0, 80, 110]);
  assert.deepEqual(r.w, [100, 50, 80]);
  assert.equal(r.width, 190);
});

test('layoutWord trata avances rotos como cero y tracking no finito como cero', () => {
  const r = layoutWord([NaN, -5, 40, Infinity], NaN, 200);
  assert.deepEqual(r.w, [0, 0, 40, 0]);
  assert.equal(r.width, 40);
  assert.equal(layoutWord([], 0, 200).width, 0);
});

test('seatPoint: top se sienta en la cara superior y front en el suelo', () => {
  assert.deepEqual(seatPoint('top', 100, 60, 146, 0), { x: 130, y: -146 });
  assert.deepEqual(seatPoint('front', 100, 60, 146, 0.5), { x: 160, y: 0 });
  assert.equal(seatPoint('front', 0, 10, 100, NaN).x, 5);
});

test('lookAt nunca pasa de max y se suaviza cerca del objetivo', () => {
  const far = lookAt(0, 0, 1000, 0, 4, 200);
  assert.ok(Math.abs(far.x - 4) < 1e-9 && far.y === 0);
  const near = lookAt(0, 0, 20, 0, 4, 200);
  assert.ok(near.x < 4 && near.x > 0);
  assert.deepEqual(lookAt(5, 5, 5, 5, 4, 200), { x: 0, y: 0 });
  assert.deepEqual(lookAt(0, 0, 10, 10, 0, 200), { x: 0, y: 0 });
});

const floater = (over = {}) => ({ x: 100, y: 100, vx: 0, vy: 0, rot: 0, vr: 0, fall: 20, phase: 0, pop: 0, ...over });

test('stepFloater cae y el puntero lo empuja lejos', () => {
  const a = floater();
  stepFloater(a, 0.016, 0, 500, 500, NaN, NaN, 110, () => 0.5);
  assert.ok(a.y > 100);
  const b = floater();
  for (let i = 0; i < 10; i++) stepFloater(b, 0.016, 0, 500, 500, 60, 100, 110, () => 0.5);
  assert.ok(b.x > 100, 'empujado a la derecha del puntero');
});

test('stepFloater da la vuelta por abajo y reaparece tras un pop', () => {
  const a = floater({ y: 600 });
  stepFloater(a, 0.016, 0, 500, 500, NaN, NaN, 110, () => 0.25);
  assert.equal(a.y, -40);
  assert.equal(a.x, 125);
  const p = floater({ pop: 0.01 });
  stepFloater(p, 0.05, 0, 500, 500, NaN, NaN, 110, () => 0.5);
  assert.equal(p.pop, 0);
  assert.equal(p.y, -40);
});

test('stepFloater acota dt y tolera valores raros', () => {
  const a = floater();
  stepFloater(a, 10, 0, 500, 500, NaN, NaN, 110, () => 0.5);
  assert.ok(a.y < 102, 'dt se acota a 0,05 s');
  const b = floater();
  stepFloater(b, NaN, 0, 500, 500, NaN, NaN, 110, () => 0.5);
  assert.equal(b.y, 100);
});

test('timeline: letras escalonadas, agentes tras la palabra y garabatos después', () => {
  const t = timeline(13, 5);
  assert.equal(t.letter(0), 160);
  assert.equal(t.letter(12), 160 + 12 * 80);
  assert.equal(t.crewStart, t.letter(12) + 420);
  assert.ok(t.member(0) >= t.letter(12));
  assert.ok(t.member(4) > t.member(0));
  assert.ok(t.doodles >= t.crewStart);
  assert.ok(t.total > t.member(4));
  const empty = timeline(0, 0);
  assert.ok(Number.isFinite(empty.total) && empty.total > 0);
});

rmSync(dir, { recursive: true, force: true });
console.log(`\n${passed} pruebas correctas, ${failed} fallidas`);
process.exit(failed ? 1 : 0);
