// Glass system drawings: guillotine, dormakaba ES 200, sliding walls, Compact parking layouts, Accord, Harmonia.
// Yellow marks the panels that move (or the parked stack); fixed glass stays neutral.
import { arcXY, arrow, box, byDepth, group, line, quad, type Item, type V3 } from './axo.ts';
import { mv, pane, roofShadow, track, wall } from './parts.ts';
import type { Spec } from './types.ts';

type P = [number, number];

// ---------------------------------------------------------------------------
// Guillotine: frame with a fixed panel and two moving panels on the tracks behind it
// ---------------------------------------------------------------------------
function guillotine(fixedTop: boolean): Item[] {
  const W = 3.2;
  const z0 = 0.1; // top of the sill
  const zt = 2.6; // underside of the head box
  const ph = (zt - z0) / 3;
  const pp = 0.12; // jamb post size
  const ys = [0.07, 0.15, 0.23]; // tracks, front to back
  const items: Item[] = [
    box([-pp, 0, 0], [0, 0.3, zt + 0.32]),
    box([W, 0, 0], [W + pp, 0.3, zt + 0.32]),
    box([0, 0, zt], [W, 0.3, zt + 0.32]),
    box([0, 0, 0], [W, 0.3, z0]),
    roofShadow(-pp, 0, W + pp, 0.3, 0.3),
  ];
  const p = (y: number, za: number, zb: number, acc: boolean) =>
    quad([0, y, za], [W, y, za], [W, y, zb], [0, y, zb], { tone: acc ? 'gA' : 'g', marks: true });
  if (!fixedTop) {
    items.push(p(ys[0], z0, z0 + ph, false), p(ys[1], z0 + 0.14, z0 + ph + 0.14, true), p(ys[2], z0 + 0.28, z0 + ph + 0.28, true));
    items.push(mv([W / 2, -0.25, zt - 0.25], [W / 2, -0.25, z0 + ph + 0.6]));
  } else {
    items.push(p(ys[0], zt - ph, zt, false), p(ys[1], zt - ph - 0.14, zt - 0.14, true), p(ys[2], zt - ph - 0.28, zt - 0.28, true));
    items.push(mv([W / 2, -0.25, z0 + 0.25], [W / 2, -0.25, zt - ph - 0.6]));
  }
  return items;
}

// ---------------------------------------------------------------------------
// dormakaba ES 200: drive head, fixed side screens, sliding leaves (standard or telescopic)
// ---------------------------------------------------------------------------
function dorma(telescopic: boolean): Item[] {
  const W = 4.4;
  const H = 2.4;
  const items: Item[] = [box([-0.05, 0, H], [W + 0.05, 0.3, H + 0.28]), roofShadow(-0.05, 0, W + 0.05, 0.3, 0.4)];
  const g = (x0: number, x1: number, y: number, acc: boolean) => pane([x0, y], [x1, y], 0.02, H - 0.02, acc);
  const side = telescopic ? 0.8 : 1.1;
  items.push(g(0, side, 0.22, false), g(W - side, W, 0.22, false));
  if (!telescopic) {
    items.push(g(0.3, 1.4, 0.1, true), g(W - 1.4, W - 0.3, 0.1, true));
    items.push(mv([1.65, -0.3, 1.25], [0.75, -0.3, 1.25]), mv([W - 1.65, -0.3, 1.25], [W - 0.75, -0.3, 1.25]));
  } else {
    // two leaves per side on separate tracks, gathering over the narrower side screens
    // outer leaf travels half as far as the inner one
    items.push(g(0.55, 1.35, 0.14, true), g(0.15, 0.95, 0.06, true), g(W - 1.35, W - 0.55, 0.14, true), g(W - 0.95, W - 0.15, 0.06, true));
    items.push(mv([1.65, -0.3, 1.6], [1.05, -0.3, 1.6]), mv([W - 1.65, -0.3, 1.6], [W - 1.05, -0.3, 1.6]));
    items.push(mv([1.65, -0.3, 0.9], [0.4, -0.3, 0.9]), mv([W - 1.65, -0.3, 0.9], [W - 0.4, -0.3, 0.9]));
  }
  return items;
}

