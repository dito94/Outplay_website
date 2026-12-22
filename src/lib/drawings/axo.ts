// Axonometric drawing kernel for the configuration drawings.
//
// World space is in metres: x runs to the right along the front of the object, y runs away from the viewer
// (into the picture) and z is up. Every drawing uses the same orthographic camera, seen from the front right
// and above, so all drawings share one projection angle. Scenes are fitted into one 400 × 300 viewBox; sibling
// configurations of a product are fitted together so they share scale and position (see `renderGroup`).
//
// Depth ordering: items are sorted back-to-front with a separating-axis test on their world bounding boxes
// (the classic isometric box sort), then a topological sort, so long beams, posts and panels overlap correctly.
// Items whose boxes interpenetrate fall back to the depth of their centres. Within one item, faces of a convex
// prism never overlap after back-face culling, and compound items (lamella sets, stacks) sort their own parts.

export type V3 = readonly [number, number, number];
export type P2 = readonly [number, number];

const TH = (32 * Math.PI) / 180; // azimuth: how far the camera swings to the right of the front
const PH = (30 * Math.PI) / 180; // elevation: how far it looks down
const cT = Math.cos(TH);
const sT = Math.sin(TH);
const cP = Math.cos(PH);
const sP = Math.sin(PH);

/** Unit vector pointing from the scene towards the viewer. */
export const TOWARD_VIEWER: V3 = [sT * cP, -cT * cP, sP];

/** Raw projection (unscaled). Screen y grows downwards like SVG. */
export function rawProject(p: V3): P2 {
  const [x, y, z] = p;
  return [x * cT + y * sT, -(z * cP + (-x * sT + y * cT) * sP)];
}

/** Larger = further from the viewer. */
export function depth(p: V3): number {
  const [x, y, z] = p;
  return (-x * sT + y * cT) * cP - z * sP;
}

export interface Proj {
  /** world → final screen coordinates */
  p(v: V3): P2;
  /** viewBox units per metre */
  k: number;
}

export interface Item {
  lo: V3;
  hi: V3;
  /** Points used to fit the drawing into the viewBox */
  pts: V3[];
  draw(P: Proj): string;
  /** 0 = ground (shadows), 1 = sorted body, 2 = overlay (arrows, axes) */
  layer: number;
  /** Optional explicit depth for the fallback sort */
  d?: number;
}

// ---------------------------------------------------------------------------
// Small vector helpers
// ---------------------------------------------------------------------------
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const lerp = (a: V3, b: V3, t: number): V3 => add(a, mul(sub(b, a), t));
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

export function bounds(pts: readonly V3[]): { lo: V3; hi: V3 } {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (const p of pts) for (let i = 0; i < 3; i++) (lo[i] = Math.min(lo[i], p[i])), (hi[i] = Math.max(hi[i], p[i]));
  return { lo: lo as unknown as V3, hi: hi as unknown as V3 };
}

const r1 = (n: number) => {
  const v = Math.round(n * 10) / 10;
  return Object.is(v, -0) ? '0' : String(v);
};
export function pathD(pts: readonly P2[], close = true): string {
  let s = '';
  pts.forEach((p, i) => (s += (i ? 'L' : 'M') + r1(p[0]) + ' ' + r1(p[1])));
  return close ? s + 'Z' : s;
}
export const path = (cls: string, d: string) => `<path class="${cls}" d="${d}"/>`;

// ---------------------------------------------------------------------------
// Styles. Class names are short to keep the inline SVG light; see ConfigDrawing.astro for the CSS.
//   fills  : t (top), f (front), s (side), g (glass), b (fabric), a/A (accent light/dark), h (shadow), n (none)
//   strokes: w1 heavy, w2 medium, w3 light
// ---------------------------------------------------------------------------
export type Tone = 'n' | 'a' | 'g' | 'b' | 'gA' | 'm';
export interface Style {
  tone?: Tone;
  /** Hatch these faces (cut faces of walls): 'top' | 'front' | 'side' */
  hatch?: Array<'top' | 'front' | 'side'>;
  /** Stroke weight class */
  w?: 'w1' | 'w2' | 'w3';
}

function faceFill(tone: Tone, kind: 'top' | 'front' | 'side'): string {
  if (tone === 'a') return kind === 'side' ? 'A' : 'a';
  if (tone === 'g') return 'g';
  if (tone === 'gA') return 'ga';
  if (tone === 'b') return 'b';
  if (tone === 'm') return 'm';
  return kind === 'top' ? 't' : kind === 'front' ? 'f' : 's';
}

