// Prueba de carga de `api/*` (spec 009, C5). Se ejecuta con k6, nunca contra producción.
//
//   k6 run -e TARGET_URL=https://codice-oauth-git-develop-suarezcaceres-projects.vercel.app \
//          --summary-export=load-summary.json scripts/load/api-load.js
//
// Escenarios (≈ 2 000 peticiones en 2 minutos):
//  (a) cacheable: hasta 20 usuarios virtuales piden siempre las mismas 3 URLs de /api/skills-sh,
//      así la caché del CDN de Vercel debe absorber casi todo y skills.sh (un tercero) apenas recibe tráfico.
//  (b) rechazos: peticiones que la propia función resuelve sin salir a nadie (origen ajeno, parámetros
//      inválidos, método no permitido). Ninguna llega a github.com: /api/github-oauth corta por origen
//      antes de hablar con GitHub.
import http from 'k6/http';
import { check, sleep } from 'k6';
import exec from 'k6/execution';
import { Rate } from 'k6/metrics';
import { FOREIGN_ORIGIN, isAllowedLoadTarget } from '../lib/deploy-checks.mjs';

const TARGET_URL = String(__ENV.TARGET_URL || '').replace(/\/+$/, '');

const cacheHit = new Rate('cache_hit');
const serverErrors = new Rate('server_errors');
const unexpectedStatus = new Rate('unexpected_status');

const CACHEABLE_PATHS = [
  '/api/skills-sh?mode=list&view=all-time&page=0',
  '/api/skills-sh?mode=list&view=trending&page=0',
  '/api/skills-sh?mode=search&q=react&limit=20',
];

export const options = {
  scenarios: {
    cacheable: {
      executor: 'ramping-vus',
      exec: 'cacheable',
      startVUs: 0,
      stages: [
        { duration: '30s', target: 20 },
        { duration: '60s', target: 20 },
        { duration: '30s', target: 0 },
      ],
      gracefulRampDown: '10s',
    },
    rejections: {
      executor: 'constant-arrival-rate',
      exec: 'rejections',
      rate: 5,
      timeUnit: '1s',
      duration: '2m',
      preAllocatedVUs: 5,
      maxVUs: 10,
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<1000'],
    server_errors: ['rate<0.01'],
    'cache_hit{scenario:cacheable}': ['rate>=0.8'],
    unexpected_status: ['rate<0.01'],
  },
};

export function setup() {
  if (!TARGET_URL) {
    exec.test.abort('Falta TARGET_URL (-e TARGET_URL=https://...).');
  }
  if (!isAllowedLoadTarget(TARGET_URL)) {
    exec.test.abort(`Rechazado: ${TARGET_URL} no es localhost ni el alias de rama de una preview (codice-oauth-git-<rama>-…, nunca main).`);
  }
  return { origin: TARGET_URL };
}

function record(res, expected) {
  serverErrors.add(res.status >= 500);
  unexpectedStatus.add(res.status !== expected);
}

export function cacheable(data) {
  const path = CACHEABLE_PATHS[exec.vu.iterationInScenario % CACHEABLE_PATHS.length];
  const res = http.get(`${data.origin}${path}`, { headers: { Origin: data.origin }, tags: { name: 'skills-sh cacheable' } });
  const cacheState = String(res.headers['X-Vercel-Cache'] || res.headers['x-vercel-cache'] || '').toUpperCase();
  cacheHit.add(cacheState === 'HIT' || cacheState === 'STALE');
  record(res, 200);
  check(res, { 'skills-sh 200': (r) => r.status === 200 });
  sleep(1);
}

const REJECTIONS = [
  {
    name: 'skills-sh origen ajeno',
    expected: 403,
    send: (o) => http.get(`${o}/api/skills-sh?mode=list&view=all-time&page=0`, { headers: { Origin: FOREIGN_ORIGIN }, tags: { name: 'skills-sh origen ajeno' } }),
  },
  {
    name: 'skills-sh modo inválido',
    expected: 400,
    send: (o) => http.get(`${o}/api/skills-sh?mode=nada`, { headers: { Origin: o }, tags: { name: 'skills-sh modo inválido' } }),
  },
  {
    name: 'skills-sh método no permitido',
    expected: 405,
    send: (o) => http.post(`${o}/api/skills-sh?mode=list`, null, { headers: { Origin: o }, tags: { name: 'skills-sh POST' } }),
  },
  {
    name: 'oauth preflight ajeno',
    expected: 403,
    send: (o) =>
      http.options(`${o}/api/github-oauth`, null, {
        headers: { Origin: FOREIGN_ORIGIN, 'Access-Control-Request-Method': 'POST' },
        tags: { name: 'oauth preflight ajeno' },
      }),
  },
  {
    name: 'oauth POST ajeno',
    expected: 403,
    send: (o) =>
      http.post(`${o}/api/github-oauth`, '{}', {
        headers: { Origin: FOREIGN_ORIGIN, 'Content-Type': 'application/json' },
        tags: { name: 'oauth POST ajeno' },
      }),
  },
];

export function rejections(data) {
  const item = REJECTIONS[exec.scenario.iterationInTest % REJECTIONS.length];
  const res = item.send(data.origin);
  record(res, item.expected);
  check(res, { [`${item.name} → ${item.expected}`]: (r) => r.status === item.expected });
}
