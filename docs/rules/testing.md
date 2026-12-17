# Reglas de pruebas

Estas reglas son obligatorias y mandan sobre cualquier skill de pruebas de terceros. Ningún cambio funcional o corrección de bug se considera terminado sin pruebas automatizadas verdes ejecutadas por `./scripts/check.sh`.

## Niveles reales de pruebas en `scripts/`
| Nivel | Entorno de ejecución | Qué valida | Suites en `scripts/` |
|---|---|---|---|
| **Unitarias** | Node puro (sin navegador ni servidor) | Lógica pura, validadores, saneadores, traducción, instalación y almacenes de estado | `test-catalog-install-translate.mjs`, `test-lessons-store.mjs`, `test-lesson-sharing.mjs`, `test-component-assignments.mjs`, `test-deploy-checks.mjs` |
| **Integración de servicios** | Node + máquina de estado GitHub en memoria | Flujos completos de subida local, edición, conflictos por SHA, sincronización y clases compartidas | `test-skill-upload.mjs`, `test-lesson-sharing-service.mjs` |
| **E2E e interfaz** | Playwright + `vite preview` + Chromium real | Recorridos completos de usuario, accesibilidad y diseño multi-ancho (`1440`, `1024`, `768`, `390`) con red interceptada | `test-interfaces-playwright.mjs`, `test-interactions-playwright.mjs`, `test-catalog-integration.mjs`, `test-components-page.mjs`, `test-components-assign.mjs`, `test-effects-page.mjs`, `test-pages-page.mjs`, `test-codice-crew-band.mjs`, `test-lessons.mjs`, `test-lessons-share.mjs`, `test-a11y-axe.mjs` |

- `test-effects-page.mjs` valida la pestaña «Efectos» de Componentes (spec 006): pestañas por clic y teclado, detalle de los 18 efectos con prompt y código reales, copiar, «Repetir», movimiento reducido y presupuesto del chunk inicial.
- `test-pages-page.mjs` valida la página «Páginas» (spec 007): galería con chips, modal accesible con la plantilla en vivo, Escritorio/Móvil, prompt y código idénticos al archivo del disco, jerarquía de encabezados sin `h1`, movimiento reducido, «Error de carga → Reintentar» con el chunk abortado, presupuesto del build y miniaturas ≤ 40 KB.

- `test-codice-crew-band.mjs` valida la banda del pie `CodiceCrewBand` (spec 008) a `1440/1024/768/390`: 12 letras de «CÓDICE STUDIO» dibujadas (2 líneas en móvil), los 5 logos con su botón accesible, clic, `Enter` y espacio que abren el globo con la frase, `prefers-reduced-motion` (logos quietos pero operables), sin desborde horizontal a 390 px, consola limpia y ninguna petición externa. Es E2E: corre solo al promover a `main`.
- `test-a11y-axe.mjs` (spec 009) audita con axe-core la portada, Catálogo, Componentes, Páginas y Códice a 1440 y 390 px. Falla solo ante violaciones `serious`/`critical` **nuevas** respecto de `scripts/fixtures/a11y-baseline.json`. Regenerar la línea base (`--actualizar-linea-base`) exige revisar el diff y abrir tarea por cada entrada nueva; nunca se usa para tapar una regresión.
- `test-deploy-checks.mjs` (spec 009, unitaria) cubre el guardián del entorno del CI y las comprobaciones puras que comparten el smoke y la carga (`scripts/lib/deploy-checks.mjs`).

## CI y pruebas contra despliegues reales (spec 009)
| Nivel | Dónde corre | Qué valida |
|---|---|---|
| **CI de PR** | GitHub Actions, `.github/workflows/ci.yml` | Job `rapido` (`check.sh --rapido` + `npm audit --omit=dev --audit-level=high`) en cada PR hacia `develop`/`main`; jobs `e2e` (`check.sh --e2e`, 10-12 min) y `lighthouse` (portada móvil, presupuesto en `lighthouserc.json`) solo en los PR hacia `main` y a mano. `rapido` es obligatorio en `develop`; en `main` lo son los tres. |
| **Smoke tras desplegar** | `smoke-deploy.yml`, cuando el estado de commit «Vercel» termina con éxito en la punta de `main` (producción) o de `develop` (su preview); las demás ramas no tienen smoke automático; en local `node scripts/smoke-deploy.mjs <url>` | Portada 200, cabeceras de seguridad, SPA montada, consola limpia, `api/skills-sh` sin 5xx propios y CORS de `api/github-oauth`. |
| **Carga** | `load-test.yml`, solo a mano; k6 con `scripts/load/api-load.js` | Latencia p95, 5xx y aprovechamiento de la caché del CDN en `api/*` de una preview. |
| **Dependencias y código** | Dependabot (`.github/dependabot.yml`) y `codeql.yml` | Actualizaciones semanales hacia `develop`; el análisis estático de seguridad corre en los PR hacia `main`, en cada push a `main` y los lunes. |

