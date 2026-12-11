# Plan · 009 · CI en GitHub y pruebas de entorno

> Estado: aprobado
> Spec aprobada el 2026-12-10 junto con sus autorizaciones (workflows, protección de ramas, `docs/rules/testing.md`, `@axe-core/playwright`) y las respuestas propuestas: dominio de la preview de `develop` en `ALLOWED_ORIGINS` de Preview, línea base para accesibilidad y rendimiento, y carga de hasta 20 usuarios virtuales durante 2 minutos.

## Enfoque
Todo el trabajo cae en `scripts/`, `.github/` y `docs/`; **no se toca `src/` ni `api/`**. Por eso se hace en secuencia, sin subagentes ni worktrees. El CI reutiliza `scripts/check.sh` en vez de duplicar la lista de suites. Para eso se añade a `check.sh` el modo `--e2e`, y un PR que agregue una suite nueva la tendrá en CI sin tocar el workflow. La lógica pura que comparten el smoke (Node) y la carga (k6) va en un único módulo ES sin dependencias de Node, `scripts/lib/deploy-checks.mjs`, que se prueba con una suite unitaria dentro de `--rapido`. Lighthouse y k6 corren como acciones de GitHub, así que no entran en `package.json`. La única dependencia nueva es `@axe-core/playwright`.

**Ajuste a la spec que pido aprobar:** en C4, un `502 { error: 'upstream_unavailable' }` de `/api/skills-sh` significa que **skills.sh (un tercero)** está caído, no nuestro código. El smoke lo marcará como aviso y no como fallo. Cualquier otro 5xx sí hace fallar el smoke.

## Cambios por área
| Área | Archivos | Qué cambia |
|---|---|---|
| Sensor | `scripts/check.sh` | Nuevo modo `--e2e` (solo E2E). Se registran `test-deploy-checks.mjs` en `TEST_UNIT_CMD` y `test-a11y-axe.mjs` en `TEST_E2E_CMD`. |
| CI | `.github/workflows/ci.yml` (nuevo) | Jobs `rapido`, `e2e` y `lighthouse` en PRs hacia `develop`/`main` y en push a `develop`; `concurrency` cancela ejecuciones viejas del mismo PR; Node 22 (el que verifica las suites hoy); caché de npm y de los navegadores de Playwright. |
| CI | `scripts/ci-check-env.mjs` (nuevo) | Falla si existe `.env`/`.env.local` o alguna variable `VITE_*` en el entorno antes del build (C2). |
| Smoke | `scripts/lib/deploy-checks.mjs`, `scripts/smoke-deploy.mjs`, `.github/workflows/smoke-deploy.yml` (nuevos) | Funciones puras: validar cabeceras, clasificar respuestas de `api/*`, lista blanca de consola e `isProductionHost()`. El script usa `fetch` y Playwright contra la URL. El workflow se dispara con `deployment_status` y `state == 'success'`, y lee `environment_url`. |
| Carga | `scripts/load/api-load.js`, `.github/workflows/load-test.yml` (nuevos) | k6 con 2 escenarios (cacheable y rechazos), métrica propia de caché (`x-vercel-cache`) y umbrales de C5. Importa `isProductionHost()` de `deploy-checks.mjs`. El workflow (`workflow_dispatch` con `target_url`) aborta antes de k6 si el host es el de producción. |
| Accesibilidad | `scripts/test-a11y-axe.mjs`, `scripts/fixtures/a11y-baseline.json` (nuevos), `package.json` | Playwright + `@axe-core/playwright` con `installFakeGithub` y `enter-app.mjs`; portada, Catálogo, Componentes, Páginas y Clases a 1440 y 390 px. Compara por `id` de regla + selector contra la línea base. |
| Rendimiento | `lighthouserc.json` (nuevo), job `lighthouse` de `ci.yml` | `treosh/lighthouse-ci-action` sobre `vite preview` del build, perfil móvil, mediana de 3 ejecuciones. Presupuesto: rendimiento, LCP, CLS y peso del JS inicial. |
| Dependencias | `.github/dependabot.yml`, `.github/workflows/codeql.yml` (nuevos) | Dependabot semanal para npm y GitHub Actions con `target-branch: develop`, prefijo `chore(deps)` y agrupación de minor/patch (máximo 5 PRs abiertos). CodeQL `javascript-typescript` en PRs, push a `develop` y cada lunes. |
| GitHub | Protección de `develop` y `main` | Checks obligatorios `rapido`, `e2e` y `lighthouse` (`strict: false`, para no exigir rebasar en cada cambio). CodeQL no es obligatorio. Se conserva todo lo demás de la protección actual. |
| Vercel | Variable `ALLOWED_ORIGINS` de Preview **solo para la rama `develop`** | Nueva variable ligada a `gitBranch: develop` con el origen `https://codice-oauth-git-develop-suarezcaceres-projects.vercel.app`. No toca la variable general de Preview ni la de producción, y no hace falta leer (descifrar) los valores actuales. |
| Docs | `docs/rules/testing.md`, `AGENTS.md`, `docs/decisions/0004-ci-en-github-y-pruebas-de-entorno.md`, `features.json`, `TASKS.md`, `PROGRESS.md` | Niveles nuevos y regla de solo lectura contra despliegues, comandos nuevos (AGENTS.md sigue por debajo de 120 líneas) y ADR. |

