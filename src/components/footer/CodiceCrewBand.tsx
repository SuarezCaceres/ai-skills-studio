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
  letterAtX,
  makeAgent,
  pokeAgent,
  stepAgent,
  stepFloater,
  timeline,
  type Agent,
  type AgentMode,
  type Floater,
} from './crewMath';
import './codiceCrewBand.css';

/**
 * Banda final de la portada: «CÓDICE STUDIO» estampado en tinta seca gigante y, junto a sus letras,
 * los logos de los agentes de IA compatibles (Claude Code, Codex, Gemini, DeepSeek y OpenCode), sueltos
 * y en movimiento: uno va dando saltitos por el borde de las letras, otro rueda por el suelo delante
 * de ellas, otro flota y se lanza en picado a tocar una letra y otro nada en ondas por encima. Cada
 * vez que uno cae sobre una letra, esta se hunde un poco.
 *
 * Al entrar en pantalla se reproduce un guion corto (suelo, letras, agentes, garabatos) y después sigue
 * viva: el puntero los asusta y hace huir a los garabatos, un clic o `Enter` hace saltar a un agente con
 * una voltereta y su frase, y las letras se sacuden al pasar el puntero.
 *
 * Sin dependencias ni red: todo es SVG en línea y los iconos son PNG locales de `src/assets/ai-icons/`.
 * Respeta `prefers-reduced-motion` (agentes quietos junto a sus letras) y duerme fuera de pantalla.
 * En móvil la palabra se parte en dos líneas para que los logos sigan siendo legibles.
 */

interface CrewMember {
  id: 'claude' | 'chatgpt' | 'gemini' | 'deepseek' | 'opencode';
  /** Nombre accesible del botón. */
  name: string;
  src: string;
  mode: AgentMode;
  /** Primera y última letra del tramo (índices de la palabra completa, con el espacio) por el que se mueve. */
  from: number;
  to: number;
  says: string;
  pixelArt?: boolean;
  /** Margen transparente inferior del PNG (fracción del lado) para apoyar el dibujo y no el recuadro. */
  sink: number;
}

const WORDMARK = 'CÓDICE STUDIO';