// ---------------------------------------------------------------------------
// Sliding glass walls: n tracks, panels partly stacked; or centre opening with two mirrored sets of four
// ---------------------------------------------------------------------------
function sliding(n: number, centre = false): Item[] {
  const H = 2.4;
  const tw = 0.065; // track pitch
  const tracks = centre ? 4 : n;
  const W = centre ? 6.4 : 1.15 * n + 0.6;
  const dep = tracks * tw + 0.04;
  const items: Item[] = [
    box([0, 0, 0], [W, dep, 0.06]),
    quad([0, 0.02, 0.0601], [W, 0.02, 0.0601], [W, dep - 0.02, 0.0601], [0, dep - 0.02, 0.0601], { seams: tracks, dir: 'v', w: 'w3' }),
    box([0, 0, H], [W, dep, H + 0.1]),
    roofShadow(0, 0, W, dep, 0.35),
  ];
  const yOf = (t: number) => 0.02 + tw * (t + 0.5);
  if (!centre) {
    const pw = W / n + 0.04;
    const f = 0.5; // how far the panels have moved towards the left stack
    for (let k = 0; k < n; k++) {
      const x0 = (k * (W - pw)) / Math.max(1, n - 1);
      const xs = x0 * (1 - f);
      items.push(pane([xs, yOf(n - 1 - k)], [xs + pw, yOf(n - 1 - k)], 0.07, H - 0.01, true));
    }
    items.push(mv([W - 0.35, -0.35, 1.3], [W - 1.55, -0.35, 1.3]));
  } else {
    const half = W / 2;
    const pw = half / 4 + 0.03;
    const f = 0.5;
    for (let k = 0; k < 4; k++) {
      const x0 = (k * (half - pw)) / 3;
      const xs = x0 * (1 - f);
      items.push(pane([xs, yOf(3 - k)], [xs + pw, yOf(3 - k)], 0.07, H - 0.01, true));
      items.push(pane([W - xs - pw, yOf(3 - k)], [W - xs, yOf(3 - k)], 0.07, H - 0.01, true));
    }
    items.push(mv([half - 0.25, -0.35, 1.3], [half - 1.45, -0.35, 1.3]), mv([half + 0.25, -0.35, 1.3], [half + 1.45, -0.35, 1.3]));
  }
  return items;
}

// ---------------------------------------------------------------------------
// Top-hung folding systems (Compact, Accord, Harmonia). Walls are cut at CUT height (hatched) so the
// layout on plan stays readable; glass panels and the ceiling track stand at full height.
// ---------------------------------------------------------------------------
const PH = 2.3; // panel height
const TZ = PH + 0.06; // track height
const CUT = 1.0;
const PW = 0.72; // panel width
const cutWall = (x0: number, y0: number, x1: number, y1: number, cut: Array<'top' | 'front' | 'side'> = ['top', 'front', 'side']) =>
  wall([x0, y0, 0], [x1, y1, CUT], cut);
const panel = (a: P, b: P, acc: boolean) => pane(a, b, 0.03, PH, acc);
const along = (p: P, ang: number, l = PW): P => [p[0] + l * Math.cos((ang * Math.PI) / 180), p[1] + l * Math.sin((ang * Math.PI) / 180)];
/** Closed panels along the glazing line from x0 to x1 at y = 0 */
const closedRun = (x0: number, x1: number): Item[] => {
  const n = Math.round((x1 - x0) / PW);
  const w = (x1 - x0) / n;
  return Array.from({ length: n }, (_, i) => panel([x0 + i * w, 0], [x0 + (i + 1) * w, 0], false));
};
const stack = (ps: Array<[P, P]>): Item => group(byDepth(ps.map(([a, b]) => panel(a, b, true))));
const floorArrow = (pts: V3[]) => arrow(pts);

