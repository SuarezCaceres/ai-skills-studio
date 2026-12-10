/**
 * Accesibilidad automática con axe-core (spec 009, C7).
 *
 * Recorre la portada y los módulos Catálogo, Componentes, Páginas y Códice (clases) a 1440 y 390 px y
 * falla ante violaciones `serious` o `critical` NUEVAS respecto de la línea base versionada en
 * `scripts/fixtures/a11y-baseline.json`. Las violaciones ya conocidas no hacen fallar, pero se listan.
 * Una entrada de la línea base que ya no aparece se avisa para poder quitarla.
 *
 * La app no tiene rutas por URL: se entra a cada módulo a 1440 px por la navegación y, sin recargar,
 * se reduce la ventana a 390 px para auditar la misma vista en móvil.
 *
 * Uso:  node scripts/test-a11y-axe.mjs
 *       node scripts/test-a11y-axe.mjs --actualizar-linea-base   (reescribe la línea base; revisar el diff)
 */
import { build, preview } from 'vite';
import { chromium } from 'playwright';
import { AxeBuilder } from '@axe-core/playwright';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { enterApp } from './lib/enter-app.mjs';
import { TEST_CATALOG_REPO, TEST_CLIENT_ID, TEST_OAUTH_URL, installFakeGithub } from './lib/github-fixture.mjs';
import { getFreePort } from './lib/free-port.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = await getFreePort();
const OUT_DIR = join(tmpdir(), 'ai-skills-studio-a11y-e2e');
const BASELINE_PATH = resolve(ROOT, 'scripts', 'fixtures', 'a11y-baseline.json');
const UPDATE_BASELINE = process.argv.includes('--actualizar-linea-base');
const BLOCKING_IMPACTS = new Set(['serious', 'critical']);
const WIDTHS = [
  { name: '1440', width: 1440, height: 900 },
  { name: '390', width: 390, height: 844 },
];
const VIEWS = [
  { id: 'portada', label: null, heading: null },
  { id: 'catalogo', label: 'Catálogo', heading: '#catalog-page-heading' },
  { id: 'componentes', label: 'Componentes', heading: '#components-heading' },
  { id: 'paginas', label: 'Páginas', heading: '#pages-heading' },
  { id: 'clases', label: 'Códice', heading: '#lessons-heading' },
];

/** Clave estable de una violación: vista, ancho, regla y selector del nodo. */
const keyOf = (v) => `${v.view}@${v.width} · ${v.rule} · ${v.target}`;

async function openView(page, origin, view) {
  await page.setViewportSize({ width: WIDTHS[0].width, height: WIDTHS[0].height });
  await page.goto(`${origin}/`, { waitUntil: 'domcontentloaded' });
  await page.locator('footer a', { hasText: 'Skills del equipo' }).first().waitFor({ state: 'attached', timeout: 30000 });
  if (!view.label) {
    await page.locator('main').first().waitFor({ timeout: 30000 });
    return;
  }
  await enterApp(page);
  const link = page
    .locator('nav[aria-label="Módulos del estudio"] a')
    .filter({ hasText: new RegExp(String.raw`^\s*${view.label}`) })
    .first();
  await link.waitFor({ state: 'visible', timeout: 30000 });
  await link.click();
  await page.locator(view.heading).waitFor({ timeout: 30000 });
}

async function audit(page, view, width) {
  // Deja terminar las entradas animadas para no auditar estados intermedios.
  await page.waitForTimeout(800);
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const found = [];
  for (const v of violations) {
    if (!BLOCKING_IMPACTS.has(v.impact)) continue;
    for (const node of v.nodes) {
      found.push({ view: view.id, width: width.name, rule: v.id, impact: v.impact, target: node.target.join(' '), help: v.help });
    }
  }
  return found;
}

async function main() {
  rmSync(OUT_DIR, { recursive: true, force: true });
  process.env.VITE_CATALOG_REPO = TEST_CATALOG_REPO;
  process.env.VITE_GITHUB_CLIENT_ID = TEST_CLIENT_ID;
  process.env.VITE_GITHUB_OAUTH_URL = TEST_OAUTH_URL;
  console.log('Compilando la app con catálogo y OAuth de prueba...');
  await build({ root: ROOT, logLevel: 'error', build: { outDir: OUT_DIR, emptyOutDir: true } });

  const server = await preview({ root: ROOT, build: { outDir: OUT_DIR }, preview: { port: PORT, host: '127.0.0.1', strictPort: true } });
  const origin = `http://127.0.0.1:${PORT}`;
  const browser = await chromium.launch({ headless: true });
  const all = [];
  let failedViews = 0;

  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    await installFakeGithub(context);
    // Nada sale a YouTube real: los iframes y miniaturas se cortan.
    await context.route(/^https:\/\/([a-z0-9-]+\.)*(youtube(-nocookie)?\.com|ytimg\.com)\//, (route) => route.abort('blockedbyclient'));
    const page = await context.newPage();

    for (const view of VIEWS) {
      try {
        await openView(page, origin, view);
        for (const width of WIDTHS) {
          await page.setViewportSize({ width: width.width, height: width.height });
          const found = await audit(page, view, width);
          all.push(...found);
          console.log(`  ${found.length === 0 ? 'ok ' : '•  '} ${view.id} @ ${width.name}: ${found.length} violaciones serious/critical`);
        }
      } catch (err) {
        failedViews++;
        console.log(`  FAIL ${view.id}: no se pudo abrir la vista (${err.message.split('\n')[0]})`);
      }
    }
  } finally {
    await browser.close();
    await new Promise((r) => server.httpServer.close(r));
    rmSync(OUT_DIR, { recursive: true, force: true });
  }

  const currentKeys = [...new Set(all.map(keyOf))].sort();
  if (UPDATE_BASELINE) {
    const doc = {
      _instrucciones:
        'Línea base de accesibilidad (spec 009, C7). Violaciones serious/critical conocidas que no hacen fallar test-a11y-axe.mjs. Se regenera con --actualizar-linea-base; cada entrada debe tener una tarea en docs/TASKS.md.',
      generada: new Date().toISOString().slice(0, 10),
      violaciones: currentKeys,
    };
    writeFileSync(BASELINE_PATH, `${JSON.stringify(doc, null, 2)}\n`);
    console.log(`\nLínea base reescrita con ${currentKeys.length} entradas en scripts/fixtures/a11y-baseline.json`);
    process.exit(failedViews ? 1 : 0);
  }

  const baseline = new Set(JSON.parse(readFileSync(BASELINE_PATH, 'utf8')).violaciones);
  const fresh = all.filter((v) => !baseline.has(keyOf(v)));
  const known = currentKeys.filter((k) => baseline.has(k));
  const fixed = [...baseline].filter((k) => !currentKeys.includes(k));

  if (known.length) console.log(`\n${known.length} violaciones conocidas (línea base), no bloquean.`);
  if (fixed.length) {
    console.log(`\n⚠ ${fixed.length} entradas de la línea base ya no aparecen; quítalas con --actualizar-linea-base:`);
    for (const k of fixed) console.log(`   - ${k}`);
  }
  if (fresh.length) {
    console.log(`\n✘ ${fresh.length} violaciones serious/critical NUEVAS:`);
    for (const v of fresh) console.log(`   - [${v.impact}] ${keyOf(v)} — ${v.help}`);
  }
  const ok = fresh.length === 0 && failedViews === 0;
  console.log(`\n${ok ? '✔ Accesibilidad sin regresiones' : '✘ Accesibilidad con regresiones'} (${VIEWS.length} vistas × ${WIDTHS.length} anchos)`);
  process.exit(ok ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
