# Tareas

> El agente lee este archivo al empezar cada sesión y lo actualiza al terminar.
> Las funcionalidades completas viven en `docs/features.json`; aquí van tareas operativas, deuda técnica y pasos manuales.

## En curso
- [ ] **Añadir `test-effects-page.mjs` a la tabla de suites de `docs/rules/testing.md`** (E2E e interfaz). No se tocó por ser `docs/rules/` (requiere permiso) · humano + agente
- [ ] **005 · Guía vs. sin guía en la portada (`feat/005-guia-vs-sin-guia`, worktree `ai-skills-studio-005`):** rediseño en espejo (C8–C12) integrado sobre la 004; criterios C1–C12 en verde (`test-guide-showcase.mjs` 356/356) y `check.sh` completo en verde. Revisión `revisor`: APPROVE (importantes corregidos en `84a93f5`). Falta: rebase sobre `main` cuando se fusione el PR #32 y PR de 5 secciones con **squash** (`180a2a9` usa el tipo `test`) · agente + humano

## Pendiente
- [ ] **008 · Suite Playwright de la banda del pie:** cubrir `CodiceCrewBand` en los 4 anchos (dibujo de las letras, 5 logos, clic/Enter con globo, `prefers-reduced-motion`, sin desborde a 390 px). Hoy solo tiene pruebas Node de `crewMath.ts` · agente
- [ ] **🔴 PRIORIDAD ALTA · Remediar auditoría de seguridad (`security-audit`, run-1, perfil `quick`):** 8 hallazgos `needs_validation` verificados en código + 2 brechas diferidas. Reporte: `reporte-auditoria-seguridad.md` (artefacto de la conversación) y `scratch/security-audit/ai-skills-studio/run-1/` (`REPORT.md`, `NEEDS-VALIDATION.md`, `findings.json`). Abrir rama `fix/security-hardening` vía `spec-plan-code`; varias correcciones tocan zonas blindadas (requieren autorización) · humano + agente
  - [x] Excluir de `dist/assets/` los HTML generadores/lab sin CSP (`make-posters.html`, `make-fallbacks.html`, `make-still.html`, etc.) — brecha diferida prioritaria · `vite.config.ts` (zona blindada)
  - [x] Path traversal en middleware dev `/assets/*` + `server.host: true` · `vite.config.ts` (zona blindada)
  - [x] Atribución `authorLogin` no verificada + fallback `no_skill_md` que evade `AuditBadge` · `githubCatalogService.ts`
  - [x] *Anchor squatting* (Issue más antiguo gana) · `githubCatalogService.ts` / `SkillDetailPage.tsx`
  - [x] `code_verifier` PKCE obligatorio + atar `redirect_uri` al `Origin` + OAuth App separada para `localhost:5173` · `api/github-oauth.ts` (zona blindada) + Vercel
  - [x] Cabeceras anti-framing en Pages (verificar cabeceras reales; `frame-ancestors` no aplica en `<meta>`) · `index.html` (zona blindada) / hosting
  - [x] Borrado GDPR incompleto e inaccesible sin sesión · `securityHardening.ts` (zona blindada) / `App.tsx` / `NavbarActiveSkill.tsx`
  - [x] Importación JSON de clases sobrescribe clases propias · `lessonsStore.ts`
  - [x] Crash persistente por carpetas `constructor/` etc. + falta Error Boundary · `UnifiedProjectStudio.tsx:346` (ya retirado en `004`), `App.tsx`/`main.tsx`
  - [ ] Verificar en producción (solo lectura): `ALLOWED_ORIGINS` en Vercel, cabeceras HTTP de Pages y `codice-labeler.yml` · humano
  - [ ] **Pasos manuales tras fusionar la remediación (PR de integración de seguridad):** (1) crear en GitHub una OAuth App solo para `http://localhost:5173/` y quitar ese origen y su Redirect URI de la de producción; (2) revisar `ALLOWED_ORIGINS` en Vercel: ahora el `redirect_uri` debe coincidir con el `Origin` de cada acceso; (3) ~~tras el despliegue, `curl -I` a producción y comprobar `content-security-policy: frame-ancestors 'none'`~~ hecho el 2026-12-06: producción responde con `frame-ancestors 'none'` y `X-Frame-Options: DENY`; (4) decidir si se documenta o se abre tarea por el hueco residual de `importLessons` (un JSON ajeno que declare tu login y una fecha más nueva puede actualizar tu clase) · humano
  - [ ] Auditoría incremental de `feat/003-directorio-skills-sh` (`api/skills-sh.ts`, `skillsShService.ts`, `sync-skills-sh.yml`) · agente