const GL = 4.3; // glazing length for Compact
/** Floor slab the folding systems stand on */
const floor = (x0: number, y0: number, x1: number, y1: number): Item => box([x0, y0, -0.1], [x1, y1, 0], { w: 'w3' });
/** The glazing line marked on the floor */
const floorLine = (pts: P[]): Item => line(pts.map(([x, y]) => [x, y, 0.002] as V3), { dash: true, w: 'w3' });

function compact(layout: number): Item[] {
  const items: Item[] = [];
  const rightJamb = () => cutWall(GL, -0.3, GL + 0.3, 1.1, ['top', 'front']);
  if (layout === 0) {
    // niche in the left wall; panels park perpendicular to the glazing
    items.push(cutWall(-1.15, -0.3, 0, 0.12), cutWall(-1.15, 1.02, 0, 1.3), cutWall(-1.15, 0.12, -0.9, 1.02, ['top']), rightJamb());
    const xs = [-0.78, -0.64, -0.5, -0.36, -0.22];
    items.push(stack(xs.map((x) => [[x, 0.2], [x, 0.2 + PW]] as [P, P])));
    items.push(track([[GL, 0], [-0.78, 0]], TZ));
    for (const x of xs) items.push(track([[x, 0], [x, 0.2 + PW]], TZ));
    items.push(...closedRun(GL - 2 * PW, GL));
  } else if (layout === 1) {
    // stack gathers at an angle to the glazing line
    items.push(cutWall(-0.45, -0.3, 0, 1.4, ['top', 'front']), rightJamb());
    const ps: Array<[P, P]> = [0, 1, 2, 3, 4].map((i) => {
      const a: P = [0.12 + i * 0.13, 0.04];
      return [a, along(a, 55)];
    });
    items.push(stack(ps));
    items.push(track([[GL, 0], [0.12, 0]], TZ));
    for (const [a, b] of ps) items.push(track([a, b], TZ));
    items.push(...closedRun(GL - 2 * PW, GL));
  } else if (layout === 2) {
    // panels park parallel behind a column at the end of the glazing
    items.push(cutWall(-0.26, -0.26, 0.26, 0.26, ['top', 'front', 'side']), rightJamb());
    const ps: Array<[P, P]> = [0, 1, 2, 3, 4].map((i) => [
      [-0.36, 0.36 + i * 0.1],
      [0.36, 0.36 + i * 0.1],
    ]);
    items.push(stack(ps));
    items.push(track([[GL, 0], [0.5, 0], [0.5, 0.36], [-0.36, 0.36]], TZ));
    items.push(...closedRun(GL - 2 * PW, GL));
  } else if (layout === 3) {
    // the track turns a corner; panels closed around it, the rest parked at the far end
    const C = 3.0;
    items.push(cutWall(-0.45, -0.3, 0, 1.0, ['top', 'front']), cutWall(C - 0.6, 2.6, C + 0.3, 3.0, ['top', 'side']));
    items.push(panel([C - 2 * PW, 0], [C - PW, 0], false), panel([C - PW, 0], [C, 0], false));
    items.push(panel([C, 0], [C, PW], false), panel([C, PW], [C, 2 * PW], false), panel([C, 2 * PW], [C, 2.6], false));
    items.push(stack([0, 1, 2].map((i) => [[0.1, 0.06 + i * 0.1], [0.1 + PW, 0.06 + i * 0.1]] as [P, P])));
    items.push(track([[0.1, 0.06], [0.1, 0], [C, 0], [C, 2.6]], TZ));
    items.push(floorArrow([[C + 0.4, 1.6, 0.02], [C + 0.4, -0.4, 0.02], [C - 1.2, -0.4, 0.02]]));
    items.push(floor(-0.7, -0.8, C + 0.8, 3.2));
    return items;
  } else {
    // curved track
    const cx = 2.1;
    const cy = 2.5;
    const r = 2.7;
    const a0 = 212;
    const a1 = 328;
    const pts = arcXY([cx, cy, 0], r, a0, a1, 8).map((p) => [p[0], p[1]] as P);
    items.push(cutWall(pts[0][0] - 0.5, pts[0][1] - 0.2, pts[0][0] - 0.05, pts[0][1] + 1.2, ['top', 'front']));
    items.push(cutWall(pts[8][0] + 0.05, pts[8][1] - 0.2, pts[8][0] + 0.5, pts[8][1] + 1.2, ['top', 'front']));
    for (let i = 5; i < 8; i++) items.push(panel(pts[i], pts[i + 1], false));
    const s0 = pts[0];
    items.push(stack([0, 1, 2, 3].map((i) => [[s0[0] + 0.05, s0[1] + 0.12 + i * 0.1], [s0[0] + 0.05 + PW, s0[1] + 0.12 + i * 0.1]] as [P, P])));
    items.push(line(arcXY([cx, cy, TZ], r, a0, a1, 32), { w: 'w1' }));
    items.push(floorArrow(arcXY([cx, cy, 0.02], r + 0.45, 300, 240, 16)));
    items.push(floor(pts[0][0] - 0.7, -0.8, pts[8][0] + 0.7, pts[0][1] + 1.4));
    return items;
  }
  items.push(floorArrow([[GL - 2 * PW - 0.3, -0.45, 0.02], [1.2, -0.45, 0.02]]));
  items.push(floor(-1.3, -0.8, GL + 0.5, 1.5), floorLine([[0, 0], [GL, 0]]));
  return items;
}

