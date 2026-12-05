import React from 'react';
import chatgptIcon from '../../assets/ai-icons/chatgpt.png';
import claudeIcon from '../../assets/ai-icons/claude.png';
import deepseekIcon from '../../assets/ai-icons/deepseek.png';
import geminiIcon from '../../assets/ai-icons/gemini.png';
import opencodeIcon from '../../assets/ai-icons/opencode.png';
import {
  clamp,
  hash,
  layoutWord,
  lookAt,
  seatPoint,
  stepFloater,
  timeline,
  type Floater,
  type Seat,
} from './crewMath';
import './codiceCrewBand.css';

/**
 * Banda final de la portada: «CÓDICE STUDIO» estampado en tinta seca gigante y, sobre sus letras, las
 * fichas 3D de los agentes de IA compatibles (Claude Code, Codex, Gemini, DeepSeek y OpenCode).
 *
 * Al entrar en pantalla se reproduce un guion corto: el suelo se dibuja, las letras se estampan una a
 * una, los agentes aparecen y empiezan a caer los garabatos de código. Después sigue viva: el relieve
 * de cada ficha sigue al puntero, las letras se sacuden al pasar por encima, un clic o `Enter` hace
 * saltar a un agente y los garabatos huyen del puntero y revientan al pulsarlos.
 *
 * Sin dependencias ni red: todo es SVG en línea y los iconos son PNG locales de `src/assets/ai-icons/`.
 * Respeta `prefers-reduced-motion` y duerme cuando no está en pantalla. En móvil la palabra se parte en
 * dos líneas para que las fichas sigan siendo legibles.
 */

type AgentId = 'claude' | 'chatgpt' | 'gemini' | 'deepseek' | 'opencode';

interface CrewMember {
  id: AgentId;
  /** Nombre accesible del botón. */
  name: string;
  src: string;
  /** Índice de la letra de la palabra completa («CÓDICE STUDIO», con el espacio) donde vive. */
  letter: number;
  /** `front` se apoya en el suelo delante de la letra; `top` se sienta sobre ella. */
  seat: Seat;
  /** Desliza la ficha a lo largo de la letra, en anchos de letra. */
  offset?: number;
  says: string;
  pixelArt?: boolean;
}

const WORDMARK = 'CÓDICE STUDIO';

const CREW: readonly CrewMember[] = [
  { id: 'claude', name: 'Claude Code', src: claudeIcon, letter: 0, seat: 'top', says: 'Skills listas para Claude Code.', pixelArt: true },
  { id: 'chatgpt', name: 'Codex', src: chatgptIcon, letter: 3, seat: 'top', says: 'Codex también lee SKILL.md.' },
  { id: 'gemini', name: 'Gemini', src: geminiIcon, letter: 5, seat: 'top', says: 'Gemini CLI, a bordo.' },
  { id: 'deepseek', name: 'DeepSeek', src: deepseekIcon, letter: 8, seat: 'top', says: 'Ligero y al grano.' },
  { id: 'opencode', name: 'OpenCode', src: opencodeIcon, letter: 10, seat: 'top', says: 'Código abierto, siempre.', pixelArt: true },
];

type DoodleKind = 'star' | 'sparkle' | 'bolt' | 'code' | 'braces' | 'spiral' | 'plane' | 'commit';

const DOODLES: readonly DoodleKind[] = ['code', 'star', 'commit', 'sparkle', 'braces', 'bolt', 'plane', 'spiral'];
const DOODLE_COUNT = 12;

const INK = '#f1f5f9';
const ACCENT = '#0ea5e9';
const SOFT = '#94a3b8';
const SURFACE = '#121722';

const FONT_SIZE = 200;
const WORD_FONT = '"Arial Black", "Helvetica Neue", Helvetica, Arial, sans-serif';

/** Tamaño de una ficha en su propio espacio (unidades de 144 por cap). */
const TILE = 104;
const TILE_DEPTH = { x: 5, y: 7 };
const ICON = 68;
const TILE_UNITS = 144;

type Metrics = { advances: number[]; cap: number };

