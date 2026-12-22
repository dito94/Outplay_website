// Building blocks shared by the configuration drawings: frames, posts, walls, roofs, glass and fabric.
// All dimensions in metres (see axo.ts for the axes).
import { add, arrow, bar, bounds, box, byDepth, group, lerp, line, path, pathD, quad, shadow, type Item, type Style, type V3 } from './axo.ts';

export const B = 0.16; // beam width / post size
export const BH = 0.22; // beam height

const SHADOW: V3 = [0.1, -0.12, 0]; // shadow offset per metre of height (sun behind, to the left)

/** Shadow of a horizontal rectangle at height h. */
export function roofShadow(x0: number, y0: number, x1: number, y1: number, h: number): Item {
  const o = (x: number, y: number): V3 => [x + SHADOW[0] * h, y + SHADOW[1] * h, 0];
  return shadow([o(x0, y0), o(x1, y0), o(x1, y1), o(x0, y1)]);
}
export function polyShadow(pts: [number, number][], h: number): Item {
  return shadow(pts.map(([x, y]) => [x + SHADOW[0] * h, y + SHADOW[1] * h, 0] as V3));
}

export function post(x: number, y: number, h: number, accent = false, s = B, z0 = 0): Item {
  return box([x, y, z0], [x + s, y + s, h], { tone: accent ? 'a' : 'n' });
}

/** Wall slab; `cut` lists the faces that are cut (hatched). */
export function wall(lo: V3, hi: V3, cut: Array<'top' | 'front' | 'side'> = ['top', 'side']): Item {
  return box(lo, hi, { hatch: cut, w: 'w2' });
}

export interface FrameOpts {
  W: number;
  D: number;
  H: number;
  /** post corner positions (lower-left corner of each post) */
  posts?: [number, number][];
  accentPosts?: boolean;
  /** which beams to draw: f(ront), b(ack), l(eft), r(ight) */
  beams?: string;
  accentBeams?: string;
}

/** Rectangular pergola frame: perimeter beams on top, posts below. */
export function frame(o: FrameOpts): Item[] {
  const { W, D, H } = o;
  const z0 = H - BH;
  const beams = o.beams ?? 'fblr';
  const acc = (k: string): Style => ({ tone: o.accentBeams?.includes(k) ? 'a' : 'n' });
  const out: Item[] = [];
  if (beams.includes('f')) out.push(box([0, 0, z0], [W, B, H], acc('f')));
  if (beams.includes('b')) out.push(box([0, D - B, z0], [W, D, H], acc('b')));
  if (beams.includes('l')) out.push(box([0, B, z0], [B, D - B, H], acc('l')));
  if (beams.includes('r')) out.push(box([W - B, B, z0], [W, D - B, H], acc('r')));
  for (const [x, y] of o.posts ?? []) out.push(post(x, y, z0, o.accentPosts));
  return out;
}

export const corners = (W: number, D: number): [number, number][] => [
  [0, 0],
  [W - B, 0],
  [0, D - B],
  [W - B, D - B],
];

/** Louvre roof inside a frame. mode 'tilt' = all louvres open at an angle; 'retract' = stacked at the back. */
export function lamellas(x0: number, x1: number, y0: number, y1: number, zc: number, mode: 'tilt' | 'retract' = 'tilt'): Item {
  const pitch = 0.2;
  const n = Math.round((y1 - y0) / pitch);
  const parts: Item[] = [];
  const w = 0.19;
  for (let i = 0; i < n; i++) {
    let yc: number;
    let ang: number;
    if (mode === 'tilt') {
      yc = y0 + pitch * (i + 0.5);
      ang = 50;
    } else {
      // stacked at the back end: louvres turned near vertical, packed tightly
      const stackPitch = 0.055;
      yc = y1 - 0.06 - stackPitch * (n - 1 - i);
      ang = 78;
    }
    const a = (ang * Math.PI) / 180;
    const dy = (Math.cos(a) * w) / 2;
    const dz = (Math.sin(a) * w) / 2;
    // front edge low, back edge high
    parts.push(
      quad([x0, yc - dy, zc - dz], [x1, yc - dy, zc - dz], [x1, yc + dy, zc + dz], [x0, yc + dy, zc + dz], { w: 'w3' }),
    );
  }
  return group(parts.reverse());
}

/** Pleated fabric roof between x0..x1 following z(y), covering y from ya to yb (ya < yb), with a leading bar at `lead`. */
export function fabric(
  x0: number,
  x1: number,
  ya: number,
  yb: number,
  zf: (y: number) => number,
  opts: { pitch?: number; amp?: number; tone?: 'n' | 'a' | 'b' } = {},
): Item {
  const pitch = opts.pitch ?? 0.26;
  const amp = opts.amp ?? 0.05;
  const n = Math.max(1, Math.round((yb - ya) / pitch));
  const st = (yb - ya) / n;
  const parts: Item[] = [];
  for (let i = 0; i < n; i++) {
    const ys = ya + st * i;
    const ym = ys + st / 2;
    const ye = ys + st;
    const p = (y: number, up: number): [V3, V3] => [
      [x0, y, zf(y) + up],
      [x1, y, zf(y) + up],
    ];
    const [a0, a1] = p(ys, 0);
    const [m0, m1] = p(ym, amp);
    const [e0, e1] = p(ye, 0);
    parts.push(quad(a0, a1, m1, m0, { tone: opts.tone === 'a' ? 'a' : 'b', w: 'w3' }));
    parts.push(quad(m0, m1, e1, e0, { tone: opts.tone === 'a' ? 'a' : 'n', w: 'w3' }));
  }
  return group(byDepth(parts));
}