/** Accord: hinged panels fold zig-zag towards the left jamb; the first leaf also swings as a door. */
function accord(): Item[] {
  const L = 4.4;
  const items: Item[] = [cutWall(-0.45, -0.3, 0, 1.2, ['top', 'front']), cutWall(L, -0.3, L + 0.3, 1.2, ['top', 'front'])];
  const n = 6;
  const w = 0.7;
  const beta = 52;
  const pts: P[] = [[0, 0]];
  for (let i = 0; i < n; i++) {
    const prev = pts[i];
    const out = i % 2 === 0;
    pts.push([prev[0] + w * Math.cos((beta * Math.PI) / 180), out ? -w * Math.sin((beta * Math.PI) / 180) : 0]);
  }
  items.push(group(byDepth(pts.slice(0, -1).map((a, i) => panel(a, pts[i + 1], true)))));
  items.push(track([[0, 0], [L, 0]], TZ));
  // the first leaf also swings as a door: its swing, dashed on the floor
  items.push(line(arcXY([0, 0, 0.004], w, -90, 0, 16), { dash: true, w: 'w2' }));
  items.push(floorArrow([[L - 0.3, -0.75, 0.02], [pts[n][0] + 0.35, -0.75, 0.02]]));
  items.push(floor(-0.7, -1.1, L + 0.5, 1.4), floorLine([[0, 0], [L, 0]]));
  return items;
}

/** Harmonia: independent panels hung at their centre, each turning 360° about its own axis. */
function harmonia(): Item[] {
  const L = 4.6;
  const items: Item[] = [cutWall(-0.45, -0.3, 0, 1.2, ['top', 'front']), cutWall(L, -0.3, L + 0.3, 1.2, ['top', 'front'])];
  const angs = [0, 0, 35, 70, 90];
  const cxs = [0.4, 1.15, 2.0, 2.95, 3.95];
  const parts: Item[] = [];
  cxs.forEach((cx, i) => {
    const a = (angs[i] * Math.PI) / 180;
    const dx = (Math.cos(a) * PW) / 2;
    const dy = (Math.sin(a) * PW) / 2;
    parts.push(panel([cx - dx, -dy], [cx + dx, dy], true));
    items.push(line([[cx, 0, -0.05], [cx, 0, TZ + 0.2]], { dash: true, w: 'w3', layer: 2 }));
  });
  items.push(group(byDepth(parts)));
  items.push(track([[0, 0], [L, 0]], TZ));
  // turning arrow around the axis of the third panel, drawn on the floor
  items.push(floorArrow(arcXY([cxs[3], 0, 0.02], 0.55, 200, 520, 40)));
  items.push(floor(-0.7, -0.8, L + 0.5, 1.4), floorLine([[0, 0], [L, 0]]));
  return items;
}