// ---------------------------------------------------------------------------
// Hatching: parallel 45° screen lines clipped to a convex polygon (no <pattern>, so no ids are needed)
// ---------------------------------------------------------------------------
export function hatchD(poly: readonly P2[], spacing = 4.2, angle = -45): string {
  const a = (angle * Math.PI) / 180;
  const n: P2 = [-Math.sin(a), Math.cos(a)];
  const ds = poly.map((p) => p[0] * n[0] + p[1] * n[1]);
  const min = Math.min(...ds);
  const max = Math.max(...ds);
  let s = '';
  for (let c = Math.ceil(min / spacing) * spacing; c < max; c += spacing) {
    const hits: P2[] = [];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i];
      const q = poly[(i + 1) % poly.length];
      const dp = ds[i] - c;
      const dq = ds[(i + 1) % poly.length] - c;
      if ((dp < 0 && dq >= 0) || (dp >= 0 && dq < 0)) {
        const t = dp / (dp - dq);
        hits.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
    }
    if (hits.length >= 2) s += pathD([hits[0], hits[1]], false);
  }
  return s;
}

// ---------------------------------------------------------------------------
// Primitives
// ---------------------------------------------------------------------------

/** Convex prism from 8 corners: bottom 0-1-2-3 and top 4-5-6-7, both counter-clockwise seen from above. */
export function prism(c: readonly V3[], st: Style = {}): Item {
  const faces: number[][] = [
    [0, 3, 2, 1], // bottom
    [4, 5, 6, 7], // top
    [0, 1, 5, 4],
    [1, 2, 6, 5],
    [2, 3, 7, 6],
    [3, 0, 4, 7],
  ];
  const tone = st.tone ?? 'n';
  const w = st.w ?? 'w2';
  const { lo, hi } = bounds(c);
  const cen = mul(c.reduce((acc: V3, p) => add(acc, p), [0, 0, 0] as V3), 1 / 8);
  return {
    lo,
    hi,
    pts: [...c],
    layer: 1,
    draw(P) {
      const vis: { idx: number[]; kind: 'top' | 'front' | 'side'; dd: number }[] = [];
      for (const f of faces) {
        let nrm = norm(cross(sub(c[f[1]], c[f[0]]), sub(c[f[2]], c[f[0]])));
        const fc = mul(add(add(c[f[0]], c[f[1]]), add(c[f[2]], c[f[3]])), 0.25);
        if (dot(nrm, sub(fc, cen)) < 0) nrm = mul(nrm, -1);
        if (dot(nrm, TOWARD_VIEWER) <= 1e-6) continue;
        const kind = Math.abs(nrm[2]) > 0.7 ? 'top' : Math.abs(nrm[1]) >= Math.abs(nrm[0]) ? 'front' : 'side';
        vis.push({ idx: f, kind, dd: -dot(nrm, TOWARD_VIEWER) });
      }
      let out = '';
      for (const v of vis) {
        const poly = v.idx.map((i) => P.p(c[i]));
        out += path(`${faceFill(tone, v.kind)} ${w}`, pathD(poly));
        if (st.hatch?.includes(v.kind)) out += path('n w3', hatchD(poly, Math.max(3.2, P.k * 0.09)));
      }
      return out;
    },
  };
}

/** Axis-aligned box. */
export function box(lo: V3, hi: V3, st: Style = {}): Item {
  const [x0, y0, z0] = lo;
  const [x1, y1, z1] = hi;
  return prism(
    [
      [x0, y0, z0],
      [x1, y0, z0],
      [x1, y1, z0],
      [x0, y1, z0],
      [x0, y0, z1],
      [x1, y0, z1],
      [x1, y1, z1],
      [x0, y1, z1],
    ],
    st,
  );
}

/** Rectangular bar of section w × h from a to b (h measured along `up`, default z). */
export function bar(a: V3, b: V3, w: number, h: number, st: Style = {}, up: V3 = [0, 0, 1]): Item {
  const dir = norm(sub(b, a));
  let side = cross(dir, up);
  if (Math.hypot(...side) < 1e-6) side = [1, 0, 0];
  side = mul(norm(side), w / 2);
  const upv = mul(norm(cross(side, dir)), h / 2);
  const cs = (p: V3, sx: number, sz: number) => add(add(p, mul(side, sx)), mul(upv, sz));
  return prism([cs(a, -1, -1), cs(a, 1, -1), cs(b, 1, -1), cs(b, -1, -1), cs(a, -1, 1), cs(a, 1, 1), cs(b, 1, 1), cs(b, -1, 1)], st);
}

