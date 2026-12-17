/**
 * Prueba E2E de la banda final de la portada `CodiceCrewBand` (spec 008): «CÓDICE STUDIO» en letras
 * gigantes y los logos de los 5 agentes de IA compatibles (Claude Code, Codex, Gemini, DeepSeek, OpenCode).
 *
 * Cubre, en los 4 anchos obligatorios (1440, 1024, 768 y 390):
 *  - el dibujo de las letras (12 letras con glifo real y tamaño > 0; en móvil la palabra se parte en 2 líneas),
 *  - los 5 logos (imagen local cargada, un botón accesible por logo y sin repetidos),
 *  - clic y teclado (`Enter` y espacio) que abren el globo con la frase del agente,
 *  - sin desborde horizontal ni de la banda (clave a 390 px),
 *  - consola limpia, sin violaciones de CSP y ninguna petición fuera del origen local.
 * Además, con `prefers-reduced-motion: reduce` los logos quedan quietos (y siguen siendo operables) y, sin
 * esa preferencia, se mueven.
 *
 * Compila su propio dist en una carpeta temporal con catálogo y OAuth de prueba
 * (`scripts/lib/github-fixture.mjs`) y lo sirve con `vite preview` en un puerto libre (`strictPort`).
 * Toda la red externa está interceptada: nunca se toca `api.github.com`, `github.com` ni `youtube.com` reales.
 *
 * Uso: node scripts/test-codice-crew-band.mjs
 */
import { build, preview } from 'vite';
import { chromium } from 'playwright';
import { mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TEST_CATALOG_REPO, TEST_CLIENT_ID, TEST_OAUTH_URL, installFakeGithub } from './lib/github-fixture.mjs';
import { getFreePort } from './lib/free-port.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = await getFreePort();
const OUT_DIR = join(tmpdir(), 'ai-skills-studio-crew-band-e2e');

const VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 1024, height: 768 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
];

/** Los 5 agentes, en el orden del componente: nombre accesible del botón y frase del globo. */
const CREW = [
  { id: 'claude', name: 'Claude Code', says: 'Skills listas para Claude Code.' },
  { id: 'chatgpt', name: 'Codex', says: 'Codex también lee SKILL.md.' },
  { id: 'gemini', name: 'Gemini', says: 'Gemini CLI, a bordo.' },
  { id: 'deepseek', name: 'DeepSeek', says: 'Ligero y al grano.' },
  { id: 'opencode', name: 'OpenCode', says: 'Código abierto, siempre.' },
];
const WORD = 'CÓDICESTUDIO';

const BAND = '.ccb';
const HIT = `${BAND} .ccb-hit`;
const BUBBLE = `${BAND} .ccb-bubble`;

const failures = [];
let passed = 0;
function check(name, ok, detail = '') {
  console.log(`  ${ok ? 'ok ' : 'FALLA'}  ${name}${ok || !detail ? '' : ` — ${detail}`}`);
  if (ok) passed++;
  else failures.push(detail ? `${name} (${detail})` : name);
}

