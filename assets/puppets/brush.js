// Adapted from Lala ui/wedding, copyright (c) 2026 Jeff Kazzee. MIT, see LICENSE.
// A small painter for an ordinary canvas: strokes that swell and dry like a brush, washes, glows and mist.
// Ported from Red Silk, where it was written in Blood. Points are {x, y}; the canvas transform sets the size.
export const pt = (x, y) => ({ x, y });
export const sat = (x) => Math.min(1, Math.max(0, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const { sin, cos } = Math;

/// A colour, 0 to 255, with its own strength.
class Ink {
  constructor(r, g, b, a = 1) { this.r = r; this.g = g; this.b = b; this.a = a; }
  fade(k) { return new Ink(this.r, this.g, this.b, this.a * k); }
  toString() { return `rgba(${this.r | 0},${this.g | 0},${this.b | 0},${this.a.toFixed(3)})`; }
}
export const hex = (v) => new Ink((v >> 16) & 255, (v >> 8) & 255, v & 255);
export const mix = (p, q, t) => { const u = sat(t); return new Ink(lerp(p.r, q.r, u), lerp(p.g, q.g, u), lerp(p.b, q.b, u), lerp(p.a, q.a, u)); };

// A stroke is worked out in these and not in new points: a woman takes thousands of them.
const X = new Float64Array(4096), Y = new Float64Array(4096), RX = new Float64Array(4096), RY = new Float64Array(4096);

const knot = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
const between = (a, b, c, d, n, o) => { for (let k = 0; k < n; k++) o.push(pt(knot(a.x, b.x, c.x, d.x, k / n), knot(a.y, b.y, c.y, d.y, k / n))); };
/// A smooth line through the points.
export function curve(p, n) {
  const o = [], top = p.length - 1;
  for (let i = 0; i < top; i++) between(p[Math.max(0, i - 1)], p[i], p[i + 1], p[Math.min(i + 2, top)], n, o);
  o.push(p[top]);
  return o;
}
/// A smooth closed outline through the points.
export function loop(p, n) {
  const o = [], m = p.length;
  for (let i = 0; i < m; i++) between(p[(i + m - 1) % m], p[i], p[(i + 1) % m], p[(i + 2) % m], n, o);
  return o;
}
export function oval(x, y, rx, ry = rx) {
  const o = [], n = rx > 30 ? 48 : 24;
  for (let i = 0; i <= n; i++) o.push(pt(x + cos((i / n) * 6.2831853) * rx, y + sin((i / n) * 6.2831853) * ry));
  return o;
}
/// A sheet of silk to paint on: `w` by `h` units, `s` pixels to the unit, with (`x`, `y`) in its corner.
/// The processor paints it, which starts at once. `fast` leaves it to the graphics card, for a sheet that is painted over and over.
export class Sheet {
  constructor(w, h, s = 1, x = 0, y = 0, el = document.createElement("canvas"), fast = false) {
    el.width = Math.ceil(w * s);
    el.height = Math.ceil(h * s);
    Object.assign(this, { el, w, h, s, x, y, c: el.getContext("2d", { willReadFrequently: !fast }) });
    this.c.setTransform(s, 0, 0, s, -x * s, -y * s);
  }
  path(p) {
    const c = this.c;
    c.beginPath();
    for (const q of p) c.lineTo(q.x, q.y);
    c.closePath();
  }
  fill(p, ink) { this.path(p); this.c.fillStyle = ink; this.c.fill(); }
  /// A small round spot.
  dab(x, y, r, ink) { const c = this.c; c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fillStyle = ink; c.fill(); }
  /// Colours along a line from (`x0`, `y0`) to (`x1`, `y1`). `stops` are [place, ink] pairs.
  blend(p, x0, y0, x1, y1, stops) {
    const g = this.c.createLinearGradient(x0, y0, x1, y1);
    for (const [at, ink] of stops) g.addColorStop(sat(at), `${ink}`);
    this.fill(p, g);
  }
  wash(p, top, low, y0, y1) { this.blend(p, 0, y0, 0, y1, [[0, top], [1, low]]); }
  /// Keeps everything painted next inside this shape, until `open`.
  within(p) { this.c.save(); this.path(p); this.c.clip(); }
  open() { this.c.restore(); }
  /// One stroke of the brush through a few points. `press` is how long it takes to reach full width, `dry` how uneven it is.
  stroke(p, hair, ink) {
    const top = p.length - 1;
    let n = 0;
    for (let i = 0; i < top; i++) {
      const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(i + 2, top)];
      for (let k = 0; k < 6; k++, n++) { X[n] = knot(a.x, b.x, c.x, d.x, k / 6); Y[n] = knot(a.y, b.y, c.y, d.y, k / 6); }
    }
    X[n] = p[top].x;
    Y[n] = p[top].y;
    this.press(n, hair, ink);
  }
  /// The same, for a path that is already smooth.
  trace(p, hair, ink) { p.forEach((q, i) => { X[i] = q.x; Y[i] = q.y; }); this.press(p.length - 1, hair, ink); }
  /// Paints the path in `X` and `Y`: down one side of the stroke and back up the other.
  press(m, { w, press = 0.25, dry = 0.35, tail = 0 }, ink) {
    const c = this.c, ph = X[0] * 0.37 + Y[m] * 0.21;
    let n = 0;
    c.beginPath();
    for (let i = 0; i <= m; i++) {
      const t = i / m, a = Math.max(0, i - 1), b = Math.min(i + 1, m), dx = X[b] - X[a], dy = Y[b] - Y[a], l = Math.hypot(dx, dy);
      if (l < 0.0001) continue;
      const e = Math.min(1, t / press, (1 - t) / press), k = (w * 0.5 * (tail + 0.12 + (0.88 - tail) * Math.sqrt(sat(e))) * (1 - dry * 0.5 + dry * 0.5 * sin(ph + t * 9))) / l;
      c.lineTo(X[i] - dy * k, Y[i] + dx * k);
      RX[n] = X[i] + dy * k;
      RY[n++] = Y[i] - dx * k;
    }
    while (n--) c.lineTo(RX[n], RY[n]);
    c.closePath();
    c.fillStyle = ink;
    c.fill();
  }
  /// A soft patch of light or mist.
  glow(x, y, rx, ink, ry = rx) {
    const c = this.c, g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    for (const r of [0, 0.2, 0.4, 0.6, 0.8, 1]) g.addColorStop(r, `${ink.fade((1 - r * r) ** 2)}`);
    c.save();
    c.translate(x, y);
    c.scale(rx, ry);
    c.fillStyle = g;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  }
}

/// A place to draw from: shapes are written as flat lists of numbers and `at` says where each point lands.
export class Bones {
  tail = 0.6;
  all(v) { const o = []; for (let i = 0; i < v.length; i += 2) o.push(this.at(v[i], v[i + 1])); return o; }
  shape(v) { return loop(this.all(v), 6); }
  line(g, v, w, ink) { g.stroke(this.all(v), { w: w * this.s }, ink); }
  even(g, v, w, ink) { g.stroke(this.all(v), { w: w * this.s, press: 0.03, dry: 0.08, tail: this.tail }, ink); }
  dot(g, x, y, q, ink) { const p = this.at(x, y); g.dab(p.x, p.y, q * this.s, ink); }
}