- [ ] **Siguiente funcionalidad prioritaria (`001`):** Ejecutar la skill `spec-plan-code` para `001-equipos-y-miembros` (tomando como base las decisiones de `docs/plans/PLAN_EQUIPOS.md`, Fase 5) · agente + humano
- [ ] **Verificar alcance OAuth para equipos:** Comprobar con cuenta real de GitHub si el scope `public_repo` alcanza para invitar colaboradores, dar rol `admin` y aceptar invitaciones por API antes de cerrar el plan de `001-equipos-y-miembros` · humano + agente
- [ ] **Git Flow · OAuth en la preview de `develop`:** añadir el dominio de la *preview* de la rama `develop` en Vercel a `ALLOWED_ORIGINS` y a la Redirect URI de una OAuth App, o aceptar que en la preview no se inicie sesión · humano
- [ ] **Paso manual externo (repo catálogo):** Actualizar `.github/workflows/codice-labeler.yml` en `codice-skills-catalog` para admitir `kind: class` (y `kind: team` al implementar `001`), según `docs/catalog-setup.md` · humano
- [ ] **Calidad / Linter (`LINT_CMD`):** Evaluar si incorporar Biome o ESLint para activar `LINT_CMD` en `scripts/check.sh` (requiere aprobación antes de instalar dependencias; `api/github-oauth.ts` y `api/skills-sh.ts` ya están cubiertos en `TYPECHECK_CMD`) · humano + agente
- [ ] **Presupuesto de bundle inicial (`vendor-react`):** Ajustar `manualChunks` en `vite.config.ts` (zona blindada, requiere autorización) para incluir `react-dom` completo en `vendor-react` y devolver el chunk `index-*.js` por debajo de `350 kB` (deuda preexistente detectada en la auditoría de `003`) · humano + agente

## Bloqueado
<!-- - [ ] Descripción · por qué está bloqueado · qué se necesita -->

## Hecho
- [x] 2026-12-06 · **Primera promoción Git Flow (PR #41, `d54d4a3`):** `develop` → `main` con merge commit, tras `check.sh` completo en verde sobre `develop` y revisión manual del *preview* a 1440 y 390 px. Incluye el PR #39 (Git Flow) y el PR #40 (banda 008)
- [x] 2026-12-06 · **008 · Banda «Códice Studio» al pie (PR #40):** rebasada sobre `main`, fusionada en `develop` y promovida a producción
- [x] 2026-12-06 · **Limpieza de ramas y worktrees:** quitados los worktrees `ai-skills-studio-seguridad` y `ai-skills-studio-develop-flow` (primero sus junctions de `node_modules`), la rama local `backup/ai-agents-3d-strip` (stash viejo con `AiAgents3DStrip.tsx`, que la 008 reemplazó) y las ramas remotas ya fusionadas. En GitHub solo quedan `main` y `develop`. El PR #21 ya estaba fusionado y `chore/claude-init` y `feat/codice-clases-compartidas` ya no existían
- [x] 2026-12-03 · **Estabilidad de pruebas (`chore/estabilidad-pruebas`):** puertos libres dinámicos (`scripts/lib/free-port.mjs`, `getFreePort()` con `strictPort: true`) en todas las suites y capturadores con servidor; `Datepicker: Enter elige el día y cierra` (el plazo fijo de 1,5 s pasa a espera por estado visible) y `test-lessons.mjs` · «Persistencia» (`clickToModule` hacía `click()` sobre un enlace aún no montado por la carga diferida y `#lessons-heading` nunca aparecía; ahora espera el pie y el enlace del módulo)
- [x] 2026-11-27 · **Integración 006 + hero-forge + 007 (PR #36, `c81335f`):** efectos en Componentes (006, el PR #35 quedó incluido), portada `feat/hero-forge` (con `feat/orbital-ai-agents`) y Páginas de referencia (007), con las suites adaptadas a la portada nueva y `check.sh` completo en verde. Tras fusionar: `npm install` (llega `motion`) en cada copia de trabajo y borrar las ramas integradas
- [x] 2026-11-27 · **004 · Retiro de Workspace e inspección real de código (`feat/004-retiro-workspace-inspector-codigo`):** completadas Fases 0–4 (`C1`–`C5`: retiro de Workspace/`estudio`, `modelos-ia`, `evidencias`, `StylePresetCatalog`, `workingCopy`, `rarParserService` y 13 archivos obsoletos; inspector bajo demanda fijado a `commitSha` en `FilesPanel` con re-auditoría automática; vista previa de `skills.sh` en `SkillDetailPage`/`CatalogDetailRoute`; actualización de portada/navbar, suites Node + Playwright y documentación; auditorías `revisor` `APPROVE`, `teamwork_challenger` `CONFIRMED` y `teamwork_auditor` `CLEAN`; descripción local del PR de 5 secciones redactada)
- [x] 2026-11-26 · Confirmar despliegue en producción de `api/skills-sh.ts` compartiendo `ALLOWED_ORIGINS`, login GitHub PKCE (`OAuth App` `Ov23lii7kOK3ajmx8d1u`) en `https://codice-oauth.vercel.app/` + `http://localhost:5173/` y cron `.github/workflows/sync-skills-sh.yml` operativo en `main` (PRs #28, #29 y cierre `chore/cierre-skill-sh`)
- [x] 2026-11-23 · Instalar `harness-template` en `chore/adoptar-harness`, rellenar `AGENTS.md` + `docs/` + skills (incluida `orquestador-general`) y configurar sensores en `scripts/check.sh` e `init.sh`