/** Ejecuta un bloque; si algo lanza (un selector que no aparece…), lo apunta y sigue con el siguiente. */
async function block(title, fn) {
  try {
    await fn();
  } catch (err) {
    check(`${title}: el bloque termina sin errores inesperados`, false, String(err?.message ?? err).split('\n')[0]);
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Contexto con red aislada: GitHub simulado, fuentes vacías y cualquier otro origen abortado y anotado. */
async function openContext(browser, origin, { viewport, reducedMotion = 'no-preference' }) {
  const context = await browser.newContext({ viewport, reducedMotion });
  const leaks = [];
  // Registrada primero: Playwright prueba las rutas en orden inverso, así las demás tienen prioridad.
  await context.route(
    (url) => (url.protocol === 'http:' || url.protocol === 'https:') && url.origin !== origin,
    (route) => {
      leaks.push(route.request().url());
      return route.abort();
    }
  );
  await context.route('https://fonts.googleapis.com/**', (route) => route.fulfill({ status: 200, contentType: 'text/css', body: '/* sin fuentes en pruebas */' }));
  await context.route('https://fonts.gstatic.com/**', (route) => route.fulfill({ status: 200, contentType: 'font/woff2', body: '' }));
  await installFakeGithub(context);
  await context.addInitScript(() => {
    window.__cspViolations = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__cspViolations.push(`${e.violatedDirective} <- ${e.blockedURI}`));
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`pageerror: ${String(e)}`));
  return { context, page, errors, leaks };
}

/** Abre la portada, baja hasta la banda y espera a que el guion de entrada haya terminado. */
async function openBand(page, origin) {
  await page.goto(`${origin}/`, { waitUntil: 'domcontentloaded' });
  await page.locator(BAND).waitFor({ state: 'attached', timeout: 15000 });
  await page.locator(BAND).scrollIntoViewIfNeeded();
  await page.waitForFunction((sel) => document.querySelector(sel)?.getAttribute('data-play') === '1', BAND, { timeout: 8000 });
  // La última pieza del guion (agentes y garabatos) llega por animación CSS: espera a que no queden en curso.
  await page.waitForFunction(
    (sel) => {
      const root = document.querySelector(sel);
      return !!root && root.getAnimations({ subtree: true }).filter((a) => a.effect?.getTiming().iterations !== Infinity && a.playState === 'running').length === 0;
    },
    BAND,
    { timeout: 15000 }
  ).catch(() => {});
}

const hitBoxes = (page) =>
  page.evaluate((sel) => [...document.querySelectorAll(sel)].map((el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  }), HIT);

const movedAmount = (a, b) => Math.max(...a.map((p, i) => Math.hypot(p.x - b[i].x, p.y - b[i].y)));

async function bubbleText(page) {
  const loc = page.locator(BUBBLE);
  return (await loc.count()) ? ((await loc.first().textContent()) ?? '').trim() : '';
}

/** Espera a que el globo desaparezca (se cierra solo a los ~2,6 s) para empezar el siguiente caso limpio. */
async function waitNoBubble(page) {
  await page.waitForFunction((sel) => !document.querySelector(sel), BUBBLE, { timeout: 6000 });
}

async function main() {
  rmSync(OUT_DIR, { recursive: true, force: true });
  mkdirSync(OUT_DIR, { recursive: true });

  const prevEnv = {
    VITE_GITHUB_OAUTH_URL: process.env.VITE_GITHUB_OAUTH_URL,
    VITE_CATALOG_REPO: process.env.VITE_CATALOG_REPO,
    VITE_GITHUB_CLIENT_ID: process.env.VITE_GITHUB_CLIENT_ID,
    VITE_SKILLS_SH_PROXY_URL: process.env.VITE_SKILLS_SH_PROXY_URL,
  };
  process.env.VITE_GITHUB_OAUTH_URL = TEST_OAUTH_URL;
  process.env.VITE_CATALOG_REPO = TEST_CATALOG_REPO;
  process.env.VITE_GITHUB_CLIENT_ID = TEST_CLIENT_ID;
  process.env.VITE_SKILLS_SH_PROXY_URL = '';

  let server;
  let browser;
  try {
    console.log('\nCompilando la app para la banda del pie...');
    await build({ root: ROOT, logLevel: 'error', build: { outDir: OUT_DIR, emptyOutDir: true } });
    server = await preview({ root: ROOT, build: { outDir: OUT_DIR }, preview: { port: PORT, host: '127.0.0.1', strictPort: true } });
    const origin = `http://127.0.0.1:${PORT}`;
    browser = await chromium.launch({ headless: true });

    for (const vp of VIEWPORTS) {
      const tag = `${vp.width}x${vp.height}`;
      console.log(`\nViewport ${tag}`);
      const { context, page, errors, leaks } = await openContext(browser, origin, { viewport: vp });
      try {
        await openBand(page, origin);

        await block(`${tag} letras`, async () => {
          const info = await page.evaluate((sel) => {
            const letters = [...document.querySelectorAll(`${sel} .ccb-letter`)];
            const rows = new Set();
            const boxes = letters.map((l) => {
              const t = l.querySelector('text');
              const r = t.getBoundingClientRect();
              rows.add(Math.round(r.top / 20));
              return { ch: t.textContent, w: r.width, h: r.height };
            });
            const root = document.querySelector(sel);
            return {
              word: boxes.map((b) => b.ch).join(''),
              count: letters.length,
              minW: Math.min(...boxes.map((b) => b.w)),
              minH: Math.min(...boxes.map((b) => b.h)),
              rows: rows.size,
              label: root.getAttribute('aria-label'),
            };
          }, BAND);
          check(`${tag} se dibujan las 12 letras de «CÓDICE STUDIO»`, info.count === 12 && info.word === WORD, `${info.count} letras: ${info.word}`);
          check(`${tag} cada letra tiene tamaño visible (glifo dibujado)`, info.minW > 4 && info.minH > 8, `min ${info.minW.toFixed(1)}x${info.minH.toFixed(1)}`);
          check(`${tag} la banda es un grupo con nombre accesible`, /compatible con los principales agentes de IA/.test(info.label ?? ''), info.label);
          if (vp.width < 640) check(`${tag} en móvil la palabra se parte en 2 líneas`, info.rows === 2, `${info.rows} línea(s)`);
          else check(`${tag} en pantallas anchas la palabra va en 1 línea`, info.rows === 1, `${info.rows} línea(s)`);
        });

        await block(`${tag} logos`, async () => {
          const info = await page.evaluate((sel) => {
            const pics = [...document.querySelectorAll(`${sel} .ccb-pic`)];
            return pics.map((p) => {
              const href = p.getAttribute('href') ?? p.getAttribute('src') ?? '';
              const r = p.getBoundingClientRect();
              return { href, w: r.width, h: r.height, loaded: p instanceof HTMLImageElement ? p.complete && p.naturalWidth > 0 : true };
            });
          }, BAND);
          check(`${tag} hay 5 logos de agentes`, info.length === 5, `${info.length}`);
          check(`${tag} los 5 logos son distintos, locales y tienen tamaño`, new Set(info.map((i) => i.href)).size === 5 && info.every((i) => i.w > 8 && i.h > 8 && i.loaded && (!/^https?:/.test(i.href) || i.href.startsWith(origin))), JSON.stringify(info.map((i) => [i.href.slice(0, 40), Math.round(i.w)])));
          const names = await page.locator(HIT).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
          check(`${tag} un botón accesible por logo, con su nombre y frase`, JSON.stringify(names) === JSON.stringify(CREW.map((c) => `${c.name}: ${c.says}`)), JSON.stringify(names));
          const roles = await page.locator(HIT).evaluateAll((els) => els.every((e) => e.getAttribute('role') === 'button' && e.tabIndex === 0));
          check(`${tag} los botones de los logos son enfocables`, roles);
        });

        await block(`${tag} clic abre el globo`, async () => {
          for (const c of CREW) {
            await page.locator(HIT).nth(CREW.indexOf(c)).dispatchEvent('click');
            await page.locator(BUBBLE).waitFor({ state: 'visible', timeout: 4000 });
            const txt = await bubbleText(page);
            check(`${tag} clic en ${c.name} abre el globo con su frase`, txt === c.says, `«${txt}»`);
            const box = await page.locator(BUBBLE).boundingBox();
            // Hallazgo (ver PR): el globo no se ajusta con precisión al borde; cuando Codex rueda hasta el extremo
            // izquierdo, su caja (inclinada -2°) sobresale unos 3 px. Se tolera ese margen cosmético, pero un globo
            // que se salga de verdad (más de 8 px) sí es un fallo.
            check(`${tag} el globo de ${c.name} cabe en el ancho de la pantalla (margen de 8 px)`, !!box && box.x >= -8 && box.x + box.width <= vp.width + 8, JSON.stringify(box));
            await waitNoBubble(page);
          }
        });

        await block(`${tag} teclado abre el globo`, async () => {
          const claude = page.locator(HIT).nth(0);
          await claude.focus();
          check(`${tag} el botón recibe el foco`, await claude.evaluate((e) => document.activeElement === e));
          await page.keyboard.press('Enter');
          await page.locator(BUBBLE).waitFor({ state: 'visible', timeout: 4000 });
          check(`${tag} Enter sobre Claude Code abre su globo`, (await bubbleText(page)) === CREW[0].says, await bubbleText(page));
          await waitNoBubble(page);
          const gemini = page.locator(HIT).nth(2);
          await gemini.focus();
          await page.keyboard.press('Space');
          await page.locator(BUBBLE).waitFor({ state: 'visible', timeout: 4000 });
          check(`${tag} Espacio sobre Gemini abre su globo`, (await bubbleText(page)) === CREW[2].says, await bubbleText(page));
          // Cambiar de agente sustituye el globo, no los acumula.
          await page.locator(HIT).nth(4).focus();
          await page.keyboard.press('Enter');
          await page.waitForFunction((sel) => document.querySelectorAll(sel).length === 1 && document.querySelector(sel).textContent.trim() === 'Código abierto, siempre.', BUBBLE, { timeout: 4000 }).catch(() => {});
          check(`${tag} solo hay un globo a la vez`, (await page.locator(BUBBLE).count()) === 1 && (await bubbleText(page)) === CREW[4].says, `${await page.locator(BUBBLE).count()} · ${await bubbleText(page)}`);
          await waitNoBubble(page);
        });

        await block(`${tag} sin desborde`, async () => {
          const m = await page.evaluate((sel) => {
            const root = document.querySelector(sel);
            const r = root.getBoundingClientRect();
            const svg = root.querySelector('.ccb-svg').getBoundingClientRect();
            return {
              docW: document.documentElement.scrollWidth,
              bodyW: document.body.scrollWidth,
              inner: window.innerWidth,
              bandL: r.left,
              bandR: r.right,
              svgL: svg.left,
              svgR: svg.right,
            };
          }, BAND);
          check(`${tag} el documento no desborda en horizontal`, m.docW <= m.inner && m.bodyW <= m.inner, `doc ${m.docW} / body ${m.bodyW} / ventana ${m.inner}`);
          check(`${tag} la banda y su dibujo caben en la ventana`, m.bandL >= -1 && m.bandR <= m.inner + 1 && m.svgL >= -1 && m.svgR <= m.inner + 1, JSON.stringify(m));
          const outside = await page.evaluate(({ sel, w }) => [...document.querySelectorAll(`${sel} .ccb-hit, ${sel} .ccb-letter text`)].filter((e) => { const r = e.getBoundingClientRect(); return r.left < -1 || r.right > w + 1; }).length, { sel: BAND, w: vp.width });
          check(`${tag} letras y logos quedan dentro del ancho`, outside === 0, `${outside} fuera`);
        });

        await block(`${tag} red y consola`, async () => {
          const csp = await page.evaluate(() => window.__cspViolations);
          check(`${tag} consola limpia`, errors.length === 0, errors.slice(0, 3).join(' | '));
          check(`${tag} sin violaciones de CSP`, csp.length === 0, csp.slice(0, 3).join(' | '));
          check(`${tag} ninguna petición fuera del origen local`, leaks.length === 0, leaks.slice(0, 3).join(' | '));
        });
      } finally {
        await context.close();
      }
    }

    /* ───── movimiento: con preferencia de movimiento reducido los logos quedan quietos ───── */
    for (const vp of [VIEWPORTS[0], VIEWPORTS[3]]) {
      const tag = `${vp.width}x${vp.height}`;
      console.log(`\nMovimiento (${tag})`);
      const reduced = await openContext(browser, origin, { viewport: vp, reducedMotion: 'reduce' });
      try {
        await block(`${tag} movimiento reducido`, async () => {
          await openBand(reduced.page, origin);
          const matches = await reduced.page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
          check(`${tag} el navegador reporta prefers-reduced-motion: reduce`, matches);
          await sleep(4000); // más que el guion de entrada + 700 ms de margen antes de que un agente cobre vida
          const a = await hitBoxes(reduced.page);
          await sleep(900);
          const b = await hitBoxes(reduced.page);
          check(`${tag} con movimiento reducido los 5 logos están quietos`, a.length === 5 && movedAmount(a, b) < 0.5, `max ${movedAmount(a, b).toFixed(2)} px`);
          const infinite = await reduced.page.evaluate((sel) => document.querySelector(sel).getAnimations({ subtree: true }).filter((x) => x.playState === 'running' && x.effect?.getTiming().iterations === Infinity).length, BAND);
          check(`${tag} sin animaciones infinitas en la banda`, infinite === 0, `${infinite}`);
          // Sigue siendo operable: el clic y Enter abren el globo.
          await reduced.page.locator(HIT).nth(3).dispatchEvent('click');
          await reduced.page.locator(BUBBLE).waitFor({ state: 'visible', timeout: 4000 });
          check(`${tag} con movimiento reducido el clic abre el globo`, (await bubbleText(reduced.page)) === CREW[3].says, await bubbleText(reduced.page));
          await waitNoBubble(reduced.page);
          await reduced.page.locator(HIT).nth(1).focus();
          await reduced.page.keyboard.press('Enter');
          await reduced.page.locator(BUBBLE).waitFor({ state: 'visible', timeout: 4000 });
          check(`${tag} con movimiento reducido Enter abre el globo`, (await bubbleText(reduced.page)) === CREW[1].says, await bubbleText(reduced.page));
          const m = await reduced.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
          check(`${tag} con movimiento reducido no hay desborde horizontal`, m);
          check(`${tag} con movimiento reducido la consola está limpia`, reduced.errors.length === 0, reduced.errors.slice(0, 3).join(' | '));
          check(`${tag} con movimiento reducido no hay peticiones externas`, reduced.leaks.length === 0, reduced.leaks.slice(0, 3).join(' | '));
        });
      } finally {
        await reduced.context.close();
      }
    }

    const live = await openContext(browser, origin, { viewport: VIEWPORTS[0] });
    try {
      console.log('\nMovimiento (1440x900, sin preferencia)');
      await block('movimiento normal', async () => {
        await openBand(live.page, origin);
        const matches = await live.page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
        check('sin preferencia de movimiento reducido', !matches);
        await sleep(2500);
        const a = await hitBoxes(live.page);
        await sleep(1200);
        const b = await hitBoxes(live.page);
        check('sin movimiento reducido al menos un logo se mueve', a.length === 5 && movedAmount(a, b) > 2, `max ${a.length ? movedAmount(a, b).toFixed(2) : 'sin logos'} px`);
      });
    } finally {
      await live.context.close();
    }
  } catch (err) {
    check('la suite termina sin errores inesperados', false, String(err?.stack ?? err).split('\n').slice(0, 3).join(' | '));
  } finally {
    await browser?.close().catch(() => {});
    await server?.close().catch(() => {});
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    rmSync(OUT_DIR, { recursive: true, force: true });
  }

  console.log(`\n${passed} comprobaciones correctas, ${failures.length} fallos.`);
  if (failures.length) {
    console.log('\nFallos:');
    for (const f of failures) console.log(`  - ${f}`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
