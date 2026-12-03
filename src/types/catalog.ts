import type { SpecificModelVersion } from './workspace';

/**
 * Contratos compartidos del catálogo comunitario de skills.
 * Fase 0: solo tipos. Los tres worktrees (datos GitHub, interfaz de detalle,
 * instalar/traducir) dependen de este archivo y NO deben modificarlo sin
 * coordinación (ver memories.md, sección 11).
 */

/** Herramientas de agente para las que se genera un comando de instalación. */
export type InstallTarget = 'claude-code' | 'cursor' | 'gemini-cli';

/** Veredicto de un resultado reportado por la comunidad. */
export type ResultVerdict = 'worked' | 'partial' | 'failed';

export interface SkillAuthor {
  /** Login de GitHub, ej. `SuarezCaceres`. */
  login: string;
  avatarUrl?: string;
  profileUrl: string;
}

/** Archivo de una skill remota (lista de la pestaña "Archivos"). */
export interface CatalogSkillFile {
  path: string;
  sizeBytes: number;
  /** Solo se rellena al abrir el archivo; el árbol llega sin contenido. */
  content?: string;
}

/** Skill registrada en el catálogo a partir de una URL de repo de GitHub. */
export interface CatalogSkill {
  /** `${owner}/${repo}/${skillPath}`; estable y apto para URL. */
  id: string;
  name: string;
  /** Descripción en inglés, tal como viene del frontmatter del SKILL.md. */
  description: string;
  /** Dueño del repo de origen (por ejemplo `anthropics`). No es quien la registró. */
  author: SkillAuthor;
  /**
   * Quien registró la skill en el catálogo: el autor del Issue ancla en GitHub, que no se
   * puede falsificar (a diferencia de lo que diga el cuerpo del Issue). Es la base de la
   * vista del equipo y del "Subida por".
   */
  uploadedBy: SkillAuthor;
  /** `usuario/repo`. */
  repo: string;
  /** Carpeta de la skill dentro del repo (vacío si está en la raíz). */
  skillPath: string;
  license: string | null;
  category: string;
  /** `true` si trae archivos ejecutables o patrones de script. */
  hasScripts: boolean;
  /** SHA del commit del que se leyó el contenido. */
  commitSha: string;
  /** Contenido del SKILL.md (no confiable: sanitizar antes de renderizar). */
  markdown: string;
  files: CatalogSkillFile[];
  registeredAt: string;
  /**
   * `true` cuando solo hay una instantánea guardada en el Issue ancla (el repo o su SKILL.md ya
   * no se pueden leer): no hay contenido que auditar y no debe presentarse como revisada.
   */
  unverified?: boolean;
}

/** Resultado de uso: "esta skill funcionó con el modelo X". */
export interface SkillResultReport {
  id: string;
  skillId: string;
  /** Reutiliza el tipo cerrado de modelos de `workspace.ts`. */
  model: SpecificModelVersion;
  verdict: ResultVerdict;
  comment: string;
  evidenceUrl?: string;
  author: SkillAuthor;
  createdAt: string;
  /** URL del Issue de GitHub donde vive el reporte. */
  issueUrl: string;
}

export interface SkillVotes {
  skillId: string;
  count: number;
  /** `true` si el usuario autenticado ya votó. */
  votedByMe: boolean;
}

/** Comando y ruta destino para instalar una skill con una herramienta. */
export interface InstallInstruction {
  target: InstallTarget;
  label: string;
  /** Carpeta destino, ej. `~/.claude/skills/<nombre>`. */
  destinationPath: string;
  command: string;
}

/** Severidad de un hallazgo del auditor aplicado a una skill externa. */
export type AuditSeverity = 'info' | 'warn' | 'danger';

export interface SkillAuditFinding {
  id: string;
  severity: AuditSeverity;
  label: string;
  detail: string;
  /** Archivo donde se detectó, si aplica. */
  filePath?: string;
}

/** Archivo local listo para subir a GitHub. */
export interface LocalSkillFile {
  /** Ruta relativa dentro de la carpeta de la skill (`SKILL.md`, `scripts/run.md`, …). */
  path: string;
  sizeBytes: number;
  /** Contenido codificado en base64 (sirve para texto y binarios). */
  base64: string;
}

