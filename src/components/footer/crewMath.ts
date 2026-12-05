/**
 * Funciones puras de la banda «Códice Studio» del pie de portada: maquetación de la palabra,
 * asientos de los agentes, mirada, deriva de los garabatos y guion de la animación.
 * Viven fuera del componente para poder probarlas en Node (`scripts/test-footer-crew.mjs`).
 */

/** Hash determinista → [0, 1): cada render coloca la escena igual. */
export const hash = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

/**
 * Maqueta la palabra a partir del avance de cada letra (unidades de fuente): borde izquierdo de cada
 * letra, con `tracking` (em) entre letras, y ancho total. Un avance no finito o negativo cuenta como
 * cero para que un glifo roto no descoloque toda la palabra.
 */
export const layoutWord = (
  advances: number[],
  tracking: number,
  fontSize: number,
): { x: number[]; w: number[]; width: number } => {
  const x: number[] = [];
  const w: number[] = [];
  let at = 0;
  const gap = (Number.isFinite(tracking) ? tracking : 0) * fontSize;
  for (let i = 0; i < advances.length; i++) {
    const a = Number.isFinite(advances[i]) && advances[i] > 0 ? advances[i] : 0;
    x.push(at);
    w.push(a);
    at += a + (i < advances.length - 1 ? gap : 0);
  }
  return { x, w, width: Math.max(0, at) };
};

