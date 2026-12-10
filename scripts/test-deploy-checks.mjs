// Pruebas unitarias en Node de la spec 009: guardián del entorno del CI y
// comprobaciones puras que comparten el smoke y la prueba de carga.
// Uso: node scripts/test-deploy-checks.mjs
import assert from 'node:assert/strict';
import { findEnvLeaks, ENV_FILES } from './ci-check-env.mjs';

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

console.log(`\n${passed} pruebas correctas, ${failed} fallidas`);
process.exit(failed ? 1 : 0);