const CREW: readonly CrewMember[] = [
  { id: 'claude', name: 'Claude Code', src: claudeIcon, mode: 'walk', from: 0, to: 2, says: 'Skills listas para Claude Code.', pixelArt: true, sink: 0.188 },
  { id: 'chatgpt', name: 'Codex', src: chatgptIcon, mode: 'roll', from: 3, to: 5, says: 'Codex también lee SKILL.md.', sink: 0.09 },
  { id: 'gemini', name: 'Gemini', src: geminiIcon, mode: 'float', from: 2, to: 5, says: 'Gemini CLI, a bordo.', sink: 0.086 },
  { id: 'deepseek', name: 'DeepSeek', src: deepseekIcon, mode: 'swim', from: 7, to: 10, says: 'Ligero y al grano.', sink: 0.191 },
  { id: 'opencode', name: 'OpenCode', src: opencodeIcon, mode: 'walk', from: 10, to: 12, says: 'Código abierto, siempre.', pixelArt: true, sink: 0.098 },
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

/** Altura de letra de referencia y tamaño del logo respecto a ella. */
const REF_CAP = 146;
const ICON_RATIO = 0.66;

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

export interface CodiceCrewBandProps {
  /** Palabra gigante. Por defecto «CÓDICE STUDIO». */
  wordmark?: string;
  /** Altura mínima de la banda, una longitud definida. */
  height?: string;
  /** Pointer, hover y clic activos. Por defecto `true`. */
  interactive?: boolean;
  className?: string;
}

type Glyph = { c: string; row: number; x: number; w: number };

export function CodiceCrewBand({
  wordmark = WORDMARK,
  height = 'clamp(300px, 30vw, 420px)',
  interactive = true,
  className,
}: CodiceCrewBandProps) {
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const word = wordmark.toUpperCase();
  const chars = React.useMemo(() => Array.from(word), [word]);

  const rootRef = React.useRef<HTMLDivElement | null>(null);
  const svgRef = React.useRef<SVGSVGElement | null>(null);
  const worldRef = React.useRef<HTMLDivElement | null>(null);
  const bubbleRef = React.useRef<HTMLDivElement | null>(null);
  const letterRefs = React.useRef<(SVGGElement | null)[]>([]);
  const agentRefs = React.useRef<
    { pos: SVGGElement | null; rot: SVGGElement | null; shadow: SVGEllipseElement | null; hit: SVGRectElement | null }[]
  >([]);
  const doodleRefs = React.useRef<(HTMLDivElement | null)[]>([]);

  const [metrics, setMetrics] = React.useState<Metrics>(() => estimate(chars));
  const [play, setPlay] = React.useState(false);
  const [reduced, setReduced] = React.useState(false);
  const [stacked, setStacked] = React.useState(false);
  const [talking, setTalking] = React.useState(-1);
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
  /** Unidad de escala: 1 cuando la letra mide lo que la de referencia. */
  const k = cap / REF_CAP;
  const size = cap * ICON_RATIO;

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
    const list: (Glyph | null)[] = chars.map(() => null);
    const widths: number[] = [];
    rows.forEach((idx, r) => {
      const lay = layoutWord(idx.map((i) => metrics.advances[i] ?? 0), -0.02, FONT_SIZE);
      idx.forEach((i, n) => {
        list[i] = { c: chars[i], row: r, x: lay.x[n], w: lay.w[n] };
      });
      widths.push(lay.width);
    });
    return { list, widths, rows: rows.length };
  }, [chars, metrics, stacked]);

  // Distancia entre líneas base: deja sitio a los logos que van por encima de la segunda línea.
  const rowStep = cap + size + 100 * k + 20;
  const width = Math.max(1, ...glyphs.widths);
  const lastBase = (glyphs.rows - 1) * rowStep;

  // Tramo y superficie de cada agente, en unidades de la palabra.
  const lanes = React.useMemo(
    () =>
      CREW.map((m, i) => {
        const g0 = glyphs.list[Math.min(m.from, chars.length - 1)];
        const g1 = glyphs.list[Math.min(m.to, chars.length - 1)];
        if (!g0 || !g1) return null;
        const row = g0.row;
        const x0 = g0.x + size * 0.35;
        const x1 = g1.x + g1.w - size * 0.35;
        const base = row * rowStep + (m.mode === 'roll' ? 0 : -cap);
        return { i, m, row, x0, x1, base };
      }).filter(Boolean) as { i: number; m: CrewMember; row: number; x0: number; x1: number; base: number }[],
    [glyphs, chars.length, size, rowStep, cap],
  );

  // La caja del SVG abraza la palabra, el recorrido de los logos y el suelo.
  const view = React.useMemo(() => {
    let l = 0;
    let r = width;
    let t = -cap;
    const b = lastBase + 30;
    for (const a of lanes) {
      const up = a.m.mode === 'swim' ? 92 : a.m.mode === 'float' ? 80 : a.m.mode === 'roll' ? 64 : 36;
      l = Math.min(l, a.x0 - size / 2);
      r = Math.max(r, a.x1 + size / 2);
      t = Math.min(t, a.base - up * k - size);
    }
    const pad = 24;
    return { x: l - pad, y: t - pad, w: r - l + pad * 2, h: b - t + pad * 2 };
  }, [width, lanes, cap, lastBase, size, k]);

  const tl = timeline(chars.length, lanes.length);

  const ground = React.useMemo(() => {
    const x0 = view.x + 6;
    const x1 = view.x + view.w - 6;
    let d = `M${x0.toFixed(1)} 6`;
    const n = 14;
    for (let q = 1; q <= n; q++) {
      const x = x0 + ((x1 - x0) * q) / n;
      d += ` Q${(x - (x1 - x0) / n / 2).toFixed(1)} ${(6 + (hash(q * 3.1) - 0.5) * 5).toFixed(1)} ${x.toFixed(1)} ${(6 + (hash(q * 7.7) - 0.5) * 2).toFixed(1)}`;
    }
    let tufts = '';
    for (let q = 0; q < 22; q++) {
      const x = x0 + 20 + hash(q * 11.3) * (x1 - x0 - 40);
      const sc = 0.7 + hash(q * 5.9) * 0.6;
      tufts += `M${x.toFixed(1)} 6 l${(2 * sc).toFixed(1)} ${(-9 * sc).toFixed(1)} M${(x + 3 * sc).toFixed(1)} 6 l${(1 * sc).toFixed(1)} ${(-12 * sc).toFixed(1)} M${(x + 6 * sc).toFixed(1)} 6 l${(-1 * sc).toFixed(1)} ${(-7 * sc).toFixed(1)} `;
    }
    const pebbles = Array.from({ length: 9 }, (_, q) => ({
      x: x0 + 40 + hash(q * 17.1) * (x1 - x0 - 80),
      y: 14 + hash(q * 2.3) * 8,
      r: 2 + hash(q * 9.4) * 2.6,
    }));
    return { d, tufts, pebbles };
  }, [view]);

  // ---- garabatos ----
  const doodleList = React.useMemo(
    () =>
      Array.from({ length: DOODLE_COUNT }, (_, q) => ({
        kind: DOODLES[q % DOODLES.length],
        size: 22 + hash(q * 4.7) * 14,
      })),
    [],
  );

  const sim = React.useRef({
    floaters: [] as Floater[],
    agents: [] as Agent[],
    w: 0,
    h: 0,
    px: NaN,
    py: NaN,
    inside: false,
    visible: false,
    seed: 1,
    start: 0,
    lastBump: {} as { [letter: number]: number },
  });

  const paintDoodles = () => {
    const s = sim.current;
    const sc0 = clamp(s.w / 1100, 0.5, 1);
    for (let i = 0; i < s.floaters.length; i++) {
      const el = doodleRefs.current[i];
      const f = s.floaters[i];
      if (!el || !f) continue;
      let sc = sc0;
      let op = 1;
      if (f.pop > 0) {
        const age = 1.4 - f.pop;
        sc = sc0 * (1 + Math.min(1, age / 0.3) * 0.7);
        op = Math.max(0, 1 - age / 0.3);
      }
      el.style.transform = `translate3d(${f.x.toFixed(1)}px,${f.y.toFixed(1)}px,0) rotate(${f.rot.toFixed(1)}deg) scale(${sc.toFixed(3)})`;
      el.style.opacity = String(op);
    }
  };

  /** Escribe en el DOM la posición, el giro, el aplastamiento, la sombra y la zona de clic de un agente. */
  const paintAgent = (c: number) => {
    const a = sim.current.agents[c];
    const lane = lanes[c];
    const refs = lane ? agentRefs.current[lane.i] : undefined;
    if (!a || !refs || !lane) return;
    const R = size / 2;
    const flying = a.yo > 0.5 || a.vy > 0;
    const stretch = flying && (a.mode === 'walk' || a.mode === 'roll') ? clamp(Math.abs(a.vy) / (2600 * k), 0, 0.12) : 0;
    const sy = 1 - 0.22 * a.sq + stretch;
    const sx = 1 + 0.16 * a.sq - stretch * 0.6;
    const y = a.baseY - a.yo;
    refs.pos?.setAttribute('transform', `translate(${a.x.toFixed(2)} ${y.toFixed(2)}) scale(${sx.toFixed(3)} ${sy.toFixed(3)})`);
    refs.rot?.setAttribute('transform', `rotate(${(a.rot + a.spin).toFixed(2)})`);
    if (refs.shadow) {
      const ground = a.mode === 'walk' || a.mode === 'roll';
      const lift = clamp(a.yo / (110 * k), 0, 1);
      refs.shadow.setAttribute('cx', a.x.toFixed(2));
      refs.shadow.setAttribute('cy', (a.baseY + 2).toFixed(2));
      refs.shadow.setAttribute('rx', (size * 0.34 * (1 - lift * 0.45)).toFixed(2));
      refs.shadow.style.opacity = ground ? String(0.4 * (1 - lift * 0.7)) : '0';
    }
    if (refs.hit) {
      refs.hit.setAttribute('x', (a.x - R).toFixed(2));
      refs.hit.setAttribute('y', (y - size).toFixed(2));
    }
    const bubble = bubbleRef.current;
    if (bubble && talking === lane.i) {
      const isLeft = a.x > view.x + view.w * 0.72;
      const isRight = a.x < view.x + view.w * 0.2;
      let leftPct = ((a.x - view.x) / view.w) * 100;
      // Acota el globo al ancho del contenedor: la caja inclinada ±2° sobresalía ~3 px en 390 px.
      const cw = bubble.parentElement?.clientWidth ?? 0;
      const bw = bubble.offsetWidth;
      if (cw > 0 && bw > 0 && bw + 12 < cw) {
        const anchor = isLeft ? 0.88 : isRight ? 0.12 : 0.5;
        const pad = 6;
        const px = clamp((leftPct / 100) * cw, anchor * bw + pad, cw - (1 - anchor) * bw - pad);
        leftPct = (px / cw) * 100;
      }
      bubble.style.left = `${leftPct.toFixed(3)}%`;
      bubble.style.top = `${(((y - size - 10 - view.y) / view.h) * 100).toFixed(3)}%`;
      bubble.classList.toggle('is-left', isLeft);
      bubble.classList.toggle('is-right', isRight);
    }
  };

  // Coloca a los agentes en su sitio de partida cuando cambia la maqueta.
  useIso(() => {
    sim.current.agents = lanes.map((l) => makeAgent(l.m.mode, l.x0, l.x1, l.base, hash(l.i * 5.3) * 6));
    for (let c = 0; c < lanes.length; c++) paintAgent(c);
    // paintAgent lee refs y el estado de la simulación. `talking` coloca el globo
    // antes del primer pintado: sin esto asomaba un fotograma por la izquierda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lanes, talking]);

  // Reparte los garabatos cuando el mundo tiene tamaño y los conserva al redimensionar.
  useIso(() => {
    const el = worldRef.current;
    if (!el) return;
    const s = sim.current;
    const size0 = () => {
      const r = el.getBoundingClientRect();
      const ow = s.w;
      const oh = s.h;
      s.w = r.width;
      s.h = r.height;
      if (s.floaters.length !== doodleList.length || !ow) {
        s.floaters = doodleList.map((_, q) => ({
          x: (0.04 + 0.92 * ((q + hash(q * 9.1) * 0.8) / Math.max(1, doodleList.length))) * r.width,
          y: (0.02 + hash(q * 3.3) * 0.56) * r.height,
          vx: 0,
          vy: 0,
          rot: (hash(q * 1.7) - 0.5) * 50,
          vr: (hash(q * 6.1) - 0.5) * 30,
          fall: 9 + hash(q * 2.9) * 16,
          phase: hash(q * 8.3) * Math.PI * 2,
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
    size0();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(size0);
    ro.observe(el);
    return () => ro.disconnect();
    // paintDoodles lee solo refs.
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

  // ---- el bucle vivo: agentes, letras que se hunden y garabatos ----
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
    // Letras por fila, para saber sobre cuál cae un agente.
    const rowsOf = glyphs.list.reduce(
      (acc, g, i) => {
        if (!g || g.c === ' ') return acc;
        (acc[g.row] ||= { idx: [], xs: [], ws: [] });
        acc[g.row].idx.push(i);
        acc[g.row].xs.push(g.x);
        acc[g.row].ws.push(g.w);
        return acc;
      },
      [] as { idx: number[]; xs: number[]; ws: number[] }[],
    );
    const bump = (row: number, x: number, now: number) => {
      const r = rowsOf[row];
      if (!r) return;
      const n = letterAtX(r.xs, r.ws, x);
      if (n < 0) return;
      const i = r.idx[n];
      if (now - (s.lastBump[i] ?? 0) < 260) return;
      s.lastBump[i] = now;
      letterRefs.current[i]?.animate?.(
        [
          { transform: 'none' },
          { transform: 'translateY(2.2%) scale(1.035, 0.955)', offset: 0.35 },
          { transform: 'translateY(-0.8%) scale(0.99, 1.012)', offset: 0.7 },
          { transform: 'none' },
        ],
        { duration: 340, easing: 'ease-out' },
      );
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

      // agentes
      const target = svg && s.inside && interactive ? svgPoint(svg, s.px, s.py) : null;
      for (let c = 0; c < s.agents.length; c++) {
        const a = s.agents[c];
        const lane = lanes[c];
        if (!a || !lane) continue;
        const live = play && s.start && now - s.start > tl.member(c) + 700 && !reduced;
        if (live) {
          if (document.activeElement === agentRefs.current[lane.i]?.hit) a.hold = Math.max(a.hold, 0.3);
          stepAgent(a, dt, t, {
            k,
            radius: size / 2,
            rand,
            threat: target,
            onLand: (x) => bump(lane.row, x, now),
          });
        }
        paintAgent(c);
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
    // paintAgent y paintDoodles leen solo refs y el estado de la simulación.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lanes, glyphs, play, reduced, interactive, tl.doodles, k, size, talking]);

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
    const a = sim.current.agents[c];
    if (a && !reduced) pokeAgent(a, k);
    setTalking(c);
    window.clearTimeout(talkTimer.current);
    talkTimer.current = window.setTimeout(() => setTalking(-1), 2600);
  };

  const popDoodle = (q: number) => {
    if (!interactive) return;
    const f = sim.current.floaters[q];
    if (f && f.pop <= 0) {
      f.pop = 1.4;
      paintDoodles();
    }
  };

  const R = size / 2;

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
                {ground.pebbles.map((pb, q) => (
                  <ellipse key={q} className="ccb-pebble ccb-fade" cx={pb.x} cy={pb.y} rx={pb.r * 1.5} ry={pb.r} style={{ '--d': `${tl.ground + 600}ms` } as React.CSSProperties} />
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
                      ref={(el) => {
                        letterRefs.current[i] = el;
                      }}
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

            {/* sombras de los que van por el suelo o por el borde de las letras */}
            {lanes.map((l) => (
              <ellipse
                key={`sh-${l.m.id}`}
                ref={(el) => {
                  (agentRefs.current[l.i] ||= { pos: null, rot: null, shadow: null, hit: null }).shadow = el;
                }}
                className="ccb-shadow"
                cx={(l.x0 + l.x1) / 2}
                cy={l.base + 2}
                rx={size * 0.34}
                ry={size * 0.05}
              />
            ))}

            {lanes.map((l) => (
              <g
                key={l.m.id}
                ref={(el) => {
                  (agentRefs.current[l.i] ||= { pos: null, rot: null, shadow: null, hit: null }).pos = el;
                }}
              >
                <g className={`ccb-arrive ccb-arrive-${l.m.mode === 'roll' ? 'front' : 'top'}`} style={{ '--d': `${tl.member(l.i)}ms` } as React.CSSProperties}>
                  <g transform={`translate(0 ${(-R + l.m.sink * size).toFixed(2)})`}>
                    <g
                      ref={(el) => {
                        (agentRefs.current[l.i] ||= { pos: null, rot: null, shadow: null, hit: null }).rot = el;
                      }}
                    >
                      <g className={`ccb-icon ccb-icon-${l.m.id}`}>
                        <image
                          className="ccb-pic"
                          href={l.m.src}
                          x={-R}
                          y={-R}
                          width={size}
                          height={size}
                          preserveAspectRatio="xMidYMid meet"
                          style={l.m.pixelArt ? { imageRendering: 'pixelated' } : undefined}
                        />
                      </g>
                    </g>
                  </g>
                </g>
              </g>
            ))}

            {interactive &&
              lanes.map((l) => (
                <rect
                  key={`hit-${l.m.id}`}
                  ref={(el) => {
                    (agentRefs.current[l.i] ||= { pos: null, rot: null, shadow: null, hit: null }).hit = el;
                  }}
                  className="ccb-hit"
                  x={(l.x0 + l.x1) / 2 - R}
                  y={l.base - size}
                  width={size}
                  height={size}
                  rx={size * 0.2}
                  role="button"
                  tabIndex={0}
                  aria-label={`${l.m.name}: ${l.m.says}`}
                  onClick={() => poke(l.i)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      poke(l.i);
                    }
                  }}
                />
              ))}
          </svg>

          <div className="ccb-bubbles" aria-live="polite">
            {lanes.map((l) =>
              talking === l.i ? (
                <div key={l.m.id} ref={bubbleRef} className="ccb-bubble">
                  {l.m.says}
                </div>
              ) : null,
            )}
          </div>
        </div>

        <div className="ccb-doodles" aria-hidden="true">
          {doodleList.map((d, q) => (
            <div
              key={q}
              className="ccb-doodle"
              ref={(el) => {
                doodleRefs.current[q] = el;
              }}
              style={{ width: d.size, height: d.size, marginLeft: -d.size / 2, marginTop: -d.size / 2 }}
              onPointerDown={() => popDoodle(q)}
            >
              <span className="ccb-doodle-in" style={{ '--d': `${tl.doodles + q * 70}ms` } as React.CSSProperties}>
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
