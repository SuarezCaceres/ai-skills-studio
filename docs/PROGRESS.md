# Progreso

> Bitácora entre sesiones. Cada sesión **añade** una entrada al principio (la más reciente arriba).
> Su objetivo es que la siguiente sesión, que no recuerda nada, sepa dónde retomar.

<!-- Formato:
## AAAA-MM-DD · agente (Claude Code / Antigravity) · rama
- **Hecho:** qué se completó (con referencia a commits o PR)
- **Verificación:** resultado de ./scripts/check.sh
- **Pendiente:** qué queda y el siguiente paso concreto
- **Problemas:** errores, dudas o decisiones que necesitan al humano
-->

## 2026-12-18 · Claude Code · chore/cierre-sesion-2026-12-18
- **Hecho:** promoción #90 fusionada en `main` (smoke de producción 6/6). Antes falló su E2E porque el globo del pie se pintaba un fotograma sin colocar; corregido en #92. Snapshot de skills.sh fusionado (#91).
- **Verificación:** `ci.yml` completo en verde en #92 y en #90.
- **Pendiente (humano, para otra sesión):** (1) dos reglas de rate limit en el dashboard de Vercel (guía en `docs/catalog-setup.md`); (2) login local con el puerto 5391 (pasos en `TASKS.md`); (3) revisión visual de producción: portada (el fondo aparece un instante después) y pie en móvil.
- **Pendiente (con aprobación):** linter, feature `001` (spec y plan), fijar por SHA las acciones de `sync-skills-sh.yml`.
- **Problemas:** ninguno abierto.