/** Flat quad a-b-c-d (any orientation). Glass gets two reflection strokes. */
export function quad(a: V3, b: V3, c: V3, d: V3, st: Style & { marks?: boolean; seams?: number; dir?: 'u' | 'v' } = {}): Item {
  const tone = st.tone ?? 'n';
  const w = st.w ?? 'w2';
  const pts = [a, b, c, d];
  const bl = (u: number, v: number) => lerp(lerp(a, b, u), lerp(d, c, u), v);
  const { lo, hi } = bounds(pts);
  return {
    lo,
    hi,
    pts,
    layer: 1,
    draw(P) {
      const poly = pts.map(P.p);
      const nrm = norm(cross(sub(b, a), sub(d, a)));
      const kind = Math.abs(nrm[2]) > 0.7 ? 'top' : Math.abs(nrm[1]) >= Math.abs(nrm[0]) ? 'front' : 'side';
      let out = path(`${faceFill(tone, kind)} ${w}`, pathD(poly));
      if (st.hatch?.length) out += path('n w3', hatchD(poly, Math.max(3.2, P.k * 0.09)));
      if (st.seams) {
        let s = '';
        for (let i = 1; i < st.seams; i++) {
          const t = i / st.seams;
          s += st.dir === 'v' ? pathD([P.p(bl(0, t)), P.p(bl(1, t))], false) : pathD([P.p(bl(t, 0)), P.p(bl(t, 1))], false);
        }
        out += path('n w3', s);
      }
      if (st.marks) {
        // two short parallel strokes, the conventional sign for glass
        const m1 = pathD([P.p(bl(0.22, 0.46)), P.p(bl(0.46, 0.8))], false);
        const m2 = pathD([P.p(bl(0.34, 0.4)), P.p(bl(0.52, 0.66))], false);
        out += path('n w3 gm', m1 + m2);
      }
      return out;
    },
  };
}

/** Free polyline (open), e.g. a track or a rod. `accent` draws a yellow core inside a dark casing. */
export function line(pts: readonly V3[], opts: { w?: 'w1' | 'w2' | 'w3'; accent?: boolean; dash?: boolean; layer?: number } = {}): Item {
  const { lo, hi } = bounds(pts);
  return {
    lo,
    hi,
    pts: [...pts],
    layer: opts.layer ?? 1,
    draw(P) {
      const d = pathD(pts.map(P.p), false);
      if (opts.accent) return path('n wc', d) + path('n wy', d);
      return path(`n ${opts.w ?? 'w2'}${opts.dash ? ' dz' : ''}`, d);
    },
  };
}

/** Shadow on the ground: polygon at z = 0, drawn under everything. */
export function shadow(pts: readonly V3[]): Item {
  const { lo, hi } = bounds(pts);
  return { lo, hi, pts: [...pts], layer: 0, draw: (P) => path('h', pathD(pts.map(P.p))) };
}

/** A compound item: parts drawn in the given order (callers sort them). */
export function group(parts: Item[], d?: number): Item {
  const all = parts.flatMap((p) => p.pts);
  const { lo, hi } = bounds(all);
  return { lo, hi, pts: all, layer: 1, d, draw: (P) => parts.map((p) => p.draw(P)).join('') };
}

/** Sort parts far → near by the depth of their centres (for stacks of similar parts). */
export function byDepth(parts: Item[]): Item[] {
  const c = (it: Item) => depth(mul(add(it.lo, it.hi), 0.5));
  return [...parts].sort((a, b) => c(b) - c(a));
}

// ---------------------------------------------------------------------------
// Motion arrows (overlay)
// ---------------------------------------------------------------------------
function headD(tip: P2, from: P2, size: number): string {
  const dx = tip[0] - from[0];
  const dy = tip[1] - from[1];
  const l = Math.hypot(dx, dy) || 1;
  const ux = dx / l;
  const uy = dy / l;
  const b: P2 = [tip[0] - ux * size, tip[1] - uy * size];
  const w = size * 0.42;
  return pathD([tip, [b[0] - uy * w, b[1] + ux * w], [b[0] + uy * w, b[1] - ux * w]]);
}

/** Arrow along a world-space polyline; `both` puts a head on each end. */
export function arrow(pts: readonly V3[], opts: { both?: boolean } = {}): Item {
  const { lo, hi } = bounds(pts);
  return {
    lo,
    hi,
    pts: [...pts],
    layer: 2,
    draw(P) {
      const s = pts.map(P.p);
      const size = 12;
      // shorten the shaft under the heads so the line does not poke through the tip
      const trim = (tip: P2, prev: P2): P2 => {
        const dx = tip[0] - prev[0];
        const dy = tip[1] - prev[1];
        const l = Math.hypot(dx, dy) || 1;
        return [tip[0] - (dx / l) * size * 0.6, tip[1] - (dy / l) * size * 0.6];
      };
      const shaft = [...s];
      shaft[shaft.length - 1] = trim(s[s.length - 1], s[s.length - 2]);
      if (opts.both) shaft[0] = trim(s[0], s[1]);
      let out = path('n w1 ar', pathD(shaft, false));
      out += path('k', headD(s[s.length - 1], s[s.length - 2], size));
      if (opts.both) out += path('k', headD(s[0], s[1], size));
      return out;
    },
  };
}