export const glassSpecs: Record<string, Spec[]> = {
  guillotine: [
    {
      build: () => guillotine(false),
      label: {
        bg: 'Гилотина: долният панел е неподвижен, подвижните панели се спускат зад него',
        en: 'Guillotine: fixed bottom panel, the moving panels lower behind it',
      },
    },
    {
      build: () => guillotine(true),
      label: {
        bg: 'Гилотина: горният панел е неподвижен, подвижните панели се вдигат зад него и отварят изцяло долу',
        en: 'Guillotine: fixed top panel, the moving panels rise behind it and leave the bottom fully open',
      },
    },
  ],
  'dormakaba-es-200': [
    {
      build: () => dorma(false),
      label: { bg: 'Автоматична врата с две плъзгащи крила зад неподвижни странични стъкла', en: 'Automatic door with two sliding leaves behind fixed side screens' },
    },
    {
      build: () => dorma(true),
      label: { bg: 'Автоматична врата с телескопични крила, по две от всяка страна, за по-широк отвор', en: 'Automatic door with telescopic leaves, two per side, for a wider opening' },
    },
  ],
  'sliding-glass': [
    { build: () => sliding(2), label: { bg: 'Плъзгащи стъкла на две релси с два панела', en: 'Sliding glass on two tracks with two panels' } },
    { build: () => sliding(3), label: { bg: 'Плъзгащи стъкла на три релси, панелите се събират един зад друг', en: 'Sliding glass on three tracks, panels stacking behind one another' } },
    { build: () => sliding(4), label: { bg: 'Плъзгащи стъкла на четири релси за широк отвор', en: 'Sliding glass on four tracks for a wide opening' } },
    {
      build: () => sliding(8, true),
      label: { bg: 'Осем панела в две огледални групи, които се отварят от центъра към двете страни', en: 'Eight panels in two mirrored sets opening from the centre to both sides' },
    },
  ],
  compact: [
    { build: () => compact(0), label: { bg: 'Панелите се паркират в ниша в стената, перпендикулярно на остъкляването', en: 'Panels park in a wall niche, perpendicular to the glazing' } },
    { build: () => compact(1), label: { bg: 'Панелите се паркират под ъгъл спрямо линията на остъкляването', en: 'Panels park at an angle to the glazing line' } },
    { build: () => compact(2), label: { bg: 'Панелите се паркират успоредно зад колона', en: 'Panels park in parallel behind a column' } },
    { build: () => compact(3), label: { bg: 'Релсата завива под прав ъгъл и остъкляването обхожда ъгъла', en: 'The track turns a right angle so the glazing wraps the corner' } },
    { build: () => compact(4), label: { bg: 'Панелите следват извита релса по дъга', en: 'Panels follow a curved track along an arc' } },
  ],
  accord: [
    {
      build: accord,
      label: {
        bg: 'Свързани с панти панели, които се сгъват като хармоника към едната страна; първото крило работи и като врата',
        en: 'Hinged panels folding like an accordion to one side; the first leaf also works as a door',
      },
    },
  ],
  harmonia: [
    {
      build: harmonia,
      label: {
        bg: 'Самостоятелни панели, окачени в центъра си, всеки се завърта на 360°',
        en: 'Independent panels hung at their centre, each turning through 360°',
      },
    },
  ],
};