/** Skill leída del equipo local, validada y lista para publicar. */
export interface LocalSkillBundle {
  /** Nombre de la carpeta en el repo: `skills/<slug>`. Solo `a-z`, `0-9` y `-`. */
  slug: string;
  files: LocalSkillFile[];
}

export type PublishStep = 'repo' | 'upload' | 'register';

export interface PublishProgress {
  step: PublishStep;
  message: string;
  done?: number;
  total?: number;
}

/** Cambio a un archivo de una skill ya publicada. */
export interface SkillFileChange {
  /** Ruta relativa dentro de la carpeta de la skill. */
  path: string;
  /** Contenido nuevo en base64, o `null` para borrar el archivo. */
  base64: string | null;
  /**
   * Contenido (base64) que la persona vio al abrir el archivo. Si en GitHub ya es otro, el
   * cambio se rechaza como conflicto en vez de pisar una edición hecha por otro lado.
   */
  expectBase64?: string;
}

export interface CommitSkillOptions {
  /** Mensaje del commit; por defecto "Actualiza <skill> desde Códice Studio". */
  message?: string;
}

/** Sesión de GitHub en el cliente. El token nunca se persiste en disco. */
export interface GithubSession {
  login: string;
  avatarUrl?: string;
  token: string;
  expiresAt?: string;
}

/**
 * Superficie del servicio de catálogo que implementa el WT1 y consume el WT2.
 * Mientras el WT1 no esté fusionado, el WT2 usa una implementación mock.
 */
export interface CatalogApi {
  registerSkillFromUrl(repoUrl: string): Promise<CatalogSkill>;
  listSkills(): Promise<CatalogSkill[]>;
  getSkill(id: string): Promise<CatalogSkill | null>;
  listSkillsByAuthor(login: string): Promise<CatalogSkill[]>;
  listResults(skillId: string): Promise<SkillResultReport[]>;
  reportResult(
    input: Omit<SkillResultReport, 'id' | 'author' | 'createdAt' | 'issueUrl'>
  ): Promise<SkillResultReport>;
  getVotes(skillId: string): Promise<SkillVotes>;
  toggleVote(skillId: string): Promise<SkillVotes>;
  /**
   * Sube una skill desde archivos locales al repo `<login>/codice-skills` de quien está
   * logueado (lo crea si no existe) y la registra en el catálogo. Opcional: el mock de
   * desarrollo no lo implementa.
   */
  publishLocalSkill?(
    bundle: LocalSkillBundle,
    onProgress?: (progress: PublishProgress) => void
  ): Promise<CatalogSkill>;
  /**
   * Confirma cambios (un solo commit) sobre una skill que está en un repo de quien está
   * logueado y actualiza su registro en el catálogo. Opcional: el mock no lo implementa.
   */
  commitSkillChanges?(
    skillId: string,
    changes: SkillFileChange[],
    options?: CommitSkillOptions
  ): Promise<CatalogSkill>;
  /**
   * Hace que el catálogo apunte al último commit del repo propio de quien está logueado. El
   * catálogo lee cada skill fijada a un commit; si se editó por fuera (directo en GitHub), este
   * paso la pone al día. Opcional: el mock no lo implementa.
   */
  syncSkillToLatest?(skillId: string): Promise<CatalogSkill>;
  /**
   * Resuelve una skill pública de GitHub a partir de `source` (`owner/repo`) y una pista
   * `skillId` (como los entregados por skills.sh), fijando su lectura a un `commitSha` real.
   */
  inspectGithubSkillByHint?(
    source: string,
    skillId: string
  ): Promise<ResolvedGithubSkillHint>;
  /**
   * Lee un archivo de texto acotado de una skill pública fijada a un `commitSha` concreto.
   */
  getGithubFileAtSha?(
    repo: string,
    skillPath: string,
    filePath: string,
    commitSha: string
  ): Promise<string>;
  /**
   * Descarga el contenido de un archivo de una skill registrada fijada a su `commitSha`.
   */
  getSkillFileContent?(skillId: string, filePath: string): Promise<string>;
}