/** Vertical glass pane between two plan points. */
export function pane(p0: [number, number], p1: [number, number], z0: number, z1: number, accent = false, marks = true): Item {
  return quad([p0[0], p0[1], z0], [p1[0], p1[1], z0], [p1[0], p1[1], z1], [p0[0], p0[1], z1], {
    tone: accent ? 'gA' : 'g',
    marks,
  });
}

/** Sloped glass pane: rectangle x0..x1 between (ya, za) and (yb, zb). */
export function slopePane(x0: number, x1: number, ya: number, za: number, yb: number, zb: number, accent = false): Item {
  return quad([x0, ya, za], [x1, ya, za], [x1, yb, zb], [x0, yb, zb], { tone: accent ? 'gA' : 'g', marks: true });
}

/** Sloped rafter bar along y at x (left edge), from (ya,za) to (yb,zb), top of the bar on the line. */
export function rafter(x: number, ya: number, za: number, yb: number, zb: number, accent = false, w = B, h = BH): Item {
  return bar([x + w / 2, ya, za - h / 2], [x + w / 2, yb, zb - h / 2], w, h, { tone: accent ? 'a' : 'n' });
}

/** Curved beam along y in the plane x..x+w with its top on z(y), drawn as side face + top strip + end. */
export function curvedBeam(x: number, ya: number, yb: number, zf: (y: number) => number, accent = false, w = B, h = BH): Item {
  const n = 16;
  const ys = Array.from({ length: n + 1 }, (_, i) => ya + ((yb - ya) * i) / n);
  const xr = x + w;
  const topR: V3[] = ys.map((y) => [xr, y, zf(y)]);
  const botR: V3[] = ys.map((y) => [xr, y, zf(y) - h]);
  const topL: V3[] = ys.map((y) => [x, y, zf(y)]);
  const pts = [...topR, ...botR, ...topL];
  const side = accent ? 'A' : 's';
  const top = accent ? 'a' : 't';
  const front = accent ? 'a' : 'f';
  const { lo, hi } = bounds(pts);
  return {
    lo,
    hi,
    pts,
    layer: 1,
    draw(P) {
      const pd = (arr: V3[]) => arr.map(P.p);
      let s = path(`${top} w2`, pathD([...pd(topR), ...pd(topL).reverse()]));
      s += path(`${side} w2`, pathD([...pd(topR), ...pd(botR).reverse()]));
      s += path(`${front} w2`, pathD(pd([topL[0], topR[0], botR[0], [x, ya, zf(ya) - h]])));
      return s;
    },
  };
}

/** Top-hung track polyline (heavy line at ceiling height). */
export function track(pts: [number, number][], z: number): Item {
  return line(
    pts.map(([x, y]) => [x, y, z] as V3),
    { w: 'w1' },
  );
}

/** Straight motion arrow between two world points. */
export const mv = (a: V3, b: V3, both = false) => arrow([a, b], { both });

export { add, lerp };

/** A closed (y, z) profile extruded along x from x0 to x1: visible side face at x1 plus the visible bands. */
export function extrudeX(prof: [number, number][], x0: number, x1: number, st: Style = {}): Item {
  const bands: Item[] = [];
  for (let i = 0; i < prof.length; i++) {
    const [ya, za] = prof[i];
    const [yb, zb] = prof[(i + 1) % prof.length];
    // outward normal of the edge in (y, z) for a clockwise-from-the-right profile
    const ny = -(zb - za);
    const nz = yb - ya;
    if (-0.73 * ny + 0.5 * nz <= 0) continue; // faces away from the viewer
    bands.push(quad([x0, ya, za], [x1, ya, za], [x1, yb, zb], [x0, yb, zb], st));
  }
  const side: V3[] = prof.map(([y, z]) => [x1, y, z]);
  const all = [...bands.flatMap((b) => b.pts), ...side];
  const { lo, hi } = bounds(all);
  return {
    lo,
    hi,
    pts: all,
    layer: 1,
    draw: (P) => byDepth(bands).map((b) => b.draw(P)).join('') + path(`s ${st.w ?? 'w2'}`, pathD(side.map(P.p))),
  };
}

/** Wheel: a circle in the plane x = const. */
export function wheel(x: number, y: number, r: number): Item {
  const pts: V3[] = Array.from({ length: 20 }, (_, i) => {
    const a = (i / 20) * Math.PI * 2;
    return [x, y + Math.cos(a) * r, r + Math.sin(a) * r] as V3;
  });
  const { lo, hi } = bounds(pts);
  return { lo, hi, pts, layer: 1, d: -1e3, draw: (P) => path('f w2', pathD(pts.map(P.p))) };
}
