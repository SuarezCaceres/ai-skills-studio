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

export type Seat = 'front' | 'top';

/**
 * Dónde está un agente, en unidades de la palabra (línea base en y = 0, arriba es negativo).
 * `front` se apoya en el suelo delante de la letra y `top` se sienta sobre su borde superior.
 * `offset` lo desliza a lo largo de la letra, en anchos de letra.
 */
export const seatPoint = (
  seat: Seat,
  letterX: number,
  letterW: number,
  cap: number,
  offset: number,
): { x: number; y: number } => {
  const x = letterX + letterW * (0.5 + (Number.isFinite(offset) ? offset : 0));
  return { x, y: seat === 'top' ? -cap : 0 };
};

/**
 * Posición del relieve de una ficha: apunta al objetivo, nunca más lejos de `max` del centro y
 * suavizado cuando el objetivo está cerca para que no salte con el puntero encima.
 */
export const lookAt = (
  ex: number,
  ey: number,
  tx: number,
  ty: number,
  max: number,
  reach: number,
): { x: number; y: number } => {
  const dx = tx - ex;
  const dy = ty - ey;
  const d = Math.hypot(dx, dy);
  if (!Number.isFinite(d) || d < 1e-6 || max <= 0) return { x: 0, y: 0 };
  const k = (max * Math.min(1, d / Math.max(1e-6, reach))) / d;
  return { x: dx * k, y: dy * k };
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
