/**
 * Prueba de la pestaña «Clases» de Códice (E3) y de la relación inversa en Componentes (E4),
 * con GitHub simulado (API, OAuth con redirección y avatares). Nunca toca GitHub real.
 *
 * Recorre: pestañas reales (sin píldoras decorativas), alta con vista previa en vivo y selectores de
 * skill y componente, validación, aviso de cambios sin guardar, enlaces a la skill y al componente,
 * relación inversa, filtros, permisos, editar, borrar, exportar/importar JSON, persistencia y responsive.
 *
 * Uso: node scripts/test-lessons.mjs
 */
import { build, preview } from 'vite';
import { build as esbuild } from 'esbuild';
import { chromium } from 'playwright';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { clickAuthSignIn, enterApp } from './lib/enter-app.mjs';
import {
  SKILL_NAME,
  TEAM_LOGIN,
  TEST_CATALOG_REPO,
  TEST_CLIENT_ID,
  TEST_OAUTH_URL,
  installFakeGithub,
} from './lib/github-fixture.mjs';
import { getFreePort } from './lib/free-port.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = await getFreePort();
const OUT_DIR = join(tmpdir(), 'ai-skills-studio-lessons-e2e');
const SHOTS_DIR = resolve(ROOT, 'shots', 'lessons');

/* Páginas de referencia (spec 007): nombres e ids del catálogo real, compilado con esbuild. */
const catalogDir = mkdtempSync(join(tmpdir(), 'codice-lessons-pages-'));
await esbuild({
  entryPoints: [join(ROOT, 'src/data/pageCatalog.ts')],
  outfile: join(catalogDir, 'catalog.mjs'),
  bundle: true,
  format: 'esm',
  platform: 'node',
  logLevel: 'error',
});
const { PAGE_CATALOG } = await import(pathToFileURL(join(catalogDir, 'catalog.mjs')).href);
rmSync(catalogDir, { recursive: true, force: true });
const PAGE_NAMES = PAGE_CATALOG.map((p) => p.name);
/** Las dos páginas que se guardan en la clase: la primera y la tercera del catálogo. */
const CHOSEN = [PAGE_CATALOG[0], PAGE_CATALOG[2]];
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const pageBox = (picker, name) => picker.getByRole('checkbox', { name: new RegExp(`^${escapeRe(name)}`) });

const failures = [];
function check(name, ok, detail = '') {
  console.log(`  ${ok ? 'ok ' : 'FALLA'}  ${name}${ok || !detail ? '' : ` — ${detail}`}`);
  if (!ok) failures.push(name);
}

const TITLE = '¿Qué es un hook?';
const BODY = [
  '## Qué es',
  '',
  'Un hook es un comando que se ejecuta ante un evento.',
  '',
  '- Se configura en `settings.json`',
  '- Se lanza solo',
  '',
  '<img src="x" onerror="window.__pwned = 1">',
  '<script>window.__pwned = 2</script>',
].join('\n');

/** Pasa de la portada a un módulo del estudio con clics (no recarga: conserva la sesión). */
async function clickToModule(page, label) {
  // Esperas por estado, no por tiempo: el pie (portada) y la navegación de módulos se montan de forma diferida.
  await page.locator('footer a', { hasText: 'Skills del equipo' }).first().waitFor({ state: 'attached', timeout: 30000 });
  await enterApp(page);
  const moduleLink = page.locator('nav[aria-label="Módulos del estudio"] a').filter({ hasText: new RegExp(String.raw`^\s*${label}`) }).first();
  await moduleLink.waitFor({ state: 'visible', timeout: 30000 });
  await moduleLink.click();
}

/** Carga la app desde cero (la sesión en memoria se pierde, como al recargar la pestaña). */
async function openCodice(page, origin) {
  await page.goto(`${origin}/`, { waitUntil: 'domcontentloaded' });
  await clickToModule(page, 'Códice');
  await page.locator('#lessons-heading').waitFor();
}

async function login(page, triggerName) {
  await page.getByRole('button', { name: triggerName }).first().click();
  await clickAuthSignIn(page);
  await page.waitForFunction(() => !location.search.includes('code='), null, { timeout: 15000 });
  await page.waitForTimeout(500);
  await clickToModule(page, 'Códice');
  await page.locator('#lessons-heading').waitFor();
  await page.getByRole('button', { name: 'Subir clase' }).waitFor({ timeout: 10000 });
}

const cards = (page) => page.locator('section[aria-labelledby="lessons-heading"] article');