- **Regla de solo lectura:** toda prueba contra un despliegue real (preview o producción) se limita a `GET`/`OPTIONS` o a peticiones que la propia función rechaza. Nunca inicia sesión, nunca publica en el catálogo y corta cualquier petición a los hosts prohibidos de la sección siguiente.
- **La carga nunca apunta a producción:** `isAllowedLoadTarget()` (`scripts/lib/deploy-checks.mjs`) es una lista de permitidos que solo acepta `localhost` y el alias de rama de una preview (`codice-oauth-git-<rama>-…`, nunca `main`). Rechaza la URL única de un despliegue porque podría ser de producción. Tampoco genera tráfico sostenido hacia terceros: el escenario cacheable repite un conjunto fijo y pequeño de URLs para que responda el CDN y no `skills.sh`.
- Un `502 upstream_unavailable` de `api/skills-sh` en el smoke es un **aviso** (skills.sh caído), no un fallo.
- El CI no tiene `.env*` ni variables `VITE_*`: `scripts/ci-check-env.mjs` lo comprueba antes de construir.

- Las capturas diagnósticas generadas por Playwright se guardan únicamente de forma temporal en `shots/` (directorio ignorado por Git; nunca commitear capturas de ejecución).
- Toda funcionalidad nueva debe incluir pruebas unitarias para sus reglas puras, pruebas de servicio si toca integración con el catálogo/GitHub y al menos una prueba E2E por cada criterio de aceptación visible para la persona usuaria.
- Todo bug corregido debe ir acompañado de una prueba que fallaba antes del arreglo.

## Dónde se ejecuta cada prueba (regla del humano, 2026-12-11 y 2026-12-17)

**Tabla de referencia. Es la política vigente: no se añade nada a una fila sin que el humano lo decida.**

| Momento | Qué corre | Cuánto tarda |
|---|---|---|
| Cada commit (hook `pre-commit`) | `check.sh --rapido`: tipos y las 12 suites Node | ~10 s |
| PR de una rama a `develop` | Job `rapido`: `check.sh --rapido` y `npm audit --omit=dev --audit-level=high` | ~25 s |
| PR de `develop` a `main` (promoción) o de un `hotfix/*` a `main` | `rapido` + `e2e` (14 suites Playwright) + `lighthouse` + CodeQL | ~12 min |
| Tras desplegar `main` o `develop` (estado «Vercel» en éxito) | Smoke de solo lectura contra la URL desplegada | ~1 min |
| Cada lunes | CodeQL y Dependabot | - |
| A mano (`gh workflow run ci.yml --ref <rama>`) | `rapido` + `e2e` + `lighthouse` sobre esa rama; obligatorio antes de fusionar un PR de Dependabot que toque dependencias de la app | ~12 min |
| A mano (Actions → «Prueba de carga (api)») | Carga con k6, solo contra previews | ~2 min |

**Checks obligatorios:** `develop` exige `rapido`; `main` exige `rapido`, `e2e` y `lighthouse`.

**Cómo aplicarla:**
- **Agente:** antes de abrir un PR a `develop` corre solo `./scripts/check.sh --rapido` (y las suites que toca el cambio). Nunca el E2E completo en local salvo que el humano lo pida.
- **Humano:** fusiona los PR a `develop` en cuanto `rapido` esté en verde y revisa a fondo al promover.
- **Un job omitido (`skipped`) cuenta como superado** para los checks obligatorios; por eso `e2e` y `lighthouse` no bloquean los PR a `develop`.

**Detalle de la política:**
- **Las pruebas pesadas se verifican en GitHub, no a mano en local.** El E2E completo (14 suites de Playwright, 10-12 min) corre en el CI cuando se abre el PR de promoción `develop → main` o un `hotfix/*`; ahí `e2e` y `lighthouse` son checks obligatorios.
- **Los PR hacia `develop` solo pasan `rapido`** (~25 s). `e2e`, `lighthouse` y CodeQL corren solo en los PR hacia `main`, o a mano con `gh workflow run ci.yml --ref <rama>` (obligatorio hacerlo antes de fusionar un PR de Dependabot que toque dependencias de la app).
- **En local, el agente corre `./scripts/check.sh --rapido` y las suites que toca el cambio.** `./scripts/check.sh` completo solo si el humano lo pide o para depurar un fallo del CI.
- **No se promueve a `main` con el E2E en rojo.** Un fallo en el PR de promoción se arregla con un `fix/*` hacia `develop` y la promoción se vuelve a ejecutar (como `develop` ya no ejecuta el E2E, un fallo aparece recién ahí: aceptado a cambio de velocidad).
- **Cualquier cambio de esta política** (qué checks son obligatorios en cada rama, o qué corre en cada PR) lo decide el humano y se refleja a la vez en `ci.yml`, la protección de ramas, este archivo, el ADR 0004 y `AGENTS.md`.