/** Resultado de resolver una skill externa de GitHub a partir de `(source, skillId)`. */
export interface ResolvedGithubSkillHint {
  skill: CatalogSkill;
  /** URL canónica de GitHub lista para `registerSkillFromUrl`. */
  canonicalUrl: string;
}

/* ------------------------------------------------------------------ */
/* Clases compartidas (Códice → Clases → Comunidad)                    */
/* ------------------------------------------------------------------ */

/**
 * Compartir clases a través de GitHub. Todos los métodos exigen sesión salvo que se diga lo contrario
 * y lanzan `CatalogError` (`githubCatalogService`) con estos códigos:
 *  - `auth_required`: no hay sesión o expiró.
 *  - `invalid_input`: la clase o el estado compartido no son válidos.
 *  - `not_found`: la clase compartida ya no existe (repo, carpeta o Issue borrados).
 *  - `forbidden` / `rate_limit` / `network` / `github`: errores de GitHub, igual que el resto del catálogo.
 *  - `not_configured`: falta configurar el catálogo (`VITE_CATALOG_REPO`).
 */
export interface LessonSharingApi {
  /**
   * Publica la clase: un único commit con `classes/<id>/clase.json` y `CLASE.md` en
   * `<login>/codice-skills` (lo crea si no existe) y un Issue `[class]` en el catálogo. Es
   * idempotente: si ya hay un Issue `[class]` de esta persona para ese id, lo actualiza en lugar de
   * duplicarlo. Devuelve el estado que el llamador guarda en `lesson.shared`.
   */
  shareLesson(lesson: import('./lessons').Lesson): Promise<import('./lessons').LessonShare>;
  /** Publica los cambios de una clase ya compartida (`lesson.shared` es obligatorio). Nuevo commit, mismo Issue. */
  updateSharedLesson(lesson: import('./lessons').Lesson): Promise<import('./lessons').LessonShare>;
  /**
   * Retira la clase compartida: commit que borra `classes/<id>/` y cierra el Issue. No toca la clase
   * local. Si ya no existía, termina sin error.
   */
  unshareLesson(share: import('./lessons').LessonShare): Promise<void>;
  /**
   * Clases compartidas por cualquiera (incluida la propia), solo metadatos y sin cuerpo, de la más
   * reciente a la más antigua. Descarta las entradas que no pasan `toCommunityLesson`.
   */
  listCommunityLessons(): Promise<import('./lessons').CommunityLesson[]>;
  /** Carga el cuerpo de una clase de Comunidad desde su commit fijado. */
  getCommunityLesson(lesson: import('./lessons').CommunityLesson): Promise<import('./lessons').CommunityLesson>;
}

/**
 * Skill externa (p. ej. resuelta desde `skills.sh` con `inspectGithubSkillByHint`)
 * abierta en `SkillDetailPage` en modo vista previa de solo lectura fijada a `commitSha`.
 */
export interface CatalogSkillPreview {
  skill: CatalogSkill;
  /** URL canónica de GitHub lista para `registerSkillFromUrl`. */
  canonicalUrl: string;
  /** Etiqueta de origen (ej. `'skills.sh'`). */
  sourceLabel?: string;
  /** Enlace a la ficha externa en skills.sh, si aplica. */
  externalUrl?: string;
  /** Comando rápido `npx skills add ...`, si aplica. */
  npxCommand?: string;
}

/** Contrato compartido entre `src/App.tsx` y `src/components/catalog/CatalogDetailRoute.tsx`. */
export interface CatalogDetailRouteProps {
  /** `CatalogSkill.id` seleccionado, o null si no hay ninguno. */
  skillId: string | null;
  /** Vista previa de solo lectura fijada a `commitSha` (cuando viene de `Explorar`). */
  previewSkill?: CatalogSkillPreview | null;
  onBack: () => void;
  /** Texto del botón de volver (por defecto "Catálogo"). */
  backLabel?: string;
  /** Importa al catálogo comunitario la skill abierta en vista previa. */
  onImportPreview?: (preview: CatalogSkillPreview) => Promise<void>;
  /** `true` mientras está en curso la importación de la vista previa. */
  importingPreview?: boolean;
  /** Abre la pantalla de acceso (el inicio de sesión con GitHub vive allí). */
  onRequestLogin: () => void;
}
