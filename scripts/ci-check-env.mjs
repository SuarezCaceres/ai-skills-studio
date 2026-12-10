#!/usr/bin/env node
// Guardián del CI (spec 009, C2): antes de construir comprueba que no hay
// archivos `.env*` ni variables `VITE_*` en el entorno. Si las hubiera, Vite las
// incrustaría en el bundle y las suites podrían acabar hablando con GitHub real
// (docs/rules/testing.md, «Lecciones aprendidas»). Las suites fijan sus propios
// valores de simulador al arrancar; aquí solo se mira el entorno heredado.
//
// Uso:  node scripts/ci-check-env.mjs      → exit 1 si encuentra algo
import { existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ENV_FILES = ['.env', '.env.local', '.env.production', '.env.production.local'];

/**
 * Devuelve la lista de fugas encontradas (vacía si el entorno está limpio).
 * Nunca incluye el valor de una variable, solo su nombre.
 * @param {Record<string, string | undefined>} env
 * @param {(file: string) => boolean} fileExists
 */
export function findEnvLeaks(env, fileExists) {
  const leaks = [];
  for (const file of ENV_FILES) {
    if (fileExists(file)) leaks.push(`archivo ${file}`);
  }
  for (const key of Object.keys(env).sort()) {
    if (key.startsWith('VITE_') && env[key] !== undefined && env[key] !== '') {
      leaks.push(`variable ${key}`);
    }
  }
  return leaks;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const leaks = findEnvLeaks(process.env, (file) => existsSync(resolve(root, file)));
  if (leaks.length > 0) {
    console.error('✘ El entorno del CI no está limpio:');
    for (const leak of leaks) console.error(`  - ${leak}`);
    console.error('  Las pruebas no pueden depender de credenciales ni de orígenes reales.');
    process.exit(1);
  }
  console.log('✔ Entorno limpio: sin archivos .env ni variables VITE_*');
}