## Puertos locales (regla del humano, 2026-12-17)
El humano tiene otros proyectos abiertos a la vez que ocupan el 5173 y el 5174.
- **Desarrollo:** `npm run dev` usa siempre el **5391** y `npm run preview`, el **5392** (`vite.config.ts`, con `strictPort: true`: si está ocupado falla, no salta a otro). Origen del login de GitHub en local: `http://localhost:5391`.
- **Pruebas:** nunca puertos fijos. Cada suite pide uno libre con `getFreePort()` (`scripts/lib/free-port.mjs`) y lo pasa a Vite con `--strictPort`. Lo mismo aplica a cualquier suite nueva.
- **Prohibido** usar 5173, 5174 o cualquier otro puerto fijo en código, scripts o documentación nuevos. Para cambiar el 5391, el humano lo decide y se actualizan a la vez `vite.config.ts`, la OAuth App de GitHub y `ALLOWED_ORIGINS` en Vercel.
- **El CI no usa puertos fijos** (Lighthouse sirve `dist` como carpeta estática).

## Regla inquebrantable de aislamiento de red
- **NINGUNA prueba automatizada puede realizar peticiones reales a `api.github.com`, `github.com`, `youtube.com` (`youtube-nocookie.com`) ni `generativelanguage.googleapis.com`.**
- Usa siempre los simuladores locales deterministas del repositorio:
  - `scripts/lib/github-fixture.mjs` (`installFakeGithub`) para interceptar catálogo, OAuth, avatares y API de GitHub en contextos de Playwright.
  - `scripts/lib/fake-github-classes.mjs` (`createFakeGithubClasses` y `createFakeFetch`) para pruebas de servicios en Node y flujos con estado de repositorios, commits e Issues.
- **Aislamiento de caché entre casos:** cuando pruebes servicios que mantienen caché en memoria o en módulo (`githubCatalogService`, sesiones en `githubAuthService`), cada caso debe usar su propia cuenta/repositorio simulado o reiniciar explícitamente el estado para no contaminar pruebas posteriores ni depender del orden de ejecución.

## Cómo escribir las pruebas
- Estructura clara **AAA (Arrange, Act, Assert)**: prepara el escenario, ejecuta la acción observable y verifica el resultado concreto.
- Nombres descriptivos en español o inglés consistente que expresen la regla de negocio verificada (p. ej. `rechaza subida cuando detecta clave privada`, nunca `test2`).
- Evalúa el comportamiento observable (DOM accesible, llamadas recibidas por el fixture de GitHub, estado persistido), no detalles internos de implementación.

## Prohibiciones absolutas
- **Prohibido** borrar, comentar, saltar (`skip`) o debilitar aserciones para lograr que `./scripts/check.sh` o `npm test` pasen. Si una prueba existente contradice un requisito nuevo aprobado, explícalo primero y pide confirmación.
- **Prohibido** declarar una tarea como terminada sin haber ejecutado `./scripts/check.sh` (o sin informar explícitamente qué impidió correrlo).
- **Prohibido** escribir pruebas superficiales que únicamente comprueben «que no lanza error» sin verificar el estado o salida resultante.

## Pruebas inestables (flaky)
- Si una prueba falla de manera intermitente (tiempos de hidratación, animaciones o portales), no la reintentes hasta que pase por azar: corrige la espera determinista sobre el estado visible o regístrala en `docs/TASKS.md` avisando al equipo.

## Lecciones aprendidas
- 2026-11 · Fugas de red cuando existe `.env.local` durante el build de pruebas → Vite incrusta variables `VITE_*` presentes en `.env.local`; toda suite Playwright debe instalar `installFakeGithub` o interceptar orígenes externos antes de `page.goto()` para jamás contactar `api.github.com` real.
- 2026-11 · Pruebas deterministas de traducción nativa y vídeos embebidos en Chromium → Simular `window.Translator` mediante `context.addInitScript()` y bloquear la carga externa de `youtube-nocookie.com` comprobando en el DOM los atributos seguros del `<iframe>`.
