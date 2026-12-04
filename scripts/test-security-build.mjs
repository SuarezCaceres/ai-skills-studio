// Pruebas de endurecimiento del build y del servidor de desarrollo.
// Uso: node scripts/test-security-build.mjs   (puerto libre dinámico; sin red externa)
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import { resolveConfig } from 'vite';
import { getFreePort } from './lib/free-port.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = await getFreePort();
const tmp = mkdtempSync(join(tmpdir(), 'codice-sec-build-'));
const OUT = join(tmp, 'dist');
let failed = 0;
const check = (name, ok, extra = '') => {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ` ${extra}`}`);
  if (!ok) failed++;
};

function walkHtml(dir, acc = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walkHtml(p, acc);
    else if (/\.html?$/i.test(e.name)) acc.push(p);
  }
  return acc;
}

// Petición con ruta cruda (sin normalizar `..` ni `%2e`).
function rawGet(path) {
  return new Promise((ok, ko) => {
    const req = http.request({ host: '127.0.0.1', port: PORT, path, method: 'GET' }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => ok({ status: res.statusCode, body: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error', ko);
    req.end();
  });
}

let dev;
try {
  console.log('Build a directorio temporal');
  const b = spawnSync('npx', ['vite', 'build', '--outDir', OUT, '--emptyOutDir'], {
    cwd: ROOT, encoding: 'utf8', shell: true,
  });
  check('vite build termina bien', b.status === 0, (b.stderr || b.stdout || '').slice(-400));
  check('dist/index.html existe', existsSync(join(OUT, 'index.html')));
  check('el kit estático sigue en dist/assets', existsSync(join(OUT, 'assets', 'system.js')) && existsSync(join(OUT, 'assets', 'system.css')));
  const htmls = existsSync(join(OUT, 'assets')) ? walkHtml(join(OUT, 'assets')) : ['(sin assets)'];
  check('ningún HTML en dist/assets', htmls.length === 0, htmls.slice(0, 5).join(', '));
  for (const n of ['make-posters.html', 'make-fallbacks.html', 'make-still.html']) {
    check(`${n} fuera de la salida`, !htmls.some((h) => h.endsWith(n)));
  }
  const idx = readFileSync(join(OUT, 'index.html'), 'utf8');
  check('index.html conserva la CSP', /Content-Security-Policy/.test(idx) && !idx.includes('__CSP_CONNECT_SRC__'));

  console.log('Configuración');
  const cfg = await resolveConfig({ root: ROOT, logLevel: 'silent' }, 'serve');
  check('server.host ya no es true', cfg.server.host !== true && cfg.server.host !== '0.0.0.0', String(cfg.server.host));
  check('server envía frame-ancestors', /frame-ancestors 'none'/.test(String(cfg.server.headers?.['Content-Security-Policy'])));
  const vercel = JSON.parse(readFileSync(join(ROOT, 'vercel.json'), 'utf8'));
  const hdrs = vercel.headers.flatMap((h) => h.headers);
  check('vercel.json: X-Frame-Options DENY', hdrs.some((h) => h.key === 'X-Frame-Options' && h.value === 'DENY'));
  check('vercel.json: CSP frame-ancestors', hdrs.some((h) => h.key === 'Content-Security-Policy' && /frame-ancestors 'none'/.test(h.value)));

  console.log('Servidor de desarrollo');
  dev = spawn('npx', ['vite', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], {
    cwd: ROOT, shell: true, stdio: 'ignore',
  });
  let up = false;
  for (let i = 0; i < 60 && !up; i++) {
    try { await rawGet('/'); up = true; } catch { await new Promise((r) => setTimeout(r, 500)); }
  }
  check('servidor de desarrollo arranca', up);
  if (up) {
    const ok = await rawGet('/assets/system.css');
    check('asset legítimo se sirve', ok.status === 200 && ok.body.length > 100, String(ok.status));
    const secret = readFileSync(join(ROOT, 'package.json'), 'utf8').slice(0, 20);
    for (const p of [
      '/assets/../../package.json',
      '/assets/%2e%2e/%2e%2e/package.json',
      '/assets/%2E%2E%2F%2E%2E%2Fpackage.json',
      '/assets/..%2f..%2fpackage.json',
      '/assets/..%5c..%5cpackage.json',
      '/assets/%00',
      '/assets/%zz',
    ]) {
      const r = await rawGet(p);
      check(`rechaza ${p}`, !r.body.includes(secret) && r.status !== 200 || (r.status === 200 && !r.body.includes('"name"')), `status ${r.status}`);
    }
  }
} finally {
  if (dev) {
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(dev.pid), '/T', '/F']);
    else dev.kill('SIGTERM');
  }
  rmSync(tmp, { recursive: true, force: true });
}
console.log(failed ? `\n${failed} comprobaciones fallidas` : '\nTodo en orden');
process.exit(failed ? 1 : 0);
