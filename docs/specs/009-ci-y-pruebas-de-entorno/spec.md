# Spec · 009 · CI en GitHub y pruebas de entorno (smoke, carga, rendimiento, accesibilidad, dependencias)

> Estado: aprobada

## Problema
Hoy todas las pruebas (`./scripts/check.sh`, 6 suites Node + 12 Playwright) corren **solo en la máquina de quien hace el commit**: el hook `pre-commit` ejecuta `--rapido` y las E2E dependen de que alguien se acuerde de lanzarlas. GitHub no ejecuta ninguna prueba (el único workflow es `sync-skills-sh.yml`) y las protecciones de `develop` y `main` no exigen ningún *status check*. Por eso:

- Un PR puede fusionarse en `develop` o promoverse a `main` sin que nadie haya corrido las E2E.
- Nadie comprueba el sitio **ya desplegado** (preview de `develop` o producción): cabeceras, funciones `api/*`, que la SPA monte.
- No hay pruebas de carga, rendimiento, accesibilidad automática ni vigilancia de dependencias.

El humano decidió **no aislar todavía el staging**: la preview de `develop` en Vercel sigue siendo el ambiente previo a producción, con la misma OAuth App. Por eso, toda prueba que corra contra un despliegue real debe ser **de solo lectura** (sin login ni publicación en el catálogo).

## Objetivo
Que cada PR quede verificado por GitHub antes de poder fusionarse, que cada despliegue se compruebe solo, y que existan pruebas de carga, rendimiento, accesibilidad y dependencias que hoy faltan.

## Alcance
- **Incluye:**
  - Workflow de CI en GitHub Actions con dos jobs (rápido y E2E) en cada PR hacia `develop` o `main`, y su registro como *checks* obligatorios en ambas ramas.
  - Prueba *smoke* de solo lectura contra cada despliegue de Vercel que termine bien (previews y producción).
  - Prueba de carga con k6 contra `api/*` de la preview de `develop`, lanzada a mano, que se niega a correr contra producción.
  - Lighthouse con presupuesto y auditoría de accesibilidad con axe-core en las páginas principales.
  - Dependabot (npm y GitHub Actions, PRs hacia `develop`), `npm audit` en CI y CodeQL.
  - Documentación: `docs/rules/testing.md`, `AGENTS.md` (comandos) y un ADR.
- **No incluye:**
  - Un staging aislado (catálogo `-staging`, OAuth App propia o dominio fijo): descartado por ahora por el humano.
  - Pruebas que inicien sesión con GitHub o escriban en el catálogo real.
  - Pruebas de carga contra producción, contra `github.com` o sostenidas contra `skills.sh` (servicio de terceros).
  - Arreglar las violaciones de accesibilidad o rendimiento que salgan en la primera medición (se registran como línea base y tareas, salvo que el humano pida lo contrario).
  - El linter (`LINT_CMD`), que sigue siendo tarea aparte en `TASKS.md`.

## Historias de usuario
- Como mantenedor, quiero que GitHub bloquee la fusión de un PR cuyas pruebas fallen, para no depender de mi máquina ni de mi memoria.
- Como mantenedor, quiero saber en minutos si un despliegue de Vercel quedó roto (página en blanco, cabeceras perdidas, `api/*` con 5xx), antes de promoverlo o de que lo vea alguien.
- Como mantenedor, quiero medir cuánto aguantan `api/skills-sh` y `api/github-oauth`, y si la caché del CDN absorbe las repeticiones, sin poner en riesgo producción ni a terceros.
- Como persona usuaria, quiero que el sitio siga siendo rápido y accesible aunque se añadan funcionalidades.