## Pruebas
| Criterio | Tipo | Dónde y cómo se da por verde |
|---|---|---|
| C1 | CI | Job `rapido` en verde en el PR de esta rama. Una ejecución con un fallo provocado en un commit temporal demuestra que se pone en rojo; ese commit se revierte después. |
| C2 | CI + unit | Job `e2e` en verde en el PR; `ci-check-env.mjs` cubierto por casos en `test-deploy-checks.mjs`. |
| C3 | Verificación | `gh api repos/.../branches/{develop,main}/protection` muestra los 3 checks. |
| C4 | Unit + ejecución real | `test-deploy-checks.mjs` (cabeceras, clasificación de respuestas, lista blanca). `node scripts/smoke-deploy.mjs <url>` en verde contra la preview de esta rama, la de `develop` y producción (solo GET y OPTIONS). Primer `smoke-deploy.yml` en verde tras fusionar. |
| C5 | Unit + ejecución real | `isProductionHost()` en `test-deploy-checks.mjs`. Primera ejecución de `load-test.yml` contra la preview de `develop` **tras fusionar**, porque GitHub solo permite lanzar a mano workflows que ya están en la rama por defecto. Se adjunta el resumen al cierre. |
| C6 | CI | Job `lighthouse` en verde con el presupuesto definitivo. |
| C7 | E2E | `test-a11y-axe.mjs` en `check.sh` (local y job `e2e`). |
| C8 | Verificación | `dependabot.yml` validado por GitHub (pestaña Insights → Dependency graph) y CodeQL en verde en el PR. |
| C9 | Revisión | `revisor` comprueba la documentación. |

## Pasos
Cada paso deja `./scripts/check.sh --rapido` en verde y acaba en un commit (Conventional Commits).
1. **Rama:** `feat/009-ci-y-pruebas-de-entorno` desde `origin/develop`. Commit con la spec, el plan y `features.json` en `en_curso`.
2. **CI base (C1, C2):** modo `--e2e` en `check.sh`, `ci-check-env.mjs` y `ci.yml` con `rapido` + `e2e`. Push y **PR en borrador hacia `develop`** para ver el CI en Linux; se corrige lo que falle allí (mayúsculas en rutas, fuentes, tiempos) sin debilitar aserciones. Se demuestra el rojo con el commit temporal.
3. **Smoke (C4):** `deploy-checks.mjs` + `test-deploy-checks.mjs` (en `--rapido`), `smoke-deploy.mjs` y `smoke-deploy.yml`. Se ejecuta en local contra la preview de la rama, la de `develop` y producción.
4. **Accesibilidad (C7):** `npm i -D @axe-core/playwright`, la suite y la primera medición guardada como línea base. Lo que aparezca se anota en `TASKS.md`.
5. **Rendimiento (C6):** job `lighthouse` con las aserciones en `warn`. Con la medición real del CI se fija el presupuesto (medición actual con un margen del 10 % para absorber el ruido de los runners) y se pasa a `error`.
6. **Carga (C5):** `api-load.js` y `load-test.yml`. Variable `ALLOWED_ORIGINS` de Preview para la rama `develop` en Vercel.
7. **Dependabot y CodeQL (C8).**
8. **Documentación (C9):** `testing.md`, `AGENTS.md` y el ADR `0004`.
9. **Cierre:** `./scripts/check.sh` completo, `revisor` en un subagente limpio, PR de 5 secciones listo para revisar. **Tras tu fusión:** checks obligatorios en `develop` y `main` (C3; GitHub solo acepta checks que ya se ejecutaron), primer `load-test.yml` (C5), comprobación del primer `smoke-deploy.yml` y `features.json` → `hecho`.