## 2026-12-17 · Claude Code · chore/cierre-opcionales
- **Hecho:** tareas opcionales con 3 subagentes: globo de Codex a 390 px (#86), rendimiento móvil de la portada (#87, presupuesto Lighthouse endurecido a 0,65), auditoría de la 003 y guía de rate limit (#85). `.gitlab-ci.yml` eliminado (#83) y staging aislado descartado (#84).
- **Verificación:** `check.sh --rapido` y `ci.yml` completo en verde en cada rama antes de fusionar.
- **Pendiente:** promover `develop` → `main` (humano); reglas de rate limit en el dashboard de Vercel; login local con el puerto 5391; feature `001` (requiere aprobar spec y plan).
- **Problemas:** una de las 5 ejecuciones de Lighthouse en CI salió con 0,53; el presupuesto usa la mediana. Vigilar si el límite de 0,65 da falsos fallos.

## 2026-12-17 · Claude Code · chore/vite-8
- **Hecho:** PR #80 fusionado en `main` (smoke de producción 6/6). Migración a Vite 8 + plugin-react 6 (#81): `rolldownOptions.output.codeSplitting.groups` en lugar de `manualChunks`, `esbuild` como devDependency (15 scripts lo importan).
- **Verificación:** `check.sh --rapido` OK; `ci.yml` manual en la rama: rapido, e2e y lighthouse en verde.
- **Pendiente:** promover `develop` → `main` (humano); login local con el puerto 5391; `.gitlab-ci.yml`; staging.
- **Problemas:** ninguno. Aviso inofensivo de Vite sobre el import sin extensión de `./api/skills-sh` en la config.

## 2026-12-17 · Claude Code · `chore/cierre-tareas-agente`
- **Hecho:** cuatro tareas del agente, en PRs separados con su E2E completo lanzado a mano antes de fusionar (los PR a `develop` ya no lo corren): `lucide-react` 1.x con icono `Github` propio (#74), TypeScript 7 con `--ignoreConfig` (#75), accesibilidad con la línea base de 62 a 0 (#76) y la suite Playwright de la banda 008 con 130 comprobaciones (#77). Dos subagentes en worktrees aislados hicieron la 008 y la accesibilidad; las migraciones las hizo el orquestador. Tras fusionar, TypeScript 7 y `lucide-react` 1.x se verificaron juntos (`npm ci`, build y `--rapido`). Antes: puerto fijo 5391 para el servidor de desarrollo (#72) y tabla de qué prueba corre en cada momento (#71); los PR a `develop` solo ejecutan `rapido`.
- **Verificación:** E2E completo de cada rama en verde; la suite de accesibilidad pasa con 0 violaciones.
- **Pendiente:** promoción a `main` (la fusiona el humano); revisión visual humana; pasos manuales del login de GitHub con el puerto 5391; globo de Codex a 390 px; vigilar la vista «Códice» de la suite de accesibilidad.
- **Problemas:** la suite de accesibilidad dio un fallo intermitente en local mientras corrían otros procesos.

## 2026-12-17 · Claude Code · `chore/cierre-sesion-dependabot`
- **Hecho:** el humano promovió a `main` (#60, con `e2e` en verde) y producción pasa el smoke 6/6. Fusionados en `develop` los PRs de Dependabot de bajo riesgo (#62, #63) y los de `motion` 15 (#66) y `@vitejs/plugin-react` 5.2 (#67), y el snapshot de skills.sh (#61). Como los PR a `develop` ya no ejecutan el E2E, se lanzó `ci.yml` a mano (`workflow_dispatch`) sobre cada rama de Dependabot antes de fusionar: los 4 pasaron `e2e`. Cerrados con «ignorar versión mayor» Vite 8 (#64) y TypeScript 6 (#65), que fallan por conflicto de dependencias y `TS5112`.
- **Pendiente:** promover `develop` a `main` con lo anterior (el humano fusiona); migraciones de Vite, TypeScript y `lucide-react` en `TASKS.md`; revisión visual de animaciones tras `motion` 15.
- **Problemas:** al aprobar workflows del #61 aprobé también ejecuciones viejas de la rama del bot (solo CI sobre commits ya superados).

## 2026-12-11 · Claude Code · `chore/cierre-009`
- **Hecho:** tras fusionar el #55, el despliegue de `develop` (`bd75cd3`) lanzó solo el smoke y pasó 6/6; C4 → `pasa: true` y la 009 → `hecho` (9/9).
- **Pendiente:** el PR #44 del snapshot (aprobar los workflows del PR); revisar los PRs de Dependabot #46–#51; promover `develop` a `main` para que `main` reciba el #55 (el smoke ya corre desde `develop`, no urge); tareas nuevas en `TASKS.md` (accesibilidad, rendimiento móvil, rate limit, `.gitlab-ci.yml`, staging).

## 2026-12-11 · Claude Code · `ci/smoke-por-estado-vercel`
- **Hecho:** el humano fusionó el #52, el #53 y la promoción #54 (`c5fbb31`) a `main`; smoke manual de producción 6/6. Vercel no envió `repository_dispatch`, así que el smoke pasa a dispararse con el estado de commit «Vercel» en la punta de `main` o `develop` (`smokeUrlFor()`, 2 pruebas nuevas).
- **Verificación:** `test-deploy-checks.mjs` 21/21.
- **Pendiente:** confirmar el primer smoke automático (C4); el PR #44 del snapshot espera «Approve workflows to run»; revisar los PRs de Dependabot (#46–#51).
- **Problemas:** las ejecuciones `pull_request` del PR del bot quedan en `action_required`.

## 2026-12-11 · Claude Code · `fix/guide-showcase-pausa-flaky`
- **Hecho:** el humano fusionó el PR #45 (009) en `develop` (`93abe19`). **C3:** `rapido`, `e2e` y `lighthouse` pasan a ser checks obligatorios en `develop` y `main` (ligados a la app de GitHub Actions; el resto de la protección queda igual). **C5:** primera prueba de carga contra la preview de `develop`: 2 314 peticiones en 2 min, p95 82 ms, 0 % de 5xx, 99,6 % servidas desde la caché del CDN y 100 % de rechazos con el código esperado. **C8:** Dependabot abrió 6 PRs hacia `develop` (#46–#51) y su CI corre. **C4:** `smoke-deploy.yml` funciona (6/6 con un `repository_dispatch` lanzado a mano, y `api/skills-sh` ya responde 200 en la preview de `develop` gracias a la variable nueva), pero Vercel no envió el evento al desplegar. El CI del push a `develop` falló en `test-guide-showcase.mjs` C11 («en pausa el relleno no avanza», 0,10 → 0,43): la primera lectura de `scaleX` podía ser de un fotograma viejo en el runner. Ahora se espera a que dos lecturas seguidas coincidan; la aserción no cambia.
- **Verificación:** `test-guide-showcase.mjs` 357/357 en local.
- **Pendiente:** C4 (eventos de Vercel, paso humano); CI del PR #44 del snapshot (cambio en `sync-skills-sh.yml`, requiere aprobación); revisar los PRs mayores de Dependabot. Detalle en `TASKS.md`.
- **Problemas:** con los checks obligatorios, el PR #44 del bot queda bloqueado hasta que se resuelva la tarea de `sync-skills-sh.yml`.

## 2026-12-10 · Claude Code · `feat/009-ci-y-pruebas-de-entorno`
- **Hecho:** spec y plan de la **009** aprobados (CI en GitHub y pruebas de entorno; el humano decidió **no aislar el staging**, ADR `0004`). `ci.yml` con los jobs `rapido` (`check.sh --rapido` + `npm audit --omit=dev --audit-level=high`), `e2e` (`check.sh --e2e`, modo nuevo) y `lighthouse` (portada móvil, mediana de 5, presupuesto en `lighthouserc.json`); `scripts/ci-check-env.mjs` impide construir con `.env*` o `VITE_*`. Smoke de solo lectura tras cada despliegue (`smoke-deploy.mjs` + `smoke-deploy.yml`, con `repository_dispatch` `vercel.deployment.success`: Vercel ya no crea GitHub Deployments en este repo, así que `deployment_status` nunca llegaba; desvío del plan aprobado por el humano). Carga con k6 (`scripts/load/api-load.js` + `load-test.yml`, manual, rechaza producción). Suite `test-a11y-axe.mjs` con línea base de 62 violaciones. Dependabot hacia `develop` y CodeQL. Comprobaciones puras compartidas en `scripts/lib/deploy-checks.mjs` con `test-deploy-checks.mjs` (17 pruebas) en `--rapido`. Dependencia nueva autorizada: `@axe-core/playwright`. En Vercel se creó `ALLOWED_ORIGINS` de Preview **solo para la rama `develop`** con su propio origen (no se tocó la general ni la de producción).
- **Verificación:** `./scripts/check.sh` completo en verde en local. En el PR #45, `rapido`, `e2e` y `lighthouse` en verde en Linux. El primer `e2e` falló en `test-effects-page.mjs` (Typewriter): sin GPU el runner escribe ~4 veces más lento y la espera de 15 s se agotaba; subió a 30 s sin tocar aserciones. CodeQL marcó 2 alertas en `smoke-deploy.mjs` (escape incompleto y texto remoto escrito en el resumen) y se corrigieron. Smoke manual: producción 6/6; preview de `develop` 5/6 + aviso (403 de `api/skills-sh` hasta que se redespliegue con la variable nueva).
- **Pendiente:** tras fusionar el PR #45: checks obligatorios en `develop` y `main` (C3), primera prueba de carga (C5) y comprobar el primer smoke automático (C4). Tareas nuevas en `TASKS.md`: accesibilidad, rendimiento móvil (≈ 0,50), rate limit en `api/*`, Node 20 en workflows viejos y staging aislado.
- **Problemas:** ninguno abierto. El rendimiento móvil de la portada es bajo (LCP ≈ 5,7 s); el presupuesto solo evita que empeore.

## 2026-12-06 · Claude Code · `chore/cierre-008-footer`
- **Hecho:** revisión de ramas, worktrees y commits pendientes. La 008 (`feat/footer-codice-crew`) tenía 2 commits solo en local y 27 de retraso: se rebasó sobre `main` (conflictos en `PROGRESS.md` y `check.sh`, conservando ambas partes) y se abrió el PR #40. Se fusionó el PR #39 (Git Flow) en `develop` y después el #40. El #40 volvió a chocar en `PROGRESS.md` y, como `guard.sh` bloquea todo push forzado, se fusionó `develop` dentro de la rama (`1ffdd67`) en lugar de rebasarla. Primera promoción `develop` → `main` (PR #41, merge commit `d54d4a3`). Limpieza: 2 worktrees, la rama `backup/ai-agents-3d-strip` y 3 ramas remotas fusionadas. La 008 pasa a `hecho`.
- **Verificación:** `./scripts/check.sh` completo en verde sobre la rama del footer rebasada y otra vez sobre `develop` (`a595ac5`). Revisión manual del *preview* de `develop` a 1440 y 390 px: banda con 12 letras y 5 logos, sin desborde; en consola solo aparece el bloqueo por CSP de la barra de Vercel, que existe solo en los *previews*.
- **Pendiente (próxima sesión, detalle en `TASKS.md`):** (1) suite Playwright de la banda 008 en 4 anchos · agente; (2) pasos manuales de seguridad: OAuth App solo para `localhost:5173`, revisar `ALLOWED_ORIGINS` en Vercel y decidir el hueco residual de `importLessons` · humano; (3) OAuth en el *preview* de `develop`: añadir su dominio a `ALLOWED_ORIGINS` y a una Redirect URI, o aceptar que ahí no se inicie sesión · humano. `main` lleva un merge commit de promoción que `develop` no tiene: es lo esperado en Git Flow.
- **Problemas:** ninguno abierto.

## 2026-12-06 · Claude Code · `chore/flujo-ramas-develop`
- **Hecho:** se adopta **Git Flow** con la rama de integración `develop` (ADR `0003`). Se crea `develop` desde `main` y se borra `testing`, que estaba 190 commits atrás y sin uso. La regla queda escrita en `docs/rules/general.md`, `AGENTS.md`, `README.md` y en las skills `spec-plan-code`, `orquestador-general`, `revisor` y `github-workflow-standards`. Los hooks `.githooks/pre-push` y `.claude/hooks/guard.sh` bloquean el push directo a `develop`. `sync-skills-sh.yml` ya no empuja a `main`: mantiene un PR `chore/skills-sh-snapshot → develop`. En GitHub, `develop` es la rama por defecto, `main` y `develop` quedan protegidas y se permite que Actions cree PRs.
- **Verificación:** `./scripts/check.sh --rapido` (hook de commit).
- **Pendiente:** fusionar este PR en `develop` y hacer la primera promoción a `main`; configurar OAuth para la preview de `develop`; rebasar `feat/footer-codice-crew` sobre `develop`.
- **Problemas:** ninguno.

## 2026-12-05 · Claude Code · `feat/footer-codice-crew`
- **Hecho:** nueva banda final de la portada (`src/components/footer/`: `CodiceCrewBand.tsx`, `codiceCrewBand.css`, `crewMath.ts`), montada con `React.lazy` justo debajo del `footer.closing` de `App.tsx` (el pie del kit mide 2 pantallas fijas, por eso no se anida dentro) y pegada a él con margen negativo. Adapta el componente «Doodle Crew Footer» de 21st.dev: la palabra gigante pasa a ser «CÓDICE STUDIO» y los personajes se sustituyen por los logos sueltos (sin recuadro) de `src/assets/ai-icons/`, cada uno con su movimiento por las letras: Claude Code y OpenCode dan saltitos por el borde, Codex rueda por el suelo delante, Gemini flota y se lanza en picado y DeepSeek nada en ondas. La letra sobre la que cae uno se hunde (Web Animations API), el puntero los asusta, un clic o Enter los hace saltar con voltereta y frase, y los garabatos pasan a símbolos de código en cian y pizarra. En móvil la palabra se parte en dos líneas; con `prefers-reduced-motion` los logos quedan quietos. Suite `scripts/test-footer-crew.mjs` (18 pruebas) en `check.sh --rapido`. `features.json` 008 en `revision`.
- **Verificación:** `./scripts/check.sh --rapido` verde; build OK con chunk inicial por debajo de 350 kB y banda en chunk aparte de ~19 kB; comprobación manual con Playwright a 1440 y 390 px (sin desbordes ni errores de consola; clic y Enter abren el globo). No se ejecutó la suite E2E completa.
- **Pendiente:** revisión humana y PR. Falta una suite Playwright que cubra la banda (4 anchos). Las tiras `AiAgents3DStrip.tsx` y `aiAgents3D.css` de la otra sesión nunca se commitearon: solo sobreviven en un stash huérfano, anclado en la rama local `backup/ai-agents-3d-strip`.
- **Problemas:** el humano escribió «codebase studio» y se interpretó como «Códice Studio» (nombre real del proyecto). «Dixfig» se interpretó como DeepSeek; se usaron los 5 iconos que existían. Tras la primera revisión se quitaron las fichas cuadradas 3D por petición del humano (los logos deben ir sueltos y moverse junto a las letras) y se redujo el hueco con el pie.

## 2026-12-04 · Claude Code (`Orquestador General`) · `chore/integracion-seguridad-y-007`
- **Hecho:** con 5 agentes en worktrees disjuntos, integrados en una sola rama:
  - **Seguridad, build y dev (`fix/security-build-dev`):** el plugin `strip-kit-html` quita ~110 HTML de laboratorio de `dist/assets/`; el middleware de desarrollo valida la ruta (403 ante `..`, `%2e%2e`, `%2f`, nulos); se retira `server.host: true`; cabecera `Content-Security-Policy: frame-ancestors 'none'` en `vercel.json` y en los servidores de Vite.
  - **Seguridad, OAuth y datos locales (`fix/security-auth-gdpr`):** `code_verifier` PKCE obligatorio y `redirect_uri` atado al `Origin` en `api/github-oauth.ts`; el borrado GDPR barre todas las claves de la app y es accesible sin sesión (botón «Borrar mis datos locales» en el pie, con confirmación); `ErrorBoundary` en `main.tsx`.
  - **Seguridad, catálogo (`fix/security-catalog-data`):** la autoría sale del dueño del repositorio; una skill sin `SKILL.md` se muestra «sin verificar» (antes parecía limpia); en el *anchor squatting* gana el Issue del dueño real. La importación JSON ya no tenía hueco explotable (se añadieron pruebas que lo fijan).
  - **Cierres de la 007 (`fix/007-cierres-menores`):** pruebas de «Reintentar» tras un error de carga y de movimiento reducido, plantillas sin `h1` dentro de la modal, y `test-effects-page` / `test-pages-page` en `docs/rules/testing.md` (autorizado).
  - **Estabilidad (`chore/estabilidad-pruebas`):** `scripts/lib/free-port.mjs` (`getFreePort()`) en 14 suites y capturadores; esperas deterministas en el Datepicker y en la entrada a Códice de `test-lessons.mjs` (la causa era un clic perdido tras `waitForTimeout(300)`).
  - **Integración:** las 3 suites de seguridad nuevas se registran en `check.sh`; `test-lessons` y `test-lessons-share` distinguen «Borrar» del botón nuevo «Borrar mis datos locales» sin quitar comprobaciones.
- **Verificación:** `./scripts/check.sh` completo en **exit 0**. Chunk inicial 325,0 kB.
- **Pendiente:** pasos manuales de la tarea de seguridad en `TASKS.md` (OAuth App de `localhost`, `ALLOWED_ORIGINS` en Vercel, `curl -I` tras el despliegue). El `ErrorBoundary` y el botón del pie no tienen prueba E2E.
- **Problemas:** ninguno abierto.

## 2026-11-27 · Claude Code · `chore/cierre-007-paginas`
- **Hecho:** el humano fusionó el PR #36 (`c81335f`), que integra la 006, `feat/hero-forge` y la 007; GitHub marcó el #35 como fusionado al ir incluido. La 006 y la 007 pasan a `hecho` en `features.json` y salen de «En curso» en `TASKS.md`. Se borran los worktrees y ramas de la 007 y de la integración.
- **Pendiente:** `npm install` en la carpeta principal (llega `motion`). Decidir qué hacer con las ramas y worktrees de otras sesiones (`feat/hero-forge`, `feat/orbital-ai-agents`, `feat/006-efectos-estilos-animaciones`) y con los cambios sin commitear de la carpeta principal (`InformativeLandingSection.tsx`, `AiAgents3DStrip.tsx`, `aiAgents3D.css`, `src/assets/ai-icons/`).
- **Problemas:** ninguno.

## 2026-11-27 · Claude Code (`Orquestador General`) · `chore/integracion-efectos-hero-forge-paginas`
- **Hecho:**
  - **007 · Páginas de referencia** (spec y plan aprobados tras una sesión de *grilling*; rama `feat/006-paginas-de-referencia`, renumerada a 007 porque otra sesión abrió en paralelo la 006 de efectos). Fase 0 de contratos (`pageIds`, catálogo, registro y ruta `paginas`), Fase 1 en 4 sub-worktrees (galería y modal, 6 plantillas, clases y pruebas) e integración: miniaturas con `capture-pages.mjs`, `skillsShService` diferido en `App.tsx` (chunk inicial 350,4 → 340,3 kB) y arreglos de foco al cerrar la modal. Revisor independiente: REQUEST_CHANGES (icono violeta, ↑/↓ en zonas con scroll, lección en `docs/rules/`) y corregido; la lección de `main > section` la autorizó el humano.
  - **Integración en una sola rama** de la 006 de efectos (PR #35), `feat/hero-forge` (que ya contiene `feat/orbital-ai-agents`) y la 007. Conflictos resueltos en `features.json`, `check.sh`, `ARCHITECTURE.md`, `NavbarActiveSkill.tsx` (se adopta la barra Notch de hero-forge; «Páginas» queda en los módulos) y `lessons/pickers.tsx`.
  - **Suites adaptadas a hero-forge** (sin quitar aserciones): `scripts/lib/enter-app.mjs` (entrar a los módulos por el pie y pulsar el botón del modal de acceso) en 12 scripts; `test-interactions-playwright.mjs` reescrita para la portada nueva; `test-guide-showcase.mjs` desactiva WebGL2 (el fondo saturaba el hilo al adelantar el reloj simulado; fallaba también en hero-forge sola). C1 y C11 de la 007 ajustados con aprobación del humano.
- **Verificación:** `./scripts/check.sh` completo en **exit 0** con las variables del simulador. Chunk inicial 323,0 kB.
- **Pendiente:** revisión humana y fusión del PR de integración; al fusionarlo, cerrar el PR #35 (queda incluido) y borrar `feat/006-paginas-de-referencia`, `feat/hero-forge` y `feat/orbital-ai-agents` si ya no hacen falta.
- **Problemas:** `motion` (dependencia de hero-forge) no está en el `node_modules` del repo principal: tras fusionar hay que ejecutar `npm install`. Los cambios sin commitear de la carpeta principal (`InformativeLandingSection.tsx`, `AiAgents3DStrip.tsx`, `aiAgents3D.css`, `src/assets/ai-icons/`) son de otra sesión y no entran en esta integración.

## 2026-11-27 · Claude Code (`Orquestador General`) · `feat/006-efectos-estilos-animaciones`
- **Hecho:**
  - Spec y plan de la **006** aprobados por el humano (pestaña «Efectos» dentro de Componentes; 8 estilos + 10 animaciones; prompt en español copiable).
  - **Fase 0 (`31f3be9`):** contrato `kind`/`nickname`/`prompt`, categorías `Estilos`/`Animaciones`, segundo `glob` sobre `src/components/effects/` y metadatos en `src/data/effects/`.
  - **Fase 1 (4 subagentes en el mismo árbol, archivos disjuntos, sin worktrees):** 8 estilos (`913c8e3`), 10 animaciones + `ReplayFrame` (`457a87e`), pestañas/lista/detalle con «Prompt para tu IA» y selector de clases agrupado (`582ada9`), suite `test-effects-page.mjs` + alta en `check.sh` (`d5ce68f`).
  - **Integración:** 18 miniaturas ≤ 40 KB (`0be3554`; Grain texture atenúa el grano solo en la captura). Revisión `revisor`: APPROVE; corregidos la espera superficial de C2, el avatar no redondo del Shimmer, la comprobación de remontaje de «Repetir», el código de demos fuera del chunk inicial, un botón «Pausar cinta» en el Marquee (WCAG 2.2.2) y nombres alineados con la spec.
- **Verificación:** `./scripts/check.sh` completo en `exit 0`; `test-effects-page.mjs` 139/139. Chunk inicial idéntico a `main` (349 905 B, medido compilando `main` aparte).
- **Pendiente:** revisión humana y fusión del PR; añadir la suite a la tabla de `docs/rules/testing.md` (requiere permiso).
- **Problemas:** el agente de animaciones se cortó por el límite de uso y se retomó sin perder trabajo. Otra sesión trabaja en la portada en esta misma carpeta (`InformativeLandingSection.tsx`, `AiAgents3DStrip.tsx`, `aiAgents3D.css`, `src/assets/ai-icons/` sin commitear): no se incluyó en la 006.

## 2026-11-27 · Claude Code · `fix/test-interactions-env`
- **Hecho:**
  - `test-interactions-playwright.mjs` fallaba en cualquier carpeta sin `.env.local` (worktrees, clones limpios): servía el `dist/` de `npm run build`, que sin `VITE_CATALOG_REPO` muestra «El catálogo no está configurado», y la suite espera «Nadie del equipo ha subido skills todavía».
  - Las cuatro suites que servían el `dist/` compartido (`test-interfaces-playwright`, `test-interactions-playwright`, `test-components-page` y `verify-laptop-showcase`, esta fuera de `check.sh`) compilan ahora su propio dist en un directorio temporal con las variables del simulador (`TEST_CATALOG_REPO`, `TEST_CLIENT_ID`, `TEST_OAUTH_URL` de `scripts/lib/github-fixture.mjs` y `VITE_SKILLS_SH_PROXY_URL` vacía), igual que `test-catalog-integration`, `test-components-assign`, `test-lessons`, `test-lessons-share` y `test-skills-sh-page`. `verify-laptop-showcase` ya no reutiliza un `dist/` antiguo ni compila en el `dist/` de producción.
  - `npm run build` sigue en `check.sh` como verificación del build de producción; ninguna suite depende ya de él ni de `.env.local`.
- **Verificación:** antes del arreglo, `npm run build && node scripts/test-interactions-playwright.mjs` fallaba en este worktree. Después, `./scripts/check.sh` completo en `exit 0` (328 s, sin variables `VITE_*` en el entorno ni `.env.local`); `verify-laptop-showcase.mjs` en `exit 0`. Cada suite suma un build de ~7,5 s.
- **Pendiente:** revisión humana y fusión del PR.
- **Problemas:** los directorios temporales de las suites (`%TEMP%/ai-skills-studio-*-e2e`) y los puertos son fijos, así que `check.sh` en paralelo en varios worktrees sigue chocando.

## 2026-11-26 · Claude Code (`Orquestador General`) · `feat/005-guia-vs-sin-guia`
- **Hecho:**
  - Spec y plan de la 005 ampliados con el rediseño en espejo **C8–C12** (aprobados por el humano) y rebase de la 005 sobre la 004 final (conflictos solo documentales).
  - **Fase 0 (`56c1dca`):** `GuideCaptureFrame` extraído; esqueletos de `GuideMediaSlot` y `GuideModePanel` con contrato de DOM; reloj con tiempo restante (al reanudar se espera solo lo que falta); maquetación en espejo con CSS propio en el chunk diferido; excepción del halo en `docs/rules/frontend.md`.
  - **Fase C (3 worktrees en paralelo):** escenario con círculo, anillo y píldora (`wt1`, `73a5a75`), texto del modo y tarjeta de barras (`wt2`, `41fa86d`) y suite C8–C12 (`wt3`, `2cdcf64`).
  - **Captura con tipografía real:** `capture-guide-showcase.mjs` carga ahora Geist y Geist Mono desde Google Fonts (falla si no llegan; `--fuentes-de-reserva` para trabajar sin conexión). `catalogo.webp` regenerado (58,9 KB) y C6b actualizado (se cumple tras la 004).
  - **Integración (`5ec931a`):** `#guia` crece más allá de una pantalla en escritorio (el kit la fijaba a 708 px de contenido y se montaba sobre `#inspector`); círculo con superficie plana (sin degradado decorativo).
- **Verificación:** `./scripts/check.sh` completo en `exit 0` con las variables del simulador (`test-guide-showcase.mjs` 356/356). Chunk inicial 349,7 kB (C6b en verde).
- **Pendiente:** fusionar el PR #32 de la 004; rebasar la 005 sobre `main` y abrir su PR de 5 secciones con squash.
- **Problemas:** `git worktree remove` borró parte del `node_modules` compartido a través de la junction (reparado con `npm install`, lockfile intacto). `test-interactions-playwright.mjs` depende de `.env.local` (anotado en `TASKS.md`).

## 2026-11-27 · Claude Code · `feat/004-retiro-workspace-inspector-codigo` (seguimiento tras PR #31)
- **Hecho:**
  - La 004 ya se fusionó en `main` con el PR #31 (merge `309be17`, sin *squash*, así que `0505bc5` con tipo `test` quedó en `main`). Estos cambios van en un PR de seguimiento.
  - `fix(landing)`: con la Geist Mono real, la fila de métricas de la ficha del portátil (`ComputerLightBeamShowcase.tsx`) llevaba la portada a `scrollWidth` 403 a 390 px; ahora envuelve y se limita al ancho (390 a 390 px, sin desbordes a 768/1024/1440). `test-interfaces-playwright.mjs` añade una comprobación con texto más ancho (las suites sirven Google Fonts vacías) que fallaba antes del arreglo.
  - `.playwright-mcp/` ignorada en `.gitignore`.
- **Verificación:** `./scripts/check.sh` completo en `exit 0`. Un intento falló porque otro proceso ocupaba el puerto `5190` de `test-lessons.mjs`, y otro por la prueba intermitente `Datepicker: Enter elige el día y cierra`, que pasa 3/3 aislada y queda registrada en `docs/TASKS.md`.
- **Pendiente:** revisión humana y fusión del PR de seguimiento.
- **Problemas:** ejecutar `check.sh` a la vez en varios worktrees provoca choques de puertos fijos (`5185`–`5190`).

## 2026-11-27 · Antigravity (`Orquestador General`) · `feat/004-retiro-workspace-inspector-codigo`
- **Hecho:**
  - Ejecución de **Fases 0–3** de `004-retiro-workspace-inspector-codigo` (`docs/specs/004-retiro-workspace-inspector-codigo/{spec.md,plan.md}`):
    - **Fase 0:** creación de `src/utils/skillAuditHelpers.ts` (frontmatter YAML, rutas seguras, límites binarios/512 KB y auditoría estructural) y contratos aditivos en `src/types/{skillsSh,catalog}.ts`.
    - **Fase 1 (3 worktrees paralelos Zero-Conflict):** desacoplamiento de `AuditBadge.tsx`, descarga bajo demanda fijada a `commitSha` en `FilesPanel.tsx` con re-auditoría automática y vista previa `skills.sh` en `SkillDetailPage`/`CatalogDetailRoute`; reemplazo de «Abrir en Workspace» por «Inspeccionar» en `SkillsShCard`/`SkillsShPage`; reorientación de portada (`InformativeLandingSection`, `ComputerLightBeamShowcase`) y `NavbarActiveSkill.tsx` (retirando `estudio`/`modelos-ia`/`evidencias`, añadiendo manejo React del menú móvil y apuntando `.nav__actions a.btn--primary` a `'boveda'`), desconexión de `workingCopy` en Códice y limpieza de `aiModelsData.ts` preservando `AI_BENCHMARK_MODELS`.
    - **Fase 2:** integración en `src/App.tsx` (cableando `inspectSkillsShEntry` y manteniendo limpieza de `ai_skills_studio_workcopies_v1` al cerrar sesión/GDPR), estrechamiento de `src/types/{workspace,skill,skillsSh}.ts` (conservando `SkillDocument`), retiro de `@deprecated translateSkillMarkdown` y eliminación física de los 13 archivos obsoletos (`UnifiedProjectStudio`, `StylePresetCatalog`, `stylePresets`, `ContextEvidenceLogger`, `AIModelBenchmarkPanel`, `VoiceVisualFeedback`, `MarkdownViewerTranslator`, `speechService`, `frameworkCollectionsData`, `studio/ActiveSkillBar`, `studio/NoSkillState`, `workingCopy`, `rarParserService`).
    - **Fase 3:** adaptación de las suites de prueba (`test-catalog-install-translate.mjs`, `test-catalog-integration.mjs`, `test-skills-sh-page.mjs`, `test-interfaces-playwright.mjs`, `test-interactions-playwright.mjs`, `verify-laptop-showcase.mjs`) y actualización de `docs/project/{ARCHITECTURE,PROJECT}.md`, `docs/plans/PLAN_EQUIPOS.md`, `docs/features.json`, `docs/TASKS.md` y `docs/PROGRESS.md`.
    - **Fase 4 (cierre):** verificación independiente unánime (`revisor`: `APPROVE` con 0 bloqueantes, `teamwork_challenger`: `CONFIRMED`, `teamwork_auditor`: `CLEAN`), criterios `C1`–`C5` en verde, cierre de `docs/features.json` (`estado: "hecho"`, `C5: true`) y redacción local de la descripción del PR de 5 secciones (sin `git push` ni apertura en GitHub).
    - **Observaciones menores recomendadas para seguimiento posterior (no bloqueantes):** textos heredados no visibles en UI principal dentro de `src/data/aiModelsData.ts` (`strengths`/`recommendedFor`) y `src/components/AuthScreen.tsx`, brecha preexistente en la heurística de `eval` sin `base64`/`atob` en `src/components/catalog/AuditBadge.tsx:58`, casos límite menores en `src/utils/skillAuditHelpers.ts`, margen estrecho del chunk inicial (`349.48 kB` < `350 kB`) y menciones heredadas en `docs/rules/security.md` (zona protegida fuera de alcance en `004`).
- **Verificación:**
  - `npm run build`: chunk inicial `349.48 kB` (`< 350 kB`), compilación limpia con `tsc -b`.
  - `./scripts/check.sh` completo en **`exit 0`** (tipos `tsc -b` + `api/{github-oauth,skills-sh}.ts`, 5 suites unitarias, 3 suites de integración y 8 suites Playwright E2E; único aviso esperado: `Lint: sin configurar`).
  - Suites específicas en verde: `node scripts/test-skills-sh-proxy.mjs` (`29` ok), `node scripts/test-skills-sh-service.mjs` (`17` ok), `node scripts/test-skills-sh-page.mjs` (`34` ok) y `node scripts/verify-laptop-showcase.mjs` (`exit 0`), todas con GitHub simulado y cero llamadas reales externas.
- **Pendiente:** Dar seguimiento a los ítems previos de auditoría de seguridad y deuda técnica registrados en `docs/TASKS.md`.
- **Problemas:** Ninguno.

## 2026-11-26 · Antigravity (`Orquestador General` / `skill-sh`) · `chore/cierre-skill-sh`
- **Hecho:**
  - Cierre operativo de la sesión `skill-sh` (PR #25 al PR #29) tras confirmarse en navegador real el inicio de sesión con GitHub (`OAuth App` `Ov23lii7kOK3ajmx8d1u`) tanto en `https://codice-oauth.vercel.app/` como en `http://localhost:5173/`.
  - Comprobación en vivo de producción (`https://codice-oauth.vercel.app/` y `/api/skills-sh` en `200`, autorización OAuth en `302`) y verificación de las 4 corridas programadas en verde de `.github/workflows/sync-skills-sh.yml` actualizando `main`.
  - Ajuste documental en `docs/catalog-setup.md` (aclarando *OAuth App* y múltiples *Redirect URIs*), cierre de la tarea operativa de `003` en `docs/TASKS.md`, y limpieza de ramas ya fusionadas y archivos temporales locales de la sesión.
- **Verificación:** `./scripts/check.sh` completo en **`exit 0`** en la rama de cierre `chore/cierre-skill-sh`.
- **Pendiente:** Sin pendientes abiertos de `003-directorio-skills-sh` ni de producción en Vercel; continuar en `docs/TASKS.md` con `001-equipos-y-miembros`.
- **Problemas:** Ninguno.

## 2026-11-25 · Claude Code (`Orquestador General`) · `feat/005-guia-vs-sin-guia`
- **Hecho:**
  - Entrevista (`grilling`) para adaptar el componente externo `spatial-product-showcase` (framer-motion + shadcn) al stack real: sección ilustrativa «Guía vs. sin guía» en la portada con la misma captura del Catálogo atenuada o guiada en 3 pasos, sin dependencias nuevas.
  - `docs/specs/005-guia-vs-sin-guia/{spec,plan}.md` aprobados y Fase 0 de contratos (`src/types/guideShowcase.ts`, hotspots y WebP provisionales).
  - Fase 1 en 3 worktrees paralelos con agentes hijos: componente `GuideContrastShowcase.tsx` + textos + montaje (`wt1`), script reproducible `capture-guide-showcase.mjs` con GitHub simulado y WebP de 58 KB (`wt2`) y suite `test-guide-showcase.mjs` en 4 anchos conectada a `check.sh` (`wt3`).
  - Fase 2: integración, caja de los chips de categoría ajustada a los botones (92 % → 39 %), espera a las transiciones CSS en la prueba de geometría y comillas angulares en el tooltip.
- **Verificación:** `test-guide-showcase.mjs` 210/210; tipos, unitarias e integración en verde. Resto de E2E en verde salvo 3 suites heredadas de la 004 (`test-interactions-playwright`, `test-catalog-integration` y `test-skills-sh-page`), que buscan UI retirada o ya fallaban en la base `9f7580d`. Criterios C1–C5 y C7 en `pasa: true`; C6 en `false` por el chunk inicial (~393 kB, deuda preexistente).
  - Fase 4: `revisor` independiente → **APROBADO CON CAMBIOS** (0 bloqueantes). Aplicados los 5 importantes: sección cargada con `React.lazy` (chunk inicial 382,7 kB frente a 382,3 kB en la base `9f7580d`, medida real), avance detenido fuera de pantalla (`IntersectionObserver`), botón «Pausar guía» (WCAG 2.2.2), pausa por hover solo con ratón, tooltip sin «vuelo» inicial y pruebas nuevas (atenuación, tamaño del foco, `visibilitychange`, fuera de pantalla, botón de pausa, imagen que falla y no regresión del chunk).
  - C6 dividido por decisión del humano: C6a (dependencias, red, WebP, chunk diferido sin regresión y paleta) en `pasa: true`; C6b (chunk inicial < 350 kB) abierto y ligado a la deuda del bundle.
- **Pendiente:** abrir el PR cuando la 004 esté integrada (squash del commit `test(e2e)`).
- **Problemas:** Chunk inicial en 382,7 kB: deuda preexistente (la base ya pesaba 382,3 kB); la sección va en su propio chunk de 11 kB. El commit `180a2a9` usa el tipo `test`, que no está en `docs/rules/general.md`: hacer *squash* al integrar. La captura usa fuentes de reserva porque las de Google se bloquean en el script para no depender de la red.

## 2026-11-24 · Antigravity (`Orquestador General`) · `chore/vercel-primary-deploy`
- **Hecho:**
  - Adopción de Vercel (`https://codice-oauth.vercel.app`) como despliegue principal de frontend + funciones serverless (`api/github-oauth.ts`, `api/skills-sh.ts`), retirando `.github/workflows/deploy.yml` (con aprobación explícita del dueño).
  - Creación de `vercel.json` (`framework: "vite"`, `outputDirectory: "dist"`, cabeceras de seguridad HTTP en rutas no-API) y actualización de `AGENTS.md`, `docs/project/PROJECT.md` y `docs/catalog-setup.md`.
  - Configuración en Vercel (`codice-oauth`) de `VITE_CATALOG_REPO`, `VITE_GITHUB_CLIENT_ID`, `VITE_GITHUB_OAUTH_URL` y `ALLOWED_ORIGINS` (`https://codice-oauth.vercel.app`, alias de equipo y `http://localhost:5173`), más conexión Git.
  - Corrección `same-origin` en `api/skills-sh.ts` (`fix/skills-sh-same-origin-cors`) para aceptar `GET` del mismo origen sin cabecera `Origin` cuando `Sec-Fetch-Site: same-origin` (o `Referer` equivalente) coincide con `ALLOWED_ORIGINS`.
- **Verificación:** `./scripts/check.sh` completo en **`exit 0`** y comprobación en vivo sobre `https://codice-oauth.vercel.app/` (botón **Entrar con GitHub** habilitado, CSP con `connect-src`, cabeceras de seguridad y **Explorar** en vivo).
- **Pendiente:** Confirmar que `https://codice-oauth.vercel.app/` figura en las Callback URLs de la GitHub App `Ov23lii7kOK3ajmx8d1u` y probar el flujo completo de inicio de sesión en el navegador.
- **Problemas:** Ninguno.

## 2026-11-24 · Antigravity (`Orquestador General`) · `fix/dev-proxy-y-pages-deploy`
- **Hecho:**
  - Middleware solo de desarrollo (`apply: 'serve'`) en `vite.config.ts` que expone `/api/skills-sh` delegando en `api/skills-sh.ts` con validación estricta de origen local (`localhost` / `127.0.0.1`).
  - Respaldo automático de desarrollo (`devProxyFallbackUrl = '/api/skills-sh'` solo cuando `import.meta.env.DEV` está activo) en `src/services/skillsShService.ts` + prueba unitaria en `scripts/test-skills-sh-service.mjs`.
  - Separación de jobs `build` → `deploy` con espera previa de 5 s en `.github/workflows/deploy.yml` para eliminar la condición de carrera (`Found 0 artifact(s)`) en `actions/deploy-pages@v4`, más `.vercel/` añadido a `.gitignore`.
- **Verificación:** `./scripts/check.sh` completo en **`exit 0`** (incluyendo 17/17 en `test-skills-sh-service.mjs`), `curl` local en `http://localhost:5173/api/skills-sh` (`200` en vivo y `403` para origen ajeno) y comprobación real en Chromium sobre `http://localhost:5173/` mostrando estado **En vivo** con `0` errores.
- **Pendiente:** Confirmar despliegue en verde de `Deploy to GitHub Pages` tras el merge y completar el login/despliegue en Vercel CLI (`npx vercel --prod`) para activar `/api/skills-sh` también en producción.
- **Problemas:** Ninguno.

## 2026-11-24 · Antigravity (`Orquestador General`) · `feat/003-directorio-skills-sh`
- **Hecho:**
  - Integración previa de `.agents/skills/security-audit/` en `main` mediante PR #25 (`chore/security-audit`), creando luego la rama limpia `feat/003-directorio-skills-sh` desde `main`.
  - Análisis en vivo de `https://www.skills.sh`, redacción y aprobación de `docs/specs/003-directorio-skills-sh/{spec.md,plan.md}`, congelación de contratos en `src/types/skillsSh.ts`, `src/types/workspace.ts`, `src/types/catalog.ts` y cableado lazy en `src/App.tsx`.
  - Implementación en paralelo (3 especialistas Zero-Conflict):
    1. Proxy serverless `api/skills-sh.ts` (CORS `ALLOWED_ORIGINS`, anti-SSRF, timeout 8 s, límite 1 MB, caché Edge 5 min), generador `scripts/sync-skills-sh-snapshot.mjs`, snapshot inicial `public/data/skills-sh-snapshot.json` (42.1 KB) y workflow cron `.github/workflows/sync-skills-sh.yml` (autorizado por el dueño).
    2. Servicio cliente híbrido `src/services/skillsShService.ts` (`live → cache → snapshot` con búsqueda local) y puente GitHub `inspectGithubSkillByHint` / `getGithubFileAtSha` en `src/services/githubCatalogService.ts` fijado a `commitSha`.
    3. Nueva sección **Explorar** (`src/components/skills-sh/{SkillsShPage,SkillsShCard}.tsx`) y acceso en `src/components/NavbarActiveSkill.tsx` (barra superior y mega-menú).
  - Suites automatizadas con aislamiento total de red (`test-skills-sh-proxy.mjs`: 27 OK, `test-skills-sh-service.mjs`: 16 OK, `test-skills-sh-page.mjs`: 25 OK en 4 anchos) conectadas a `scripts/check.sh`.
  - Actualización de `docs/project/ARCHITECTURE.md` y cierre de `003-directorio-skills-sh` en `docs/features.json` (`estado: "hecho"`) tras formato completo del PR #26 e integración en `main`.
- **Verificación:** `./scripts/check.sh` completo en **`exit 0`** (tipos + 16 suites Node y Playwright en verde) y auditoría independiente (`revisor`) con veredicto **APROBADO** sin bloqueantes; aplicadas mejoras menores sugeridas.
- **Pendiente:** Comprobar en Vercel que `/api/skills-sh` comparte `ALLOWED_ORIGINS` con `/api/github-oauth`, resolver hallazgos pendientes de `security-audit` en `docs/TASKS.md` y continuar con `001-equipos-y-miembros`.
- **Problemas:** Ninguno (deuda preexistente del chunk `vendor-react` registrada en `docs/TASKS.md`).

## 2026-11-23 · Antigravity (`Orquestador General`) · `fix/github-pages-artifact-v4`
- **Hecho:** Actualización de `actions/upload-pages-artifact@v3` a `@v4` en `.github/workflows/deploy.yml` (con aprobación humana) para restaurar el despliegue automático a GitHub Pages tras el retiro de `upload-artifact@v3`.
- **Verificación:** `./scripts/check.sh --rapido` en `pre-commit` y workflow `Deploy to GitHub Pages` en `main`.
- **Pendiente:** Iniciar `001-equipos-y-miembros` con `spec-plan-code` y actualizar manualmente `codice-labeler.yml` en el repo catálogo.
- **Problemas:** Ninguno.

## 2026-11-23 · Antigravity (`Orquestador General`) · `chore/adoptar-harness`
- **Hecho:**
  - Instalación de `SuarezCaceres/harness-template` sobre la rama `chore/adoptar-harness` (partiendo de `feat/codice-clases-compartidas`, `27018b4`) sin conflictos con el código existente.
  - Entrevista de alineación con el usuario y despacho en paralelo de 4 subagentes especialistas con propiedad disjunta de archivos:
    1. Producto, arquitectura real (`src/`, `public/assets/`, `api/github-oauth.ts`), stack y referencias (`docs/project/*`, `docs/stack/*`, `docs/references/*`).
    2. Reglas obligatorias de Git/PR de 5 secciones, identidad visual `tasteskill 2.5.1`, fronteras de API GitHub, aislamiento de red en pruebas y seguridad (`docs/rules/*`).
    3. Sensores en dos velocidades (`scripts/check.sh --rapido` vs completo), `init.sh` con Junction NTFS en Windows para `.claude/skills`, `.gitattributes` (`LF`), `.env.example` y limpieza de `.gitignore`.
    4. Creación de `.agents/skills/orquestador-general/SKILL.md`, adaptación de las skills del harness a rutas reales y punteros `src/AGENTS.md` y `api/AGENTS.md`.
  - Redacción de `AGENTS.md` (`< 120` líneas), conversión de `memories.md` en puntero canónico, carga de funcionalidades hechas (`H01`–`H04`) y pendientes (`001-equipos-y-miembros`, `002-skills-de-equipo`) en `docs/features.json`, `docs/TASKS.md` y `docs/decisions/0002-adopcion-del-harness.md`.
- **Verificación:** Auditoría independiente (`revisor`) superada y corregidos todos sus hallazgos (`.claude/worktrees/` en `.gitignore`, bloqueo de `.env.local` y `HEAD:main` en `guard.sh`, permisos `.env.example` en `.claude/settings.json` y chequeo de tipos de `api/github-oauth.ts` en `check.sh`). `./init.sh` idempotente en verde y `./scripts/check.sh --rapido` en **`exit 0`** (`tsc -b` + `api/github-oauth.ts` + 6 suites Node / 192 aserciones en verde; único aviso esperado: `Lint: sin configurar`).
- **Pendiente:**
  - Siguiente paso de desarrollo: iniciar `001-equipos-y-miembros` usando las skills `orquestador-general` + `spec-plan-code` a partir de `docs/plans/PLAN_EQUIPOS.md`.
  - Pasos manuales externos del dueño: actualizar `codice-labeler.yml` en el repo catálogo para `kind: class` y comprobar permisos de `public_repo` para invitaciones de equipos.
- **Problemas:** Sin `LINT_CMD` activo por decisión explícita de no añadir paquetes nuevos en esta rama (registrado en `docs/TASKS.md`).
