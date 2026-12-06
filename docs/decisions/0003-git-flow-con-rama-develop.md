# ADR 0003 · Git Flow con rama de integración `develop`

- **Fecha:** 2026-12-06
- **Estado:** aceptada

## Contexto
Las reglas ya pedían una rama de integración previa (`testing`), pero en la práctica todo iba directo a `main`. Los PRs #27–#38 apuntaron a `main`, `testing` quedó 190 commits por detrás sin uso, `main` no tenía protección en GitHub y el bot `sync-skills-sh.yml` empujaba cada 6 h directo a producción. Así, un cambio solo se veía integrado con los demás cuando ya estaba en producción (`https://codice-oauth.vercel.app`).

## Decisión
Adoptar **Git Flow** con `develop` como rama de integración y rama por defecto del repositorio. Toda rama de trabajo nace de `develop` y vuelve a `develop` por PR. `main` solo recibe el PR de promoción `develop → main` (merge commit) o un `hotfix/*`. Se borra `testing`.

La regla se hace cumplir en cuatro capas:
1. **GitHub:** protección de `main` y `develop` (PR obligatorio, sin `force push` ni borrado, también para administradores).
2. **Hooks locales:** `.githooks/pre-push` bloquea el push directo a ambas ramas.
3. **Harness de agentes:** `.claude/hooks/guard.sh` bloquea el mismo push desde Claude Code.
4. **Documentación y skills:** `docs/rules/general.md`, `AGENTS.md`, `spec-plan-code`, `orquestador-general`, `revisor` y `github-workflow-standards`.

## Alternativas consideradas
- **Conservar el nombre `testing`:** descartada. `develop` es el nombre estándar de Git Flow y lo reconoce cualquier persona o agente sin explicación.
- **GitHub Flow o *trunk-based* (solo `main` + ramas cortas):** descartada. Es más simple, pero no ofrece un entorno estable donde validar la integración de varias ramas (y de los worktrees del orquestador) antes de producción.
- **Excepción para el bot de `skills.sh`:** descartada. El workflow mantiene un único PR `chore/skills-sh-snapshot → develop` en vez de saltarse la protección.

## Consecuencias
- Producción solo cambia cuando el humano aprueba una promoción, y `develop` tiene una *preview* de Vercel donde probar.
- Hay un paso más (el PR de promoción) y el snapshot de `skills.sh` llega a producción con la siguiente promoción, no al momento.
- La promoción se fusiona con **merge commit**: con *squash*, `main` y `develop` divergirían y la siguiente promoción tendría conflictos.
- Cada `hotfix/*` exige un PR de vuelta `main → develop`.
- Para que la *preview* de `develop` pueda usar OAuth, su dominio debe estar en `ALLOWED_ORIGINS` (Vercel) y en la OAuth App. Es un paso manual pendiente.