/** Índice de la letra cuyo tramo [x, x + w] contiene `x`, o la más cercana; -1 si no hay letras. */
export const letterAtX = (xs: number[], ws: number[], x: number): number => {
  let best = -1;
  let bestD = Infinity;
  for (let i = 0; i < xs.length; i++) {
    if (!(ws[i] > 0)) continue;
    const d = x < xs[i] ? xs[i] - x : x > xs[i] + ws[i] ? x - (xs[i] + ws[i]) : 0;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
};

/**
 * Cómo se mueve cada agente por la palabra:
 * - `walk`: va dando saltitos por el borde superior de las letras.
 * - `roll`: rueda por el suelo, delante de las letras.
 * - `float`: flota sobre las letras y de vez en cuando se lanza en picado a tocar una.
 * - `swim`: nada en ondas por encima de la palabra.
 */
export type AgentMode = 'walk' | 'roll' | 'float' | 'swim';

export type Agent = {
  mode: AgentMode;
  /** Centro horizontal, en unidades de la palabra. */
  x: number;
  tx: number;
  /** Tramo por el que se mueve. */
  x0: number;
  x1: number;
  /** Altura de la superficie donde se apoya (borde superior de la letra o suelo). */
  baseY: number;
  /** Altura sobre la superficie (hacia arriba) y velocidad vertical. */
  yo: number;
  vy: number;
  /** Giro base y giro extra de una voltereta (grados). */
  rot: number;
  spin: number;
  /** Aplastamiento al caer: 1 recién caído, 0 en reposo. */
  sq: number;
  dir: 1 | -1;
  wait: number;
  hold: number;
  cool: number;
  phase: number;
  bumped: boolean;
  needTarget: boolean;
};

export const makeAgent = (mode: AgentMode, x0: number, x1: number, baseY: number, phase: number): Agent => {
  const lo = Math.min(x0, x1);
  const hi = Math.max(x0, x1);
  const mid = (lo + hi) / 2;
  const air = mode === 'float' || mode === 'swim';
  return {
    mode,
    x: mid,
    tx: mid,
    x0: lo,
    x1: hi,
    baseY,
    yo: air ? 60 : 0,
    vy: 0,
    rot: 0,
    spin: 0,
    sq: 0,
    dir: 1,
    wait: 0.4 + (Math.abs(phase) % 1) * 1.5,
    hold: 0,
    cool: 0,
    phase,
    bumped: false,
    needTarget: true,
  };
};

/** Un clic: salto y voltereta. */
export const pokeAgent = (a: Agent, k: number): void => {
  if (a.mode === 'walk' || a.mode === 'roll') {
    if (a.yo <= 0 && a.vy <= 0) a.vy = 430 * k;
  } else {
    a.yo += 38 * k;
  }
  a.spin = a.dir * 360;
  a.hold = 2.6;
};

export type AgentStepOptions = {
  /** Tamaño de las unidades: altura de la letra / 146. */
  k: number;
  /** Radio del icono, en unidades de la palabra, para que al rodar el giro case con el avance. */
  radius: number;
  rand: () => number;
  /** Puntero en unidades de la palabra, o null. */
  threat: { x: number; y: number } | null;
  /** Se llama cuando el agente cae o pica sobre una letra, con su x. */
  onLand: (x: number) => void;
};

const pickTarget = (a: Agent, k: number, rand: () => number): void => {
  const span = a.x1 - a.x0;
  let tx = a.x0 + rand() * span;
  if (Math.abs(tx - a.x) < 40 * k) tx = a.x < (a.x0 + a.x1) / 2 ? a.x1 - rand() * span * 0.3 : a.x0 + rand() * span * 0.3;
  a.tx = clamp(tx, a.x0, a.x1);
};

/** Un paso del movimiento de un agente. Muta y devuelve el mismo objeto. */
export const stepAgent = (a: Agent, dt: number, t: number, o: AgentStepOptions): Agent => {
  const step = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.05);
  const { k, rand } = o;
  const G = 1500 * k;
  a.sq = Math.max(0, a.sq - step * 4);
  a.cool = Math.max(0, a.cool - step);
  a.hold = Math.max(0, a.hold - step);
  a.spin -= a.spin * Math.min(1, step * 4.5);
  if (Math.abs(a.spin) < 0.5) a.spin = 0;

  if (a.mode === 'walk' || a.mode === 'roll') {
    const air = a.yo > 0 || a.vy > 0;
    // el puntero cerca los asusta
    if (o.threat && a.cool <= 0 && !air) {
      const cy = a.baseY - 48 * k;
      if (Math.hypot(o.threat.x - a.x, o.threat.y - cy) < 110 * k) {
        a.vy = 380 * k;
        a.tx = clamp(a.x + (a.x < o.threat.x ? -1 : 1) * (120 + rand() * 100) * k, a.x0, a.x1);
        a.dir = a.tx >= a.x ? 1 : -1;
        a.wait = 0;
        a.needTarget = false;
        a.cool = 1.4;
      }
    }
    const flying = a.yo > 0 || a.vy > 0;
    if (flying) {
      a.vy -= G * step;
      a.yo += a.vy * step;
      if (a.mode === 'walk' && a.hold <= 0) {
        const d = a.tx - a.x;
        const dx = a.dir * 115 * k * step;
        a.x += Math.abs(dx) > Math.abs(d) ? d : dx;
      }
      if (a.yo <= 0 && a.vy < 0) {
        a.yo = 0;
        a.vy = 0;
        a.sq = 1;
        o.onLand(a.x);
      }
      if (a.mode === 'walk') a.rot += (a.dir * 7 - a.rot) * Math.min(1, step * 10);
    } else if (a.hold > 0) {
      if (a.mode === 'walk') a.rot += (0 - a.rot) * Math.min(1, step * 10);
    } else if (a.wait > 0) {
      a.wait -= step;
      if (a.mode === 'walk') a.rot += (0 - a.rot) * Math.min(1, step * 10);
      if (a.wait <= 0 && a.needTarget) {
        pickTarget(a, k, rand);
        a.needTarget = false;
      }
    } else {
      const d = a.tx - a.x;
      if (Math.abs(d) < 6 * k) {
        a.wait = 0.8 + rand() * 2.2;
        a.needTarget = true;
      } else {
        a.dir = d > 0 ? 1 : -1;
        if (a.mode === 'walk') {
          a.vy = 290 * k;
        } else {
          const dx = a.dir * 78 * k * step;
          const mv = Math.abs(dx) > Math.abs(d) ? d : dx;
          a.x += mv;
          a.rot += (mv / Math.max(1, o.radius)) * (180 / Math.PI);
        }
      }
    }
    return a;
  }

  if (a.mode === 'float') {
    const moving = a.hold <= 0 && a.wait <= 0;
    if (a.hold > 0) {
      // quieto mientras habla
    } else if (a.wait > 0) {
      a.wait -= step;
      if (a.wait <= 0) {
        pickTarget(a, k, rand);
        a.bumped = false;
      }
    } else {
      const d = a.tx - a.x;
      if (Math.abs(d) < 10 * k) {
        a.wait = 1.2 + rand() * 2;
        a.bumped = false;
      } else {
        a.dir = d > 0 ? 1 : -1;
        a.x += d * Math.min(1, step * 1.6);
      }
    }
    const dive = a.wait > 0 && a.wait < 0.5 && !a.bumped && a.hold <= 0;
    const targetY = dive ? 2 * k : (62 + 14 * Math.sin(2.2 * t + a.phase)) * k;
    a.yo += (targetY - a.yo) * Math.min(1, step * (dive ? 14 : 4));
    if (dive && a.yo < 8 * k) {
      a.bumped = true;
      a.sq = 1;
      o.onLand(a.x);
    }
    const lean = moving ? clamp((a.tx - a.x) * 0.05 / k, -14, 14) : 0;
    a.rot += (lean - a.rot) * Math.min(1, step * 6);
    return a;
  }

  // swim
  if (a.hold <= 0) {
    a.x += a.dir * 58 * k * step;
    if (a.x >= a.x1) {
      a.x = a.x1;
      a.dir = -1;
    } else if (a.x <= a.x0) {
      a.x = a.x0;
      a.dir = 1;
    }
  }
  const wave = a.x * 0.02 / k + t * 1.4 + a.phase;
  a.yo = (72 + 16 * Math.sin(wave)) * k;
  a.rot = a.dir * 9 * Math.cos(wave);
  return a;
};