/** Points on a circular arc in a horizontal plane (angles in degrees, 0 = +x, counter-clockwise from above). */
export function arcXY(c: V3, r: number, a0: number, a1: number, n = 24): V3[] {
  const out: V3[] = [];
  for (let i = 0; i <= n; i++) {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    out.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a), c[2]]);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------
export const VB_W = 400;
export const VB_H = 300;
const MARGIN = 16;

const EPS = 1e-4;
/** true if a must be drawn before b (a is behind b) — or null if undecided */
function behind(a: Item, b: Item): boolean | null {
  // gaps along each axis; positive gap means separated. Viewer sits towards +x, −y, +z.
  const cand: { gap: number; aBehind: boolean }[] = [];
  const gx1 = b.lo[0] - a.hi[0]; // a left of b → a behind
  const gx2 = a.lo[0] - b.hi[0];
  const gy1 = a.lo[1] - b.hi[1]; // a further back → a behind
  const gy2 = b.lo[1] - a.hi[1];
  const gz1 = b.lo[2] - a.hi[2]; // a below → a behind
  const gz2 = a.lo[2] - b.hi[2];
  if (gx1 > -EPS) cand.push({ gap: gx1, aBehind: true });
  if (gx2 > -EPS) cand.push({ gap: gx2, aBehind: false });
  if (gy1 > -EPS) cand.push({ gap: gy1, aBehind: true });
  if (gy2 > -EPS) cand.push({ gap: gy2, aBehind: false });
  if (gz1 > -EPS) cand.push({ gap: gz1, aBehind: true });
  if (gz2 > -EPS) cand.push({ gap: gz2, aBehind: false });
  if (!cand.length) return null;
  cand.sort((p, q) => q.gap - p.gap);
  return cand[0].aBehind;
}

function screenBox(it: Item): [number, number, number, number] {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const p of it.pts) {
    const [u, v] = rawProject(p);
    x0 = Math.min(x0, u);
    y0 = Math.min(y0, v);
    x1 = Math.max(x1, u);
    y1 = Math.max(y1, v);
  }
  return [x0, y0, x1, y1];
}

export function sortItems(items: Item[]): Item[] {
  const n = items.length;
  const sb = items.map(screenBox);
  const cd = items.map((it) => it.d ?? depth(mul(add(it.lo, it.hi), 0.5)));
  const edges: number[][] = items.map(() => []);
  const indeg = new Array(n).fill(0);
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const A = sb[i];
      const B = sb[j];
      if (A[2] <= B[0] + 0.001 || B[2] <= A[0] + 0.001 || A[3] <= B[1] + 0.001 || B[3] <= A[1] + 0.001) continue;
      let r = behind(items[i], items[j]);
      if (r === null) r = cd[i] >= cd[j];
      if (r) edges[i].push(j), indeg[j]++;
      else edges[j].push(i), indeg[i]++;
    }
  const out: number[] = [];
  const done = new Array(n).fill(false);
  while (out.length < n) {
    // pick the furthest item among those with no remaining predecessors (or break a cycle by depth)
    let best = -1;
    for (let i = 0; i < n; i++) if (!done[i] && indeg[i] === 0 && (best < 0 || cd[i] > cd[best])) best = i;
    if (best < 0) for (let i = 0; i < n; i++) if (!done[i] && (best < 0 || cd[i] > cd[best])) best = i;
    done[best] = true;
    out.push(best);
    for (const j of edges[best]) indeg[j]--;
  }
  return out.map((i) => items[i]);
}

export interface Fit {
  k: number;
  ox: number;
  oy: number;
}

export function fitFor(scenes: Item[][]): Fit {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const items of scenes)
    for (const it of items)
      for (const p of it.pts) {
        const [u, v] = rawProject(p);
        x0 = Math.min(x0, u);
        y0 = Math.min(y0, v);
        x1 = Math.max(x1, u);
        y1 = Math.max(y1, v);
      }
  const k = Math.min((VB_W - 2 * MARGIN) / (x1 - x0), (VB_H - 2 * MARGIN) / (y1 - y0));
  return { k, ox: (VB_W - (x1 - x0) * k) / 2 - x0 * k, oy: (VB_H - (y1 - y0) * k) / 2 - y0 * k };
}

export function render(items: Item[], fit: Fit): string {
  const P: Proj = {
    k: fit.k,
    p(v) {
      const [u, w] = rawProject(v);
      return [u * fit.k + fit.ox, w * fit.k + fit.oy];
    },
  };
  const ground = items.filter((i) => i.layer === 0);
  const body = sortItems(items.filter((i) => i.layer === 1));
  const over = items.filter((i) => i.layer === 2);
  return [...ground, ...body, ...over].map((i) => i.draw(P)).join('');
}