const estimate = (chars: string[]): Metrics => ({
  advances: chars.map((c) => (c === ' ' ? 0.3 : /[IJ1]/.test(c) ? 0.42 : /[MW]/.test(c) ? 0.98 : 0.76) * FONT_SIZE),
  cap: 0.73 * FONT_SIZE,
});

const measure = (word: string, family: string): Metrics | null => {
  if (typeof document === 'undefined') return null;
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return null;
  ctx.font = `900 ${FONT_SIZE}px ${family}`;
  const chars = Array.from(word);
  const advances: number[] = [];
  let prev = 0;
  for (let i = 0; i < chars.length; i++) {
    const now = ctx.measureText(chars.slice(0, i + 1).join('')).width;
    advances.push(now - prev);
    prev = now;
  }
  const m = ctx.measureText(word.replace(/\s/g, '') || 'H');
  const cap = m.actualBoundingBoxAscent > 0 ? m.actualBoundingBoxAscent : 0.73 * FONT_SIZE;
  return { advances, cap };
};

const useIso = typeof window !== 'undefined' ? React.useLayoutEffect : React.useEffect;

/** Cada garabato en una caja de 32 unidades centrada en (0, 0). Solo paleta carbón + cian. */
const Doodle = ({ kind }: { kind: DoodleKind }) => {
  switch (kind) {
    case 'star':
      return <path fill={ACCENT} d="M0 -13 L3.6 -4.4 L13 -4 L5.8 2.2 L8.2 12 L0 6.6 L-8.2 12 L-5.8 2.2 L-13 -4 L-3.6 -4.4 Z" />;
    case 'bolt':
      return <path fill={ACCENT} d="M3 -14 L-8 2 L-1 2 L-4 14 L8 -3 L1 -3 Z" />;
    case 'sparkle':
      return <path fill={INK} d="M0 -13 C1 -4 4 -1 13 0 C4 1 1 4 0 13 C-1 4 -4 1 -13 0 C-4 -1 -1 -4 0 -13 Z" />;
    case 'spiral':
      return <path fill="none" stroke={SOFT} strokeWidth="2.4" d="M0 0 C2 -2 4 0 3 3 C1 6 -4 5 -5 1 C-6 -4 -1 -8 4 -7 C9 -5 10 2 7 6" />;
    case 'code':
      return <path fill="none" stroke={ACCENT} strokeWidth="3" d="M-5 -9 L-13 0 L-5 9 M5 -9 L13 0 L5 9 M2 -11 L-2 11" />;
    case 'braces':
      return (
        <path
          fill="none"
          stroke={INK}
          strokeWidth="2.6"
          d="M-3 -12 C-8 -12 -8 -8 -8 -4 C-8 -1 -10 0 -12 0 C-10 0 -8 1 -8 4 C-8 8 -8 12 -3 12 M3 -12 C8 -12 8 -8 8 -4 C8 -1 10 0 12 0 C10 0 8 1 8 4 C8 8 8 12 3 12"
        />
      );
    case 'commit':
      return (
        <>
          <path fill="none" stroke={SOFT} strokeWidth="2.6" d="M-14 0 L-6 0 M6 0 L14 0" />
          <circle fill={ACCENT} cx="0" cy="0" r="6" />
        </>
      );
    case 'plane':
      return (
        <>
          <path fill={SURFACE} d="M-13 -1 L13 -10 L4 12 L0 3 Z" />
          <path fill="none" d="M0 3 L13 -10 M0 3 L-2 9 L2 5" />
        </>
      );
  }
  return null;
};

interface Placed {
  i: number;
  m: CrewMember;
  seat: Seat;
  scale: number;
  x: number;
  y: number;
}

export interface CodiceCrewBandProps {
  /** Palabra gigante. Por defecto «CÓDICE STUDIO». */
  wordmark?: string;
  /** Altura mínima de la banda, una longitud definida. */
  height?: string;
  /** Pointer, hover y clic activos. Por defecto `true`. */
  interactive?: boolean;
  className?: string;
}