## Criterios de aceptación
- **C1 · CI rápido:** dado un PR hacia `develop` o `main` (o un push a `develop`), cuando se abre o se actualiza, entonces GitHub Actions ejecuta tipos, unitarias e integración (equivalente a `./scripts/check.sh --rapido`) más `npm audit --omit=dev --audit-level=high`, y el *check* queda en rojo si alguna parte falla.
- **C2 · CI E2E:** en el mismo PR, un job aparte hace `npm run build` y ejecuta las 12 suites Playwright de `check.sh` con Chromium; si falla, sube `shots/` como artefacto. Las suites siguen sin tocar `api.github.com`, `github.com` ni `youtube.com` reales (no hay `.env.local` ni variables `VITE_*` en CI, y una comprobación lo verifica antes de construir).
- **C3 · Checks obligatorios:** las protecciones de `develop` y `main` exigen los *checks* de C1 y C2 en verde para fusionar (verificable con `gh api .../branches/<rama>/protection`).
- **C4 · Smoke tras desplegar:** cuando el estado de commit «Vercel» termina con éxito en la punta de `main` o de `develop` (ajuste aprobado el 2026-12-11: Vercel no envía `deployment_status` ni `repository_dispatch` a este repo), un workflow ejecuta `scripts/smoke-deploy.mjs <url>` (también ejecutable en local), que comprueba en solo lectura: `/` responde 200 y la SPA monta su encabezado principal; cabeceras `X-Frame-Options: DENY`, `Content-Security-Policy` con `frame-ancestors 'none'` y `X-Content-Type-Options: nosniff`; sin errores de consola salvo una lista blanca documentada (barra de Vercel en previews); `/api/skills-sh` responde JSON y nunca 5xx; `OPTIONS /api/github-oauth` con un origen no permitido responde 403. Nunca inicia sesión ni llama a GitHub.
- **C5 · Carga en `api/*`:** existe `scripts/load/api-load.js` (k6) y un workflow manual que recibe la URL objetivo (por defecto la preview de `develop`) y **se niega a correr** si el host es el de producción (`codice-oauth.vercel.app`). Escenarios: (a) `api/skills-sh` con un conjunto fijo y pequeño de URLs, para medir la caché del CDN; (b) peticiones rechazadas (origen no permitido, parámetros inválidos, método no permitido) que se resuelven sin salir a terceros. Umbrales: p95 < 1000 ms, 5xx < 1 % y, en (a), al menos el 80 % de respuestas servidas desde caché (`x-vercel-cache: HIT`/`STALE`). Ningún escenario llama a `github.com`. El resumen queda como artefacto del workflow.
- **C6 · Rendimiento (Lighthouse):** en el CI de cada PR, Lighthouse audita la portada servida desde el build (`vite preview`) en perfil móvil con un presupuesto fijado a partir de la medición actual (puntuación de rendimiento, LCP, CLS y peso de JS inicial). El *check* falla si el PR empeora más allá del presupuesto.
- **C7 · Accesibilidad (axe-core):** una suite Playwright recorre la portada y los módulos principales (Catálogo, Componentes, Páginas y Clases) a 1440 y 390 px y falla ante violaciones `serious` o `critical` nuevas respecto de una línea base versionada.
- **C8 · Dependencias y código:** Dependabot abre PRs semanales hacia `develop` para npm y GitHub Actions; CodeQL (JavaScript/TypeScript) analiza cada PR hacia `develop`/`main` y una vez por semana.
- **C9 · Documentación:** `docs/rules/testing.md` describe los nuevos niveles (CI, smoke, carga, rendimiento, accesibilidad) y su regla de solo lectura; `AGENTS.md` incluye los comandos nuevos; un ADR `0004` recoge la decisión de CI y de no aislar el staging por ahora.

## Casos límite y errores
- **La preview de `develop` no está en `ALLOWED_ORIGINS`:** `api/skills-sh` responde 403 a su propia página. El smoke lo acepta (403 controlado, no 5xx) pero lo avisa; el escenario (a) de carga no puede medir la caché hasta que el humano añada ese dominio en Vercel (ver preguntas abiertas).
- **Despliegues del bot `chore/skills-sh-snapshot` y de Dependabot:** también pasan por CI y smoke; no hay excepción.
- **Vercel tarda o falla:** el smoke solo corre con el estado «Vercel» en `success`; un despliegue fallido ya lo marca Vercel.
- **Prueba E2E inestable en CI:** no se reintenta hasta que pase; se corrige la espera o se registra en `TASKS.md` (`docs/rules/testing.md`).
- **`npm audit` con un aviso alto en una dependencia de desarrollo:** no bloquea (solo `--omit=dev`); Dependabot propone la subida.
- **Alguien lanza la carga con la URL de producción:** el workflow y el script abortan antes de enviar ninguna petición.

## Preguntas abiertas
1. **`ALLOWED_ORIGINS` de Preview:** ¿añades el dominio `https://codice-oauth-git-develop-suarezcaceres-projects.vercel.app` a `ALLOWED_ORIGINS` (solo entorno Preview) en Vercel? Solo afecta a la lectura de `skills.sh`; el login seguiría sin funcionar en la preview porque la OAuth App no tiene esa Redirect URI. Sin esto, C5 (a) no puede medir la caché.
2. **Línea base de accesibilidad y rendimiento:** propuesta = la primera medición se versiona como línea base y lo que salga se registra en `TASKS.md`; C6 y C7 solo fallan si un PR **empeora**. ¿Te parece, o prefieres arreglar en esta misma spec lo que aparezca?
3. **Intensidad de la carga:** propuesta = subir hasta 20 usuarios virtuales en 2 minutos (unas 2 000–4 000 peticiones), suficiente para ver la caché y la latencia sin gastar cuota de Vercel. ¿Algún límite distinto?

## Autorizaciones que pide esta spec (zonas blindadas)
- **Workflows CI/CD:** crear `.github/workflows/ci.yml`, `smoke-deploy.yml`, `load-test.yml`, `codeql.yml` y `.github/dependabot.yml`.
- **Protección de ramas en GitHub:** añadir los *checks* obligatorios a `develop` y `main`.
- **`docs/rules/testing.md`:** añadir los niveles nuevos.
- **Dependencia npm de desarrollo:** `@axe-core/playwright` (C7). Lighthouse (`treosh/lighthouse-ci-action`) y k6 (`grafana/setup-k6-action`) corren como acciones de GitHub y no entran en `package.json`.
