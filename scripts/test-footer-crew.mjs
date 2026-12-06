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

const { hash, clamp, layoutWord, letterAtX, makeAgent, pokeAgent, stepAgent, stepFloater, timeline } = await import(pathToFileURL(out).href);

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

test('letterAtX devuelve la letra bajo x o la más cercana, y -1 sin letras', () => {
  const xs = [0, 100, 250];
  const ws = [90, 120, 80];
  assert.equal(letterAtX(xs, ws, 50), 0);
  assert.equal(letterAtX(xs, ws, 95), 0);
  assert.equal(letterAtX(xs, ws, 99), 1);
  assert.equal(letterAtX(xs, ws, 400), 2);
  assert.equal(letterAtX(xs, ws, -30), 0);
  assert.equal(letterAtX([], [], 5), -1);
  assert.equal(letterAtX([0, 50], [0, 40], 10), 1, 'ignora letras sin ancho');
});

const opts = (over = {}) => ({ k: 1, radius: 48, rand: seqRand(), threat: null, onLand: () => {}, ...over });
function seqRand() {
  let n = 0.37;
  return () => ((n = (n * 9301 + 49297) % 233280), n / 233280);
}
function run(a, seconds, o = opts(), dt = 1 / 60) {
  for (let t = 0; t < seconds; t += dt) stepAgent(a, dt, t, o);
  return a;
}

test('makeAgent empieza en mitad del tramo, aunque x0 y x1 vengan al revés', () => {
  const a = makeAgent('walk', 300, 100, -146, 0.5);
  assert.equal(a.x, 200);
  assert.equal(a.x0, 100);
  assert.equal(a.x1, 300);
  assert.equal(a.yo, 0);
  assert.ok(makeAgent('float', 0, 100, 0, 1).yo > 0);
});

test('walk: da saltitos, se queda en su tramo y avisa al caer sobre una letra', () => {
  const a = makeAgent('walk', 100, 400, -146, 0.2);
  const lands = [];
  let maxYo = 0;
  const o = opts({ onLand: (x) => lands.push(x) });
  for (let t = 0, f = 0; t < 20; t += 1 / 60, f++) {
    stepAgent(a, 1 / 60, t, o);
    maxYo = Math.max(maxYo, a.yo);
    assert.ok(a.x >= 100 - 1e-6 && a.x <= 400 + 1e-6, `x fuera del tramo: ${a.x}`);
    assert.ok(a.yo >= 0);
  }
  assert.ok(lands.length >= 5, `solo ${lands.length} aterrizajes`);
  assert.ok(maxYo > 20 && maxYo < 40, `altura del salto ${maxYo}`);
  assert.ok(lands.every((x) => x >= 100 - 1e-6 && x <= 400 + 1e-6));
});

test('walk: el aplastamiento aparece al caer y se disipa', () => {
  const a = makeAgent('walk', 100, 400, -146, 0.2);
  let sawSquash = false;
  for (let t = 0; t < 10; t += 1 / 60) {
    stepAgent(a, 1 / 60, t, opts());
    if (a.sq > 0.9) sawSquash = true;
  }
  assert.ok(sawSquash);
  a.hold = 99;
  run(a, 1);
  assert.equal(a.sq, 0);
});

test('roll: avanza por el suelo (yo = 0) y gira a la vez que avanza', () => {
  const a = makeAgent('roll', 100, 500, 0, 0.1);
  a.wait = 0;
  a.needTarget = true;
  const x0 = a.x;
  const r0 = a.rot;
  a.needTarget = false;
  a.tx = 480;
  run(a, 2);
  assert.ok(a.x > x0 + 50, 'avanzó');
  assert.ok(a.rot > r0 + 90, 'giró');
  assert.equal(a.yo, 0);
  // gira lo que avanza: dx / radio en grados
  const expected = ((a.x - x0) / 48) * (180 / Math.PI);
  assert.ok(Math.abs(a.rot - r0 - expected) < 1, `giro ${a.rot - r0} vs ${expected}`);
});

test('float: se mantiene sobre la letra, a veces baja en picado y avisa al tocar', () => {
  const a = makeAgent('float', 100, 500, -146, 0.3);
  const lands = [];
  let minYo = Infinity;
  let maxYo = 0;
  const o = opts({ onLand: (x) => lands.push(x) });
  for (let t = 0; t < 30; t += 1 / 60) {
    stepAgent(a, 1 / 60, t, o);
    minYo = Math.min(minYo, a.yo);
    maxYo = Math.max(maxYo, a.yo);
    assert.ok(a.x >= 100 - 1 && a.x <= 500 + 1);
  }
  assert.ok(lands.length >= 2, `picados: ${lands.length}`);
  assert.ok(minYo < 10, `punto más bajo ${minYo}`);
  assert.ok(maxYo > 55 && maxYo < 100, `punto más alto ${maxYo}`);
});

test('swim: nada de un extremo a otro en ondas, siempre por encima de la letra', () => {
  const a = makeAgent('swim', 100, 500, -146, 0.3);
  const dirs = new Set();
  for (let t = 0; t < 20; t += 1 / 60) {
    stepAgent(a, 1 / 60, t, opts());
    dirs.add(a.dir);
    assert.ok(a.x >= 100 && a.x <= 500);
    assert.ok(a.yo > 40 && a.yo < 100, `yo ${a.yo}`);
  }
  assert.equal(dirs.size, 2, 'da la vuelta en los extremos');
});

test('un clic hace saltar y voltear; mientras habla se queda quieto', () => {
  const a = makeAgent('walk', 100, 400, -146, 0.2);
  a.wait = 5;
  pokeAgent(a, 1);
  assert.ok(a.vy > 400, 'impulso de salto');
  assert.equal(Math.abs(a.spin), 360);
  assert.ok(a.hold > 2);
  const x0 = a.x;
  run(a, 2);
  assert.equal(a.x, x0, 'no se desplaza mientras habla');
  assert.equal(a.spin, 0, 'la voltereta termina');
  const f = makeAgent('float', 100, 400, -146, 0.2);
  const y0 = f.yo;
  pokeAgent(f, 1);
  assert.ok(f.yo > y0);
});

test('el puntero cerca asusta a uno que está en el suelo y lo aleja de él', () => {
  const a = makeAgent('walk', 100, 500, -146, 0.2);
  a.wait = 10;
  a.x = 300;
  const x0 = a.x;
  let landed = 0;
  const o = opts({ threat: { x: 330, y: -146 - 40 }, onLand: () => landed++ });
  run(a, 1.2, o);
  assert.ok(a.x < x0, 'huyó hacia la izquierda');
  assert.ok(landed >= 1);
});

test('stepAgent tolera dt raro y no produce NaN', () => {
  for (const mode of ['walk', 'roll', 'float', 'swim']) {
    const a = makeAgent(mode, 100, 400, 0, 0.5);
    for (const dt of [NaN, -1, 0, 10, 0.016]) stepAgent(a, dt, 1, opts());
    for (const v of [a.x, a.yo, a.vy, a.rot, a.sq, a.spin]) assert.ok(Number.isFinite(v), `${mode} ${v}`);
  }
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
