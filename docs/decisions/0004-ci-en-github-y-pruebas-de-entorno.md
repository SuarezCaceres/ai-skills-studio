# ADR 0004 · CI en GitHub Actions y pruebas de entorno sin staging aislado

- **Fecha:** 2026-12-10
- **Estado:** aceptada

## Contexto
Hasta la spec 009, las pruebas solo corrían en la máquina de quien commiteaba: el hook `pre-commit` ejecutaba `check.sh --rapido` y las 12 suites Playwright dependían de que alguien las lanzara a mano. GitHub no ejecutaba ninguna prueba y las protecciones de `develop` y `main` no exigían checks. Nadie comprobaba los despliegues reales de Vercel y no había pruebas de carga, rendimiento, accesibilidad automática ni vigilancia de dependencias.

La preview de `develop` (ADR 0003) hace de ambiente previo a producción, pero comparte con producción la OAuth App y, probablemente, el catálogo de GitHub.

## Decisión
1. **CI en GitHub Actions** (`ci.yml`) con tres jobs: `rapido` (`check.sh --rapido` + `npm audit --omit=dev --audit-level=high`), `e2e` (`check.sh --e2e`) y `lighthouse` (presupuesto móvil). `rapido` corre en cada PR hacia `develop`/`main` y es obligatorio en ambas ramas. `e2e` (10-12 min) y `lighthouse` (~2,5 min) corren solo en los PR hacia `main` (promoción y hotfix), donde son obligatorios, y a mano con `workflow_dispatch`; los PR hacia `develop` no los ejecutan (cambios del 2026-12-11 y 2026-12-17, decisión del humano: avanzar rápido y verificar a fondo al promover). El CI reutiliza `check.sh` para que la lista de suites viva en un solo sitio.
2. **Pruebas contra despliegues reales, siempre de solo lectura:** smoke cuando el estado de commit «Vercel» termina con éxito en `main` o `develop` (Vercel no envía a este repo `deployment_status` ni `repository_dispatch`) y carga con k6 lanzada a mano contra previews. Ninguna inicia sesión, publica ni llama a GitHub. La carga se niega a correr contra producción.
3. **Accesibilidad y rendimiento con línea base:** axe-core y Lighthouse fallan solo si un PR empeora la medición versionada. Lo que ya existía queda registrado como tareas.
4. **Dependabot** hacia `develop` y **CodeQL** en los PR hacia `main`, en cada push a `main` y los lunes. CodeQL informa, pero no bloquea.
5. **No se aísla el staging por ahora:** la preview de `develop` sigue compartiendo la OAuth App con producción. Solo se le añadió su propio origen a `ALLOWED_ORIGINS` (variable de Preview ligada a la rama `develop`) para que `api/skills-sh` responda allí.

## Alternativas consideradas
- **Staging aislado** (repo `codice-skills-catalog-staging`, OAuth App propia, dominio fijo): permitiría probar a mano login y publicación sin tocar datos reales. Se pospone por decisión del humano; la regla de solo lectura cubre las pruebas automáticas mientras tanto.
- **Vercel CI en vez de GitHub Actions:** exige Turborepo y tareas etiquetadas; el repo no lo usa y GitHub Actions es gratis en un repo público.
- **Duplicar la lista de suites en el workflow:** se descarta para que añadir una suite a `check.sh` baste para tenerla en CI.
- **Lighthouse y k6 como dependencias npm:** se usan sus acciones de GitHub; solo `@axe-core/playwright` entra en `package.json`.

## Consecuencias
- Ningún PR (tampoco los de Dependabot ni el del snapshot de `skills.sh`) se fusiona con pruebas en rojo. Un E2E roto bloquea la cola hasta arreglarlo.
- Cada PR tarda unos minutos más en poder fusionarse (solo los PR hacia `main` esperan a `e2e` y `lighthouse`).
- Si algún día se aísla el staging, hay que revisar `smoke-deploy.yml`, `load-test.yml` (URL por defecto) y la lista de permitidos `isAllowedLoadTarget()` de `scripts/lib/deploy-checks.mjs`.
- Probar a mano el login o la publicación en la preview sigue sin ser posible sin tocar el catálogo real.