export type Floater = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  fall: number;
  phase: number;
  /** Segundos que quedan de «pop»; 0 significa vivo. */
  pop: number;
};

/**
 * Un paso de la deriva de un garabato: cae a su ritmo y se balancea, el puntero lo empuja dentro de
 * `radius`, vuelve a su deriva al soltarlo y da la vuelta por la caja para que el cielo no se vacíe.
 * Uno reventado espera su temporizador y reaparece por arriba. `rand` da la nueva x al dar la vuelta.
 */
export const stepFloater = (
  f: Floater,
  dt: number,
  t: number,
  w: number,
  h: number,
  px: number,
  py: number,
  radius: number,
  rand: () => number,
): Floater => {
  const step = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.05);
  const m = 40;
  if (f.pop > 0) {
    f.pop -= step;
    if (f.pop <= 0) {
      f.pop = 0;
      f.x = rand() * w;
      f.y = -m;
      f.vx = 0;
      f.vy = f.fall;
    }
    return f;
  }
  const sway = Math.sin(t * 0.7 + f.phase) * 14;
  if (Number.isFinite(px) && Number.isFinite(py) && radius > 0) {
    const dx = f.x - px;
    const dy = f.y - py;
    const d = Math.hypot(dx, dy);
    if (d < radius && d > 0.01) {
      const k = (1 - d / radius) * (1 - d / radius) * 2400;
      f.vx += (dx / d) * k * step;
      f.vy += (dy / d) * k * step;
      f.vr += (dx > 0 ? 1 : -1) * k * 0.004 * step;
    }
  }
  const ease = Math.min(1, step * 2.4);
  f.vx += (sway - f.vx) * ease;
  f.vy += (f.fall - f.vy) * ease;
  f.vr += (Math.sin(f.phase * 3) * 18 - f.vr) * Math.min(1, step * 0.8);
  f.x += f.vx * step;
  f.y += f.vy * step;
  f.rot = (f.rot + f.vr * step) % 360;
  if (f.y > h + m) {
    f.y = -m;
    f.x = rand() * w;
  } else if (f.y < -m * 3) {
    f.y = h + m;
  }
  if (f.x < -m) f.x = w + m;
  else if (f.x > w + m) f.x = -m;
  return f;
};

/**
 * Guion en ms desde que la banda entra en pantalla: se dibuja el suelo, las letras se estampan de
 * izquierda a derecha, los agentes llegan cuando la palabra está abajo y después caen los garabatos.
 */
export const timeline = (letters: number, crew: number) => {
  const L = Math.max(0, Math.floor(letters) || 0);
  const C = Math.max(0, Math.floor(crew) || 0);
  const letter = (i: number) => 160 + i * 80;
  const crewStart = letter(Math.max(0, L - 1)) + 420;
  const member = (j: number) => crewStart + j * 130;
  const doodles = crewStart + Math.max(0, C - 1) * 130 * 0.5;
  const total = Math.max(member(Math.max(0, C - 1)) + 720, letter(Math.max(0, L - 1)) + 560);
  return { ground: 60, letter, crewStart, member, doodles, total };
};