## Riesgos
- **E2E en Linux:** el proyecto se prueba en Windows; pueden salir diferencias de mayúsculas, fuentes o tiempos. Mitigación: el paso 2 itera en el PR en borrador. Si una prueba es inestable, se corrige la espera o se registra en `TASKS.md` (nunca reintentar hasta que pase).
- **Duración:** las 12 suites + build pueden tardar unos 10 minutos por PR. `concurrency` evita ejecuciones acumuladas; con el repo público no consume cuota.
- **Ruido de Lighthouse en runners compartidos:** mediana de 3 ejecuciones y un margen del 10 %. Si aun así resulta inestable, se propone dejarlo como aviso y no como check obligatorio.
- **Checks obligatorios y bots:** los PRs de Dependabot y de `chore/skills-sh-snapshot` también tendrán que pasar el CI antes de fusionarse. Es lo que se busca, pero un E2E roto los bloquea.
- ~~**`deployment_status` corre el workflow del commit desplegado.**~~ Ver «Desvíos».
- **Fuera de alcance, pero detectado:** `sync-skills-sh.yml` y `.gitlab-ci.yml` usan Node 20, que ya no tiene soporte. Se anota en `TASKS.md`.

## Desvíos durante la implementación
- **2026-12-10 · Disparador del smoke (C4) · aprobado por el humano el 2026-12-11:** Vercel ya no crea GitHub Deployments en este repo (los únicos que hay son de GitHub Pages, de noviembre), así que `deployment_status` nunca se dispararía. Según la documentación de Vercel («Vercel for GitHub»), ahora envía `repository_dispatch` con tipos `vercel.deployment.*`; `smoke-deploy.yml` escucha `vercel.deployment.success` y lee la URL de `client_payload.url`. GitHub solo ejecuta `repository_dispatch` con el workflow de la rama por defecto (`develop`), así que el smoke usa el script de `develop` para cualquier despliegue (preview o producción). El texto de C4 en la spec y en `features.json` se actualizó con su aprobación.
- **2026-12-10 · Demostración del rojo en C1:** no hizo falta el commit temporal. La primera ejecución del CI falló de verdad en el job `e2e` (Typewriter en `test-effects-page.mjs`) y el check quedó en rojo, lo que demuestra el mecanismo; el job `rapido` usa el mismo `check.sh`, cuyo código de salida ≠ 0 marca el paso como fallido.
- **2026-12-11 · Lighthouse sobre `dist/` y con 5 ejecuciones:** se usa `staticDistDir` de Lighthouse CI en lugar de `vite preview`, que sirve lo mismo sin otro proceso, y la mediana sale de 5 ejecuciones en lugar de 3 por el ruido del runner.
- **2026-12-11 · Guardia de carga como lista de permitidos (revisión `revisor`):** `isProductionHost()` dejaba pasar la URL única de un despliegue de producción (`codice-oauth-<hash>-…`). La carga usa ahora `isAllowedLoadTarget()`: solo `localhost` y el alias de rama de una preview, nunca `main`. Además, el job `rapido` ejecuta `k6 inspect` para comprobar en cada PR que el script y su import compilan en k6.
- **2026-12-11 · Endurecimiento tras la revisión:** acciones de terceros fijadas a SHA (Lighthouse CI v12, setup-k6 v1.3.0), `persist-credentials: false` en todos los checkouts nuevos, el smoke exige `<main>` con encabezados (el `<title>` es estático), corta también `githubusercontent.com` y `ytimg.com` y solo tolera los rechazos de la CSP a `vercel.live`. CodeQL ya no cancela los análisis de `develop`.
- **2026-12-11 · Smoke disparado por el estado «Vercel» (aprobado por el humano):** `vercel.deployment.success` no llegó ni al desplegar `develop` ni producción. `smoke-deploy.yml` escucha ahora el evento `status` y elige la URL fija con `smokeUrlFor()`. Las previews de otras ramas quedan sin smoke automático.