export function CodiceCrewBand({
  wordmark = WORDMARK,
  height = 'clamp(380px, 54vw, 680px)',
  interactive = true,
  className,
}: CodiceCrewBandProps) {
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const word = wordmark.toUpperCase();
  const chars = React.useMemo(() => Array.from(word), [word]);

  const rootRef = React.useRef<HTMLDivElement | null>(null);
  const svgRef = React.useRef<SVGSVGElement | null>(null);
  const worldRef = React.useRef<HTMLDivElement | null>(null);
  const faceRefs = React.useRef<(SVGGElement | null)[]>([]);
  const doodleRefs = React.useRef<(HTMLDivElement | null)[]>([]);

  const [metrics, setMetrics] = React.useState<Metrics>(() => estimate(chars));
  const [play, setPlay] = React.useState(false);
  const [reduced, setReduced] = React.useState(false);
  const [stacked, setStacked] = React.useState(false);
  const [talking, setTalking] = React.useState(-1);
  const [hopping, setHopping] = React.useState(-1);
  const talkTimer = React.useRef(0);

  // Mide la tipografía real y repite al llegar fuentes tardías.
  useIso(() => {
    const run = () => {
      const m = measure(word, WORD_FONT);
      if (m) setMetrics(m);
    };
    run();
    const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
    if (!fonts) return;
    let alive = true;
    fonts.ready.then(() => alive && run());
    fonts.addEventListener?.('loadingdone', run);
    return () => {
      alive = false;
      fonts.removeEventListener?.('loadingdone', run);
    };
  }, [word]);

  // Móvil: la palabra se parte en una línea por palabra.
  React.useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(max-width: 639px)');
    const on = () => setStacked(mq.matches);
    on();
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);

  const cap = metrics.cap;

  // Cada letra con su fila, su borde izquierdo y su ancho.
  const glyphs = React.useMemo(() => {
    const rows: number[][] = [[]];
    chars.forEach((c, i) => {
      if (stacked && c === ' ') {
        if (rows[rows.length - 1].length) rows.push([]);
        return;
      }
      rows[rows.length - 1].push(i);
    });
    const out: ({ c: string; row: number; x: number; w: number } | null)[] = chars.map(() => null);
    const widths: number[] = [];
    rows.forEach((idx, r) => {
      const lay = layoutWord(idx.map((i) => metrics.advances[i] ?? 0), -0.02, FONT_SIZE);
      idx.forEach((i, k) => {
        out[i] = { c: chars[i], row: r, x: lay.x[k], w: lay.w[k] };
      });
      widths.push(lay.width);
    });
    return { list: out, widths, rows: rows.length };
  }, [chars, metrics, stacked]);

  // Distancia entre líneas base: deja sitio a las fichas que se sientan sobre la segunda línea.
  const rowStep = React.useMemo(() => {
    const tile = (TILE + TILE_DEPTH.y) * (cap / TILE_UNITS);
    const topOnLower = CREW.some((m) => m.seat === 'top' && (glyphs.list[m.letter]?.row ?? 0) > 0);
    return cap + (topOnLower ? tile + 36 : 48);
  }, [cap, glyphs]);

  const placed = React.useMemo(() => {
    const out: Placed[] = [];
    CREW.forEach((m, i) => {
      const g = glyphs.list[Math.min(m.letter, chars.length - 1)];
      if (!g) return;
      const scale = cap / TILE_UNITS;
      const p = seatPoint(m.seat, g.x, g.w, cap, m.offset ?? 0);
      out.push({ i, m, seat: m.seat, scale, x: p.x, y: p.y + g.row * rowStep });
    });
    return out;
  }, [glyphs, chars.length, cap, rowStep]);

  const width = Math.max(1, ...glyphs.widths);
  const lastBase = (glyphs.rows - 1) * rowStep;

  // La caja del SVG abraza la palabra, los agentes y el suelo.
  const view = React.useMemo(() => {
    let l = 0;
    let r = width;
    let t = -cap;
    let b = lastBase + 30;
    for (const p of placed) {
      l = Math.min(l, p.x - (TILE / 2 + TILE_DEPTH.x) * p.scale);
      r = Math.max(r, p.x + (TILE / 2 + TILE_DEPTH.x) * p.scale);
      t = Math.min(t, p.y - (TILE + 4) * p.scale);
    }
    const pad = 24;
    return { x: l - pad, y: t - pad, w: r - l + pad * 2, h: b - t + pad * 2 };
  }, [width, placed, cap, lastBase]);

  const tl = timeline(chars.length, placed.length);

  const ground = React.useMemo(() => {
    const x0 = view.x + 6;
    const x1 = view.x + view.w - 6;
    let d = `M${x0.toFixed(1)} 6`;
    const n = 14;
    for (let k = 1; k <= n; k++) {
      const x = x0 + ((x1 - x0) * k) / n;
      d += ` Q${(x - (x1 - x0) / n / 2).toFixed(1)} ${(6 + (hash(k * 3.1) - 0.5) * 5).toFixed(1)} ${x.toFixed(1)} ${(6 + (hash(k * 7.7) - 0.5) * 2).toFixed(1)}`;
    }
    let tufts = '';
    for (let k = 0; k < 22; k++) {
      const x = x0 + 20 + hash(k * 11.3) * (x1 - x0 - 40);
      const s = 0.7 + hash(k * 5.9) * 0.6;
      tufts += `M${x.toFixed(1)} 6 l${(2 * s).toFixed(1)} ${(-9 * s).toFixed(1)} M${(x + 3 * s).toFixed(1)} 6 l${(1 * s).toFixed(1)} ${(-12 * s).toFixed(1)} M${(x + 6 * s).toFixed(1)} 6 l${(-1 * s).toFixed(1)} ${(-7 * s).toFixed(1)} `;
    }
    const pebbles = Array.from({ length: 9 }, (_, k) => ({
      x: x0 + 40 + hash(k * 17.1) * (x1 - x0 - 80),
      y: 14 + hash(k * 2.3) * 8,
      r: 2 + hash(k * 9.4) * 2.6,
    }));
    return { d, tufts, pebbles };
  }, [view]);

  // ---- garabatos ----
  const doodleList = React.useMemo(
    () =>
      Array.from({ length: DOODLE_COUNT }, (_, k) => ({
        kind: DOODLES[k % DOODLES.length],
        size: 22 + hash(k * 4.7) * 14,
      })),
    [],
  );

  const sim = React.useRef({
    floaters: [] as Floater[],
    w: 0,
    h: 0,
    px: NaN,
    py: NaN,
    inside: false,
    visible: false,
    gaze: [] as { x: number; y: number; tx: number; ty: number; next: number }[],
    seed: 1,
    start: 0,
  });

  const paintDoodles = () => {
    const s = sim.current;
    const k = clamp(s.w / 1100, 0.5, 1);
    for (let i = 0; i < s.floaters.length; i++) {
      const el = doodleRefs.current[i];
      const f = s.floaters[i];
      if (!el || !f) continue;
      let sc = k;
      let op = 1;
      if (f.pop > 0) {
        const age = 1.4 - f.pop;
        sc = k * (1 + Math.min(1, age / 0.3) * 0.7);
        op = Math.max(0, 1 - age / 0.3);
      }
      el.style.transform = `translate3d(${f.x.toFixed(1)}px,${f.y.toFixed(1)}px,0) rotate(${f.rot.toFixed(1)}deg) scale(${sc.toFixed(3)})`;
      el.style.opacity = String(op);
    }
  };

  // Reparte los garabatos cuando el mundo tiene tamaño y los conserva al redimensionar.
  useIso(() => {
    const el = worldRef.current;
    if (!el) return;
    const s = sim.current;
    const size = () => {
      const r = el.getBoundingClientRect();
      const ow = s.w;
      const oh = s.h;
      s.w = r.width;
      s.h = r.height;
      if (s.floaters.length !== doodleList.length || !ow) {
        s.floaters = doodleList.map((_, k) => ({
          x: (0.04 + 0.92 * ((k + hash(k * 9.1) * 0.8) / Math.max(1, doodleList.length))) * r.width,
          y: (0.02 + hash(k * 3.3) * 0.56) * r.height,
          vx: 0,
          vy: 0,
          rot: (hash(k * 1.7) - 0.5) * 50,
          vr: (hash(k * 6.1) - 0.5) * 30,
          fall: 9 + hash(k * 2.9) * 16,
          phase: hash(k * 8.3) * Math.PI * 2,
          pop: 0,
        }));
      } else if (ow && oh) {
        for (const f of s.floaters) {
          f.x *= r.width / ow;
          f.y *= r.height / oh;
        }
      }
      paintDoodles();
    };
    size();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(size);
    ro.observe(el);
    return () => ro.disconnect();
    // paintDoodles lee solo refs: no hace falta como dependencia.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doodleList]);

  // ---- movimiento reducido ----
  React.useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setReduced(mq.matches);
    on();
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);

  // ---- el guion arranca al entrar en pantalla; el bucle duerme fuera de ella ----
  React.useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const s = sim.current;
    if (typeof IntersectionObserver === 'undefined') {
      s.visible = true;
      setPlay(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          s.visible = e.isIntersecting;
          if (e.isIntersecting && e.intersectionRatio > 0.12) setPlay(true);
        }
      },
      { threshold: [0, 0.12, 0.3] },
    );
    io.observe(root);
    return () => io.disconnect();
  }, []);

  React.useEffect(() => {
    if (play && !sim.current.start) sim.current.start = performance.now();
  }, [play]);

  // ---- el bucle vivo: relieve de las fichas y garabatos ----
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const s = sim.current;
    let raf = 0;
    let last = performance.now();
    const rand = () => {
      s.seed = (s.seed * 16807) % 2147483647;
      return s.seed / 2147483647;
    };
    const svgPoint = (svg: SVGSVGElement, cx: number, cy: number) => {
      const m = svg.getScreenCTM();
      if (!m) return null;
      const inv = m.inverse();
      return { x: inv.a * cx + inv.c * cy + inv.e, y: inv.b * cx + inv.d * cy + inv.f };
    };
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!s.visible || document.hidden) {
        last = now;
        return;
      }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = now / 1000;
      const svg = svgRef.current;
      const world = worldRef.current;

      // relieve de las fichas: miran al puntero y, sin él, a un vecino o al vacío
      let target: { x: number; y: number } | null = null;
      if (svg && s.inside && interactive) target = svgPoint(svg, s.px, s.py);
      for (let c = 0; c < placed.length; c++) {
        const p = placed[c];
        const g = (s.gaze[c] ||= { x: 0, y: 0, tx: 0, ty: 0, next: 0 });
        if (!target && t > g.next) {
          const other = placed[(c + 1 + Math.floor(rand() * Math.max(1, placed.length - 1))) % placed.length];
          if (other && rand() < 0.45) {
            g.tx = other.x;
            g.ty = other.y - 60 * other.scale;
          } else {
            g.tx = p.x + (rand() - 0.5) * 900;
            g.ty = p.y - 80 * p.scale + (rand() - 0.5) * 500;
          }
          g.next = t + 1.4 + rand() * 2.6;
        }
        const o = lookAt(p.x, p.y - (TILE / 2) * p.scale, target ? target.x : g.tx, target ? target.y : g.ty, 4.5, 260);
        const ease = Math.min(1, dt * (target ? 14 : 6));
        g.x += (o.x - g.x) * ease;
        g.y += (o.y - g.y) * ease;
        faceRefs.current[c]?.setAttribute('transform', `translate(${g.x.toFixed(2)} ${g.y.toFixed(2)})`);
      }

      // garabatos
      if (world && s.floaters.length) {
        const started = play && s.start ? now - s.start > tl.doodles || reduced : false;
        if (started) {
          const r = world.getBoundingClientRect();
          const px = s.inside && interactive ? s.px - r.left : NaN;
          const py = s.inside && interactive ? s.py - r.top : NaN;
          if (!reduced) for (const f of s.floaters) stepFloater(f, dt, t, s.w, s.h, px, py, 110, rand);
          paintDoodles();
        }
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // paintDoodles lee solo refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placed, play, reduced, interactive, tl.doodles]);

  React.useEffect(() => () => window.clearTimeout(talkTimer.current), []);

  const onPointerMove = (e: React.PointerEvent) => {
    const s = sim.current;
    s.px = e.clientX;
    s.py = e.clientY;
    s.inside = true;
  };
  const onPointerLeave = () => {
    sim.current.inside = false;
  };

  const poke = (c: number) => {
    if (!interactive) return;
    setTalking(c);
    setHopping(-1);
    requestAnimationFrame(() => setHopping(c));
    window.clearTimeout(talkTimer.current);
    talkTimer.current = window.setTimeout(() => {
      setTalking(-1);
      setHopping(-1);
    }, 2600);
  };

  const popDoodle = (k: number) => {
    if (!interactive) return;
    const f = sim.current.floaters[k];
    if (f && f.pop <= 0) {
      f.pop = 1.4;
      paintDoodles();
    }
  };

  const pct = (v: number, base: number, span: number) => `${(((v - base) / span) * 100).toFixed(3)}%`;
  const half = TILE / 2;

  return (
    <div
      ref={rootRef}
      className={`ccb${className ? ` ${className}` : ''}`}
      role="group"
      aria-label="Códice Studio, compatible con los principales agentes de IA"
      data-play={play || reduced ? '1' : '0'}
      data-interactive={interactive ? '1' : '0'}
      style={{ minHeight: height }}
      onPointerMove={onPointerMove}
      onPointerDown={onPointerMove}
      onPointerLeave={onPointerLeave}
    >
      <div className="ccb-world" ref={worldRef}>
        <div className="ccb-stage">
          <svg
            ref={svgRef}
            className="ccb-svg"
            viewBox={`${view.x.toFixed(1)} ${view.y.toFixed(1)} ${view.w.toFixed(1)} ${view.h.toFixed(1)}`}
            role="group"
            aria-label="Agentes de IA compatibles"
          >
            <defs>
              <filter id={`${uid}-ink`} x="-4%" y="-6%" width="108%" height="112%">
                <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="3" seed="11" result="edge" />
                <feDisplacementMap in="SourceGraphic" in2="edge" scale="5" xChannelSelector="R" yChannelSelector="G" result="rough" />
                <feTurbulence type="fractalNoise" baseFrequency="0.018 0.32" numOctaves="2" seed="4" result="streak" />
                <feColorMatrix in="streak" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -16 4.7" result="streakA" />
                <feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="1" seed="9" result="speck" />
                <feColorMatrix in="speck" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -24 6.0" result="speckA" />
                <feComposite in="streakA" in2="speckA" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result="holes" />
                <feComposite in="rough" in2="holes" operator="out" />
              </filter>
            </defs>

            {Array.from({ length: glyphs.rows }, (_, r) => (
              <g key={`ground${r}`} className="ccb-ground" transform={`translate(0 ${(r * rowStep).toFixed(1)})`}>
                <path className="ccb-draw" pathLength={1} d={ground.d} style={{ '--d': `${tl.ground + r * 200}ms` } as React.CSSProperties} />
                <path className="ccb-tufts ccb-fade" d={ground.tufts} style={{ '--d': `${tl.ground + 500}ms` } as React.CSSProperties} />
                {ground.pebbles.map((pb, k) => (
                  <ellipse key={k} className="ccb-pebble ccb-fade" cx={pb.x} cy={pb.y} rx={pb.r * 1.5} ry={pb.r} style={{ '--d': `${tl.ground + 600}ms` } as React.CSSProperties} />
                ))}
              </g>
            ))}

            <g aria-hidden="true">
              {chars.map((c, i) => {
                const g = glyphs.list[i];
                if (!g || c === ' ') return null;
                const y = g.row * rowStep;
                return (
                  <g key={i} transform={`translate(0 ${y.toFixed(1)})`}>
                    <g
                      className="ccb-letter"
                      style={{ '--d': `${tl.letter(i)}ms`, '--r': `${((hash(i * 2.3) - 0.5) * 9).toFixed(2)}deg` } as React.CSSProperties}
                    >
                      <g className="ccb-glyph">
                        <text x={g.x} y={0} fontSize={FONT_SIZE} fontWeight={900} style={{ fontFamily: WORD_FONT }} filter={`url(#${uid}-ink)`}>
                          {c}
                        </text>
                      </g>
                      <path
                        className="ccb-dust"
                        d={`M${g.x - 6} -6 l-16 -6 M${g.x - 4} -16 l-12 -12 M${g.x + g.w + 6} -6 l16 -6 M${g.x + g.w + 4} -16 l12 -12`}
                      />
                    </g>
                  </g>
                );
              })}
            </g>

            {placed.map((p) => (
              <g key={p.m.id} transform={`translate(${p.x.toFixed(2)} ${p.y.toFixed(2)}) scale(${p.scale.toFixed(4)})`}>
                <g className={`ccb-arrive ccb-arrive-${p.seat}`} style={{ '--d': `${tl.member(p.i)}ms` } as React.CSSProperties}>
                  <g className={`ccb-hopper${hopping === p.i ? ' is-hop' : ''}`}>
                    <ellipse className="ccb-shadow" cx="0" cy="2" rx="50" ry="5" />
                    {/* grosor de la ficha: fija, mientras la cara se desplaza con el puntero */}
                    <rect className="ccb-depth" x={-half + TILE_DEPTH.x} y={-TILE + TILE_DEPTH.y} width={TILE} height={TILE} rx="20" />
                    <g
                      ref={(el) => {
                        faceRefs.current[p.i] = el;
                      }}
                    >
                      <rect className="ccb-face" x={-half} y={-TILE} width={TILE} height={TILE} rx="20" />
                      <path className="ccb-shine" d={`M${-half + 14} ${-TILE + 3} L${half - 14} ${-TILE + 3}`} />
                      <g className={`ccb-icon ccb-icon-${p.m.id}`}>
                        <image
                          href={p.m.src}
                          x={-ICON / 2}
                          y={-TILE / 2 - ICON / 2}
                          width={ICON}
                          height={ICON}
                          preserveAspectRatio="xMidYMid meet"
                          style={p.m.pixelArt ? { imageRendering: 'pixelated' } : undefined}
                        />
                      </g>
                    </g>
                  </g>
                </g>
              </g>
            ))}

            {interactive &&
              placed.map((p) => (
                <rect
                  key={`hit-${p.m.id}`}
                  className="ccb-hit"
                  x={p.x - (half + TILE_DEPTH.x) * p.scale}
                  y={p.y - (TILE + 4) * p.scale}
                  width={(TILE + TILE_DEPTH.x * 2) * p.scale}
                  height={(TILE + 10) * p.scale}
                  rx={14}
                  role="button"
                  tabIndex={0}
                  aria-label={`${p.m.name}: ${p.m.says}`}
                  onClick={() => poke(p.i)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      poke(p.i);
                    }
                  }}
                />
              ))}
          </svg>

          <div className="ccb-bubbles" aria-live="polite">
            {placed.map((p) =>
              talking === p.i ? (
                <div
                  key={p.m.id}
                  className={`ccb-bubble${p.x > view.x + view.w * 0.72 ? ' is-left' : p.x < view.x + view.w * 0.2 ? ' is-right' : ''}`}
                  style={{ left: pct(p.x, view.x, view.w), top: pct(p.y - (TILE + 10) * p.scale, view.y, view.h) }}
                >
                  {p.m.says}
                </div>
              ) : null,
            )}
          </div>
        </div>

        <div className="ccb-doodles" aria-hidden="true">
          {doodleList.map((d, k) => (
            <div
              key={k}
              className="ccb-doodle"
              ref={(el) => {
                doodleRefs.current[k] = el;
              }}
              style={{ width: d.size, height: d.size, marginLeft: -d.size / 2, marginTop: -d.size / 2 }}
              onPointerDown={() => popDoodle(k)}
            >
              <span className="ccb-doodle-in" style={{ '--d': `${tl.doodles + k * 70}ms` } as React.CSSProperties}>
                <svg viewBox="-16 -16 32 32" width={d.size} height={d.size}>
                  <Doodle kind={d.kind} />
                </svg>
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default CodiceCrewBand;