async function main() {
  rmSync(OUT_DIR, { recursive: true, force: true });
  mkdirSync(SHOTS_DIR, { recursive: true });
  process.env.VITE_CATALOG_REPO = TEST_CATALOG_REPO;
  process.env.VITE_GITHUB_CLIENT_ID = TEST_CLIENT_ID;
  process.env.VITE_GITHUB_OAUTH_URL = TEST_OAUTH_URL;
  console.log('Compilando la app con catálogo y OAuth de prueba...');
  await build({ root: ROOT, logLevel: 'error', build: { outDir: OUT_DIR, emptyOutDir: true } });

  const server = await preview({ root: ROOT, build: { outDir: OUT_DIR }, preview: { port: PORT, host: '127.0.0.1', strictPort: true } });
  const origin = `http://127.0.0.1:${PORT}`;
  const browser = await chromium.launch({ headless: true });
  const errors = [];

  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    await installFakeGithub(context);
    // YouTube simulado: nunca se sale a youtube.com real (ni miniaturas ni reproductor).
    const ytRequests = [];
    const ytFrames = [];
    await context.route(/^https:\/\/(www\.youtube-nocookie\.com|i\.ytimg\.com)\//, (route) => {
      const url = route.request().url();
      ytRequests.push(url);
      if (route.request().resourceType() === 'document') ytFrames.push(url);
      return url.includes('i.ytimg.com')
        ? route.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360"><rect width="480" height="360" fill="#1e293b"/></svg>' })
        : route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>reproductor simulado</title><p>reproductor simulado</p>' });
    });
    const page = await context.newPage();
    const strayYoutube = [];
    page.on('request', (r) => /youtube\.com|youtu\.be|ytimg\.com|googlevideo\.com/.test(r.url()) && !/^https:\/\/(www\.youtube-nocookie\.com|i\.ytimg\.com)\//.test(r.url()) && strayYoutube.push(r.url()));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('response', (r) => r.status() === 404 && errors.push(`404 ${r.url()}`));

    console.log('\nVista de Códice');
    await openCodice(page, origin);
    await page.locator('#lessons-heading').waitFor();
    const tabNames = (await page.getByRole('tab').allInnerTexts()).map((t) => t.trim());
    check('Códice tiene exactamente dos pestañas: Mis clases y Comunidad (Mis clases por defecto)', tabNames.join('|') === 'Mis clases|Comunidad' && (await page.getByRole('tab', { name: 'Mis clases' }).getAttribute('aria-selected')) === 'true', tabNames.join('|'));
    const body = await page.locator('body').innerText();
    check('Studio Engine ya no existe (ni su Run Pipeline ni su Live Sync)', !/Studio Engine|Run Pipeline|Live Sync/.test(body));
    check('las píldoras decorativas ya no están (Skills Vault, Model Matrix, Synaptic Hooks)', !/Skills Vault|Model Matrix|Synaptic Hooks/.test(body));

    console.log('\nSin sesión y sin clases');
    check('estado vacío con invitación a subir la primera', (await page.getByText('Todavía no hay clases en este navegador.').count()) === 1);
    check('sin sesión el botón pide entrar con GitHub', (await page.getByRole('button', { name: 'Entrar con GitHub para subir' }).count()) >= 1);
    check('exportar está desactivado sin clases', await page.getByRole('button', { name: 'Exportar JSON' }).isDisabled());

    console.log('\nSubir una clase');
    await login(page, 'Entrar con GitHub para subir');
    await page.getByRole('button', { name: 'Subir clase' }).click();
    await page.locator('#editor-heading').waitFor();
    await page.getByRole('button', { name: 'Subir clase' }).last().click();
    check('enviar vacío muestra un resumen de errores (role=alert)', (await page.getByRole('alert').filter({ hasText: 'Revisa' }).count()) === 1);
    check('el foco va al primer campo con error (título)', await page.waitForFunction(() => document.activeElement?.id === 'lesson-title-input', null, { timeout: 1500 }).then(() => true, () => false));
    check('el título con error lleva aria-invalid y aria-describedby', (await page.locator('#lesson-title-input').getAttribute('aria-invalid')) === 'true' && !!(await page.locator('#lesson-title-input').getAttribute('aria-describedby')));

    await page.locator('#lesson-title-input').fill(TITLE);
    await page.locator('#lesson-summary-input').fill('Qué es un hook y cómo lo usamos en el equipo.');
    await page.locator('#lesson-level-input').selectOption('Intermedio');
    await page.locator('#lesson-tags-input').fill('hooks, Claude Code');
    await page.locator('#lesson-tags-input').press('Enter');
    check('las etiquetas se normalizan en chips', (await page.getByText('#claude-code').count()) >= 1 && (await page.getByText('#hooks').count()) >= 1);
    await page.locator('#lesson-body-input').fill(BODY);
    const preview = page.getByTestId('lesson-preview');
    check('la vista previa se actualiza en vivo (título de sección)', (await preview.getByRole('heading', { name: 'Qué es' }).count()) === 1);
    check('la vista previa muestra la lista', (await preview.locator('li').count()) >= 2);
    check('el HTML del usuario no se ejecuta ni se inyecta (img/script)', (await preview.locator('img, script').count()) === 0 && (await page.evaluate(() => window.__pwned)) === undefined);

    await page.getByRole('checkbox', { name: new RegExp(SKILL_NAME) }).check();
    await page.getByRole('checkbox', { name: /Accordion/ }).check();
    check('el selector de skills lista la skill del equipo con su autor', (await page.getByText(`@${TEAM_LOGIN}`).count()) >= 1);

    console.log('\nPáginas de referencia en el editor (spec 007, C7)');
    const pagesPicker = page.locator('fieldset#picker-pages');
    const pagesLegend = async () => (await pagesPicker.locator('legend').innerText()).replace(/\s+/g, ' ').trim();
    check('hay un selector «Páginas de referencia (0 de 5)»', (await pagesPicker.count()) === 1 && /^Páginas de referencia \(0 de 5\)$/.test(await pagesLegend()), await pagesLegend().catch(() => 'sin selector'));
    check('el selector de páginas va junto al de componentes (el siguiente fieldset del formulario)', await pagesPicker.evaluate((el) => {
      const sets = [...(el.closest('form') ?? document).querySelectorAll('fieldset')].filter((f) => !f.parentElement?.closest('fieldset'));
      const comp = sets.findIndex((f) => f.querySelector('legend')?.textContent?.includes('Componentes y efectos usados'));
      return comp >= 0 && sets.indexOf(el) === comp + 1;
    }).catch(() => false));
    const pageBoxes = pagesPicker.getByRole('checkbox');
    check('el selector ofrece las 6 páginas del registro', (await pageBoxes.count()) === PAGE_NAMES.length, String(await pageBoxes.count()));
    const searchPage = pagesPicker.getByLabel('Buscar página');
    await searchPage.fill(PAGE_CATALOG[1].name.slice(0, 6));
    check('«Buscar página» filtra las casillas', (await pageBoxes.count()) === 1 && (await pageBox(pagesPicker, PAGE_CATALOG[1].name).count()) === 1);
    await searchPage.fill('');
    for (const name of PAGE_NAMES) await pageBox(pagesPicker, name).check();
    check('con las 6 marcadas el contador dice «6 de 5»', /\(6 de 5\)/.test(await pagesLegend()), await pagesLegend());
    await page.getByRole('button', { name: 'Subir clase' }).last().click();
    await page.waitForTimeout(300);
    check('con 6 páginas se muestra el error y no se guarda', (await page.getByText(/Como máximo 5 páginas de referencia/).count()) >= 1 && (await page.locator('#editor-heading').count()) === 1 && (await page.locator('#lesson-title').count()) === 0);
    for (const meta of PAGE_CATALOG) if (!CHOSEN.includes(meta)) await pageBox(pagesPicker, meta.name).uncheck();
    check('al dejar 2 páginas el contador dice «2 de 5»', /^Páginas de referencia \(2 de 5\)$/.test(await pagesLegend()), await pagesLegend());
    await page.screenshot({ path: resolve(SHOTS_DIR, 'editor-1440.png'), fullPage: true });

    await page.getByRole('button', { name: 'Cancelar' }).click();
    check('cancelar con cambios avisa de que se perderán', (await page.getByRole('alertdialog', { name: 'Cambios sin guardar' }).count()) === 1);
    await page.getByRole('button', { name: 'Seguir editando' }).click();
    check('«Seguir editando» conserva lo escrito', (await page.locator('#lesson-title-input').inputValue()) === TITLE);

    await page.getByRole('button', { name: 'Subir clase' }).last().click();
    await page.locator('#lesson-title').waitFor();
    check('al guardar se abre el detalle de la clase', (await page.locator('#lesson-title').innerText()) === TITLE);
    check('el detalle muestra quién la subió', (await page.getByText(`@${TEAM_LOGIN}`).count()) >= 1);
    const hCount = await page.locator('section[aria-label="Explicación"]').getByRole('heading', { name: 'Qué es' }).count();
    const liCount = await page.locator('section[aria-label="Explicación"] li').count();
    check('el Markdown se renderiza con SafeMarkdown (encabezado y lista)', hCount === 1 && liCount >= 2, `h=${hCount} li=${liCount}`);
    check('el detalle no inyecta HTML del usuario', (await page.locator('section[aria-label="Explicación"] img, section[aria-label="Explicación"] script').count()) === 0 && (await page.evaluate(() => window.__pwned)) === undefined);
    const pagesSection = page.locator('section[aria-labelledby="lesson-pages"]');
    const detailChips = pagesSection.locator('button[data-testid="clase-pagina-chip"][data-page-id]');
    const chipIds = await detailChips.evaluateAll((els) => els.map((el) => el.getAttribute('data-page-id')));
    check('el detalle muestra la sección «Páginas de referencia» (h2)', (await pagesSection.count()) === 1 && (await pagesSection.locator('h2').innerText().catch(() => '')).trim() === 'Páginas de referencia');
    check('la clase guardó las 2 páginas y se ven como chips', [...chipIds].sort().join() === CHOSEN.map((p) => p.id).sort().join(), chipIds.join(', '));
    check('cada chip dice el nombre de su página y anuncia que abre un diálogo', (await detailChips.evaluateAll((els) => els.map((el) => [el.getAttribute('data-page-id'), el.textContent, el.getAttribute('aria-haspopup')]))).every(([id, text, popup]) => popup === 'dialog' && text.includes(CHOSEN.find((p) => p.id === id)?.name ?? '¿?')));
    const storedPages = await page.evaluate(() => JSON.parse(localStorage.getItem('ai_skills_studio_lessons_v1') || '[]')[0]?.pageIds ?? null);
    check('la clase guardada en el almacén conserva pageIds', JSON.stringify([...(storedPages ?? [])].sort()) === JSON.stringify(CHOSEN.map((p) => p.id).sort()), JSON.stringify(storedPages));
    await page.screenshot({ path: resolve(SHOTS_DIR, 'detalle-1440.png'), fullPage: true });

    console.log('\nEnlaces a la skill y al componente');
    await page.getByRole('button', { name: new RegExp(SKILL_NAME) }).click();
    const back = page.getByRole('button', { name: 'Códice', exact: true });
    await back.waitFor({ timeout: 10000 });
    check('la tarjeta de la skill lleva a su detalle, con «Códice» como vuelta', (await page.locator('section[aria-label="Detalle de skill"]').count()) >= 1);
    await back.click();
    await page.locator('#lesson-title').waitFor();
    check('al volver, la clase sigue abierta', (await page.locator('#lesson-title').innerText()) === TITLE);

    await page.getByRole('button', { name: /Accordion/ }).click();
    await page.locator('#components-heading').waitFor();
    check('la tarjeta del componente lleva a Componentes con ese componente elegido', (await page.locator('#component-name').innerText()) === 'Accordion');
    const inverse = page.locator('section[aria-labelledby="sec-lessons"]');
    check('relación inversa: el componente lista la clase que lo menciona', (await inverse.getByRole('button', { name: new RegExp(TITLE.replace('?', '\\?')) }).count()) === 1);
    await page.getByRole('button', { name: 'Card', exact: true }).first().click().catch(() => {});
    await page.locator('nav[aria-label="Componentes"] ul button', { hasText: /^Card/ }).click();
    await page.locator('#component-name', { hasText: 'Card' }).waitFor();
    check('un componente sin clases dice que ninguna lo usa', (await inverse.getByText('Ninguna clase usa este componente todavía.').count()) === 1);
    await page.locator('nav[aria-label="Componentes"] ul button', { hasText: /^Accordion/ }).click();
    await inverse.getByRole('button', { name: new RegExp(TITLE.replace('?', '\\?')) }).click();
    await page.locator('#lesson-title').waitFor();
    check('desde el componente se vuelve a abrir la clase en Códice', (await page.locator('#lesson-title').innerText()) === TITLE);

    console.log('\nLista y filtros');
    await page.getByRole('button', { name: 'Clases', exact: true }).click();
    await page.locator('#lessons-heading').waitFor();
    check('la lista muestra la tarjeta de la clase', (await cards(page).count()) === 1);
    const cardText = await cards(page).first().innerText();
    check('la tarjeta muestra autor, nivel, etiquetas y chips de skill y componente', cardText.includes(`@${TEAM_LOGIN}`) && cardText.includes('Intermedio') && cardText.includes('#hooks') && cardText.includes(SKILL_NAME) && cardText.includes('Accordion'));
    await page.getByLabel('Buscar en las clases').fill('zzz');
    check('una búsqueda sin resultados lo explica', (await page.getByText('Ninguna clase coincide con los filtros.').count()) === 1);
    await page.getByRole('button', { name: 'Quitar filtros' }).click();
    await page.getByLabel('Nivel').selectOption('Avanzado');
    check('el filtro por nivel excluye lo que no coincide', (await cards(page).count()) === 0);
    await page.getByLabel('Nivel').selectOption('Intermedio');
    await page.getByLabel('Etiqueta').selectOption('hooks');
    await page.getByLabel('Skill', { exact: true }).selectOption({ label: SKILL_NAME });
    await page.getByLabel('Componente', { exact: true }).selectOption({ label: 'Accordion' });
    check('los filtros combinados (nivel, etiqueta, skill y componente) dejan la clase', (await cards(page).count()) === 1);
    await page.getByLabel('Buscar en las clases').fill('hook');
    check('el buscador encuentra por título', (await cards(page).count()) === 1);
    await page.getByLabel('Buscar en las clases').fill('');
    await page.getByLabel('Nivel').selectOption('');
    await page.getByLabel('Etiqueta').selectOption('');
    await page.getByLabel('Skill', { exact: true }).selectOption('');
    await page.getByLabel('Componente', { exact: true }).selectOption('');

    console.log('\nEditar');
    await cards(page).first().getByRole('button', { name: TITLE }).click();
    await page.getByRole('button', { name: 'Editar' }).click();
    await page.locator('#editor-heading').waitFor();
    check('editar precarga el formulario', (await page.locator('#lesson-title-input').inputValue()) === TITLE && (await page.locator('#lesson-level-input').inputValue()) === 'Intermedio');
    check('editar precarga las selecciones de skill y componente', (await page.getByRole('checkbox', { name: new RegExp(SKILL_NAME) }).isChecked()) && (await page.getByRole('checkbox', { name: /Accordion/ }).isChecked()));
    const editPicker = page.locator('fieldset#picker-pages');
    const preChecked = [];
    for (const meta of PAGE_CATALOG) if (await pageBox(editPicker, meta.name).isChecked().catch(() => false)) preChecked.push(meta.id);
    check('editar precarga las páginas de referencia elegidas', preChecked.sort().join() === CHOSEN.map((p) => p.id).sort().join(), preChecked.join(', '));
    await page.locator('#lesson-title-input').fill('Hooks explicados desde cero');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await page.locator('#lesson-title').waitFor();
    check('guardar cambios actualiza el título y conserva el id', (await page.locator('#lesson-title').innerText()) === 'Hooks explicados desde cero');

    console.log('\nVideos de YouTube (editor, detalle y tarjeta)');
    await page.getByRole('button', { name: 'Editar' }).click();
    await page.locator('#editor-heading').waitFor();
    const link = page.locator('#lesson-video-input');
    const addButton = page.getByRole('button', { name: 'Añadir', exact: true });
    const editorParts = page.getByRole('list', { name: 'Partes del video' }).getByRole('listitem');
    check('el campo de videos es opcional y empieza sin partes', (await editorParts.count()) === 0 && /opcional/.test(await page.locator('label[for="lesson-video-input"]').innerText()));
    await link.fill('https://vimeo.com/123456789');
    await addButton.click();
    check('un enlace que no es de YouTube da un error en línea, enlazado con aria-describedby', (await link.getAttribute('aria-invalid')) === 'true' && /Solo se aceptan enlaces de YouTube/.test(await page.locator('#err-video-link').innerText()) && ((await link.getAttribute('aria-describedby')) ?? '').includes('err-video-link'));
    await link.fill('javascript:alert(1)');
    await addButton.click();
    check('javascript: se rechaza y no entra ninguna parte', (await editorParts.count()) === 0 && (await page.evaluate(() => window.__pwned)) === undefined);
    await link.fill('');
    await addButton.click();
    check('añadir sin enlace pide pegar uno', /Pega el enlace/.test(await page.locator('#err-video-link').innerText()));
    await link.fill('https://youtu.be/jNQXAC9IVRw');
    check('escribir limpia el error al instante', (await page.locator('#err-video-link').count()) === 0);
    await link.press('Enter');
    check('Enter añade la parte y limpia el campo (sin enviar el formulario)', (await editorParts.count()) === 1 && (await link.inputValue()) === '' && (await page.locator('#editor-heading').count()) === 1);
    await link.fill('https://www.youtube.com/watch?v=jNQXAC9IVRw&t=3s');
    await addButton.click();
    check('el mismo video dos veces se rechaza', (await editorParts.count()) === 1 && /ya está en la lista/.test(await page.locator('#err-video-link').innerText()));
    await link.fill('https://www.youtube.com/watch?v=M7lc1UVf-VE');
    await addButton.click();
    await link.fill('https://www.youtube.com/playlist?list=PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf');
    await addButton.click();
    check('se añaden un video más y una lista de reproducción (3 partes)', (await editorParts.count()) === 3 && (await editorParts.nth(2).innerText()).includes('Lista'));
    check('una región aria-live anuncia los cambios', /Parte 3 añadida/.test(await page.locator('p[role="status"]').innerText()));
    await page.getByLabel('Título de la parte 2 (opcional)').fill('Instalación');
    await page.getByRole('button', { name: 'Subir la parte 2' }).click();
    check('subir la parte 2 la pasa al primer lugar', (await page.getByLabel('Título de la parte 1 (opcional)').inputValue()) === 'Instalación');
    check('al reordenar, el foco sigue en el botón pulsado', (await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))) === 'Subir la parte 1');
    check('el primero no puede subir y el último no puede bajar (aria-disabled)', (await page.getByRole('button', { name: 'Subir la parte 1' }).getAttribute('aria-disabled')) === 'true' && (await page.getByRole('button', { name: 'Bajar la parte 3' }).getAttribute('aria-disabled')) === 'true');
    await page.getByRole('button', { name: 'Subir la parte 1' }).click({ force: true });
    check('pulsar un botón desactivado no cambia el orden', (await page.getByLabel('Título de la parte 1 (opcional)').inputValue()) === 'Instalación');
    check('los botones de reordenar y quitar miden al menos 40 px', ((await page.getByRole('button', { name: 'Quitar la parte 1' }).boundingBox())?.height ?? 0) >= 40);
    await page.getByRole('button', { name: 'Quitar la parte 3' }).click();
    check('quitar una parte la borra y devuelve el foco al campo del enlace', (await editorParts.count()) === 2 && (await page.evaluate(() => document.activeElement?.id)) === 'lesson-video-input');

    await page.screenshot({ path: resolve(SHOTS_DIR, 'editor-videos-1440.png'), fullPage: true });

    await link.fill('https://example.com/no-youtube');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    check('guardar con un enlace pendiente inválido no guarda y lo explica', (await page.locator('#editor-heading').count()) === 1 && (await page.locator('#err-video-link').count()) === 1 && (await page.waitForFunction(() => document.activeElement?.id === 'lesson-video-input', null, { timeout: 1500 }).then(() => true, () => false)));
    await link.fill('https://www.youtube.com/shorts/aqz-KE-bpKQ');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await page.locator('#lesson-title').waitFor();
    check('un enlace pendiente y válido se añade como parte al guardar (3 partes)', /Parte 1 de 3/.test(await page.locator('#lesson-videos').innerText()));
    await page.screenshot({ path: resolve(SHOTS_DIR, 'detalle-videos-1440.png'), fullPage: true });

    const detailParts = page.getByRole('list', { name: 'Partes del video' }).getByRole('button');
    check('el detalle lista las partes con título o «Parte N»', (await detailParts.count()) === 3 && /Instalación/.test(await detailParts.nth(0).innerText()) && /Parte 3/.test(await detailParts.nth(2).innerText()));
    check('al abrir la clase no hay iframe: no se carga nada de YouTube sin pulsar play', (await page.locator('iframe').count()) === 0 && ytFrames.length === 0);
    await page.getByRole('button', { name: 'Reproducir: Instalación' }).click();
    const frameSrc = await page.locator('iframe').getAttribute('src');
    check('al pulsar play se crea el iframe de youtube-nocookie con el ID de la parte', frameSrc?.startsWith('https://www.youtube-nocookie.com/embed/M7lc1UVf-VE') === true, String(frameSrc));
    check('el iframe lleva título accesible, sandbox y referrerpolicy', /Video: Instalación/.test((await page.locator('iframe').getAttribute('title')) ?? '') && !!(await page.locator('iframe').getAttribute('sandbox')) && !!(await page.locator('iframe').getAttribute('referrerpolicy')));
    await detailParts.nth(1).click();
    check('cambiar de parte mientras se reproduce carga la otra', (await page.locator('iframe').getAttribute('src'))?.includes('/embed/jNQXAC9IVRw') === true && (await detailParts.nth(1).getAttribute('aria-current')) === 'true');
    check('el reproductor reserva el espacio 16:9', await page.evaluate(() => {
      const box = document.querySelector('section[aria-labelledby="lesson-videos"] .aspect-video')?.getBoundingClientRect();
      return !!box && Math.abs(box.width / box.height - 16 / 9) < 0.03;
    }));

    console.log('\nPágina de referencia encima de la clase con el video en marcha (spec 007, C8)');
    const playerFrame = await page.locator('section[aria-labelledby="lesson-videos"] iframe').elementHandle();
    const playerSrc = await page.locator('section[aria-labelledby="lesson-videos"] iframe').getAttribute('src');
    const firstChip = page.locator('section[aria-labelledby="lesson-pages"] button[data-testid="clase-pagina-chip"]').first();
    const chipId = await firstChip.getAttribute('data-page-id', { timeout: 5000 }).catch(() => null);
    const chipMeta = PAGE_CATALOG.find((p) => p.id === chipId);
    await firstChip.click({ timeout: 5000 }).catch(() => {});
    const pageModal = page.locator('[role="dialog"][aria-modal="true"][data-testid="pagina-modal"]');
    const modalOpened = await pageModal.waitFor({ timeout: 8000 }).then(() => true, () => false);
    check('el chip abre la modal de la página encima de la clase', modalOpened && (await page.locator('#lesson-title').count()) === 1);
    check('la modal se nombra con la página del chip', !!chipMeta && (await page.getByRole('dialog', { name: chipMeta.name, exact: true }).count()) === 1, chipId ?? '');
    check('la modal navega solo por las páginas de la clase («1 / 2»)', (await pageModal.locator('[data-testid="pagina-posicion"]').innerText().catch(() => '')).replace(/\s+/g, ' ').trim() === '1 / 2');
    check('con la modal abierta, el reproductor sigue montado (mismo nodo)', await page.evaluate((el) => el.isConnected && el === document.querySelector('section[aria-labelledby="lesson-videos"] iframe'), playerFrame));
    await page.keyboard.press('Escape');
    await pageModal.waitFor({ state: 'detached', timeout: 3000 }).catch(() => {});
    check('Esc cierra la modal y se sigue en la clase', (await pageModal.count()) === 0 && (await page.locator('#lesson-title').innerText()) === 'Hooks explicados desde cero');
    check('al cerrar, el foco vuelve al chip', (await page.evaluate(() => document.activeElement?.getAttribute('data-testid') === 'clase-pagina-chip' ? document.activeElement.getAttribute('data-page-id') : null)) === chipId);
    check('el reproductor no se recargó: es el MISMO iframe con el mismo src', (await page.evaluate((el) => el.isConnected && el === document.querySelector('section[aria-labelledby="lesson-videos"] iframe'), playerFrame)) && (await page.locator('section[aria-labelledby="lesson-videos"] iframe').getAttribute('src')) === playerSrc);
    await playerFrame.dispose();

    await page.getByRole('button', { name: 'Clases', exact: true }).click();
    await page.locator('#lessons-heading').waitFor();
    check('la tarjeta muestra la miniatura de la primera parte y «3 partes»', (await cards(page).first().getByText('3 partes').count()) === 1 && (await cards(page).first().locator('img[src^="https://i.ytimg.com/vi/M7lc1UVf-VE/"]').count()) === 1);
    await page.screenshot({ path: resolve(SHOTS_DIR, 'lista-videos-1440.png'), fullPage: true });

    console.log('\nPermisos y datos de otras personas');
    const exportDownload = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Exportar JSON' }).click();
    const download = await exportDownload;
    const exported = JSON.parse(readFileSync(await download.path(), 'utf8'));
    check('exportar descarga un JSON con formato y la clase', exported.format === 'codice-lessons' && exported.lessons.length === 1 && exported.lessons[0].title === 'Hooks explicados desde cero');

    const foreign = { ...exported.lessons[0], id: 'clase-de-otra-persona', title: 'Clase de otra persona', author: { login: 'otra-persona', profileUrl: 'https://evil.test/' } };
    await page.locator('input[type="file"]').setInputFiles({ name: 'ajena.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...exported, lessons: [foreign, { id: 'roto' }] })) });
    await page.getByText(/Importación terminada: 1 nuevas, 0 actualizadas, 1 omitidas/).waitFor();
    check('importar añade la clase válida y omite la rota', (await cards(page).count()) === 2);
    const foreignHref = await cards(page).filter({ hasText: 'Clase de otra persona' }).locator('a').first().getAttribute('href');
    check('el perfil de una clase importada se reconstruye desde el login (no se fía de la URL)', foreignHref === 'https://github.com/otra-persona', String(foreignHref));
    await cards(page).filter({ hasText: 'Clase de otra persona' }).getByRole('button', { name: 'Clase de otra persona' }).click();
    await page.locator('#lesson-title').waitFor();
    check('en la clase de otra persona no hay Editar ni Borrar', (await page.getByRole('button', { name: 'Editar' }).count()) === 0 && (await page.getByRole('button', { name: 'Borrar', exact: true }).count()) === 0);
    check('en la clase de otra persona se ven los videos (con sus partes) pero no se gestionan', (await page.locator('#lesson-videos').count()) === 1 && (await page.getByRole('list', { name: 'Partes del video' }).getByRole('button').count()) === 3);
    await page.getByRole('button', { name: 'Clases', exact: true }).click();
    await page.locator('input[type="file"]').setInputFiles({ name: 'malo.json', mimeType: 'application/json', buffer: Buffer.from('esto no es json') });
    await page.getByText('El archivo no es un JSON válido.').waitFor();
    check('un archivo que no es JSON se rechaza con un mensaje claro', true);

    console.log('\nPersistencia (recargar pierde la sesión, no las clases)');
    await openCodice(page, origin);
    check('tras recargar siguen las dos clases', (await cards(page).count()) === 2);
    await cards(page).filter({ hasText: 'Hooks explicados' }).getByRole('button', { name: 'Hooks explicados desde cero' }).click();
    await page.locator('#lesson-title').waitFor();
    check('sin sesión no hay Editar ni Borrar aunque sea tu clase', (await page.getByRole('button', { name: 'Editar' }).count()) === 0);

    console.log('\nBorrar');
    await page.getByRole('button', { name: 'Clases', exact: true }).click();
    await login(page, 'Subir clase').catch(async () => {
      // «Entrar con GitHub para subir» es el botón sin sesión.
      await login(page, 'Entrar con GitHub para subir');
    });
    await cards(page).filter({ hasText: 'Hooks explicados' }).getByRole('button', { name: 'Hooks explicados desde cero' }).click();
    check('con sesión y siendo la autora aparecen Editar y Borrar', (await page.getByRole('button', { name: 'Editar' }).count()) === 1 && (await page.getByRole('button', { name: 'Borrar', exact: true }).count()) === 1);
    await page.getByRole('button', { name: 'Borrar', exact: true }).click();
    check('borrar pide confirmación', (await page.getByRole('alertdialog', { name: 'Confirmar el borrado' }).count()) === 1);
    await page.getByRole('button', { name: 'Cancelar' }).click();
    check('cancelar la confirmación conserva la clase', (await page.locator('#lesson-title').count()) === 1);
    await page.getByRole('button', { name: 'Borrar', exact: true }).click();
    await page.getByRole('button', { name: 'Sí, borrar' }).click();
    await page.locator('#lessons-heading').waitFor();
    check('tras borrar, la clase desaparece de la lista', (await cards(page).filter({ hasText: 'Hooks explicados' }).count()) === 0 && (await cards(page).count()) === 1);
    await page.evaluate(() => [...document.querySelectorAll('nav[aria-label="Módulos del estudio"] a')].find((l) => l.textContent.includes('Componentes'))?.click());
    await page.locator('#components-heading').waitFor();
    await page.locator('nav[aria-label="Componentes"] ul button', { hasText: /^Accordion/ }).click();
    const afterDelete = page.locator('section[aria-labelledby="sec-lessons"]');
    check('el componente deja de listar la clase borrada (y sigue la de otra persona)', (await afterDelete.getByText('Hooks explicados desde cero').count()) === 0 && (await afterDelete.getByText('Clase de otra persona').count()) === 1);
    await page.evaluate(() => [...document.querySelectorAll('nav[aria-label="Módulos del estudio"] a')].find((l) => l.textContent.trim().startsWith('Códice'))?.click());
    await page.locator('#lessons-heading').waitFor();

    console.log('\nResponsive');
    for (const [name, width, height] of [['1440', 1440, 900], ['1024', 1024, 768], ['768', 768, 1024], ['390', 390, 844]]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(250);
      await page.screenshot({ path: resolve(SHOTS_DIR, `lista-${name}.png`), fullPage: true });
      const listOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      await page.getByRole('button', { name: 'Subir clase' }).click();
      await page.locator('#editor-heading').waitFor();
      await page.screenshot({ path: resolve(SHOTS_DIR, `editor-${name}.png`), fullPage: true });
      const editorOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      check(`sin desborde horizontal a ${name} px (lista y editor)`, listOverflow <= 0 && editorOverflow <= 0, `${listOverflow}/${editorOverflow}px`);
      if (width < 1024) {
        await page.getByRole('tab', { name: 'Vista previa' }).click();
        check(`a ${name} px la vista previa tiene su propia pestaña`, await page.getByTestId('lesson-preview').isVisible());
      }
      await page.getByRole('button', { name: 'Clases', exact: true }).click();
      await page.getByRole('button', { name: 'Cancelar' }).click().catch(() => {});
      await page.locator('#lessons-heading').waitFor();
    }

    check('ninguna petición salió a YouTube real (solo youtube-nocookie y miniaturas, ambos simulados)', strayYoutube.length === 0 && ytRequests.length > 0, strayYoutube.slice(0, 3).join(' | '));
    check('sin errores de consola', errors.length === 0, errors.slice(0, 3).join(' | '));
  } finally {
    await browser.close();
    await server.close();
    rmSync(OUT_DIR, { recursive: true, force: true });
  }

  if (failures.length > 0) {
    console.error(`\n${failures.length} comprobación(es) fallaron:\n - ${failures.join('\n - ')}`);
    process.exit(1);
  }
  console.log('\nClases: todo en verde.');
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
