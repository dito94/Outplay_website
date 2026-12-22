// Pergola configuration drawings: louvred (Balance, Infinity), fabric (Flat, Curved), glass and panel roofs.
import { box, group, line, quad, type Item, type V3 } from './axo.ts';
import { extrudeX, wheel } from './parts.ts';
import {
  B,
  BH,
  corners,
  curvedBeam,
  fabric,
  frame,
  lamellas,
  mv,
  pane,
  post,
  rafter,
  roofShadow,
  slopePane,
  wall,
} from './parts.ts';
import type { Spec } from './types.ts';

const W = 4.2;
const D = 3.0;
const H = 2.5;
const zc = H - BH / 2;

// ---------------------------------------------------------------------------
// Louvred pergolas (Balance: louvres tilt; Infinity: louvres also retract to one end)
// ---------------------------------------------------------------------------
function louvred(mode: 'tilt' | 'retract'): Spec[] {
  const roof = (x0: number, x1: number, y0: number, y1: number) => lamellas(x0 + B, x1 - B, y0 + B, y1 - B, zc, mode);
  return [
    {
      // between two walls: no posts, the side beams bear on the walls
      build: () => [
        wall([-0.32, -0.25, 0], [0, D + 0.25, H + 0.55], ['top', 'front']),
        wall([W, -0.25, 0], [W + 0.32, D + 0.25, H + 0.55], ['top', 'front']),
        ...frame({ W, D, H, accentBeams: 'lr' }),
        roof(0, W, 0, D),
        roofShadow(0, 0, W, D, H),
      ],
      label: {
        bg: 'Пергола между две стени, страничните греди лежат върху стените, без колони',
        en: 'Pergola spanning between two walls, side beams resting on the walls, no posts',
      },
    },
    {
      build: () => [
        wall([-0.5, D, 0], [W + 0.5, D + 0.3, H + 0.7]),
        ...frame({ W, D, H, posts: corners(W, D).slice(0, 2), accentPosts: true }),
        roof(0, W, 0, D),
        roofShadow(0, 0, W, D, H),
      ],
      label: {
        bg: 'Пергола, закрепена към фасадата, с две колони отпред',
        en: 'Pergola fixed to the façade with two posts at the front',
      },
    },
    {
      build: () => [...frame({ W, D, H, posts: corners(W, D), accentPosts: true }), roof(0, W, 0, D), roofShadow(0, 0, W, D, H)],
      label: { bg: 'Самостоятелна пергола на четири колони', en: 'Freestanding pergola on four posts' },
    },
    {
      fit: 'large',
      build: () => {
        const Wm = 3.4;
        const Dm = 2.8;
        const W2 = Wm * 2;
        const D2 = Dm * 2;
        const z0 = H - BH;
        const xm = Wm - B / 2;
        const ym = Dm - B / 2;
        const items: Item[] = [
          ...frame({ W: W2, D: D2, H }),
          // coupling beams between the four modules
          box([xm, B, z0], [xm + B, ym, H], { tone: 'a' }),
          box([xm, ym + B, z0], [xm + B, D2 - B, H], { tone: 'a' }),
          box([B, ym, z0], [W2 - B, ym + B, H], { tone: 'a' }),
        ];
        for (const x of [0, xm, W2 - B]) for (const y of [0, ym, D2 - B]) items.push(post(x, y, z0));
        items.push(roof(0, xm + B, 0, ym + B), roof(xm, W2, 0, ym + B), roof(0, xm + B, ym, D2), roof(xm, W2, ym, D2));
        items.push(roofShadow(0, 0, W2, D2, H));
        return items;
      },
      label: {
        bg: 'Четири модула, свързани в обща конструкция с общи греди и колони',
        en: 'Four modules coupled into one structure with shared beams and posts',
      },
    },
  ];
}

// ---------------------------------------------------------------------------
// Fabric roofs (Flat: flat, Curved: arched). The fabric is shown part-retracted with an arrow.
// ---------------------------------------------------------------------------
type Profile = (y: number) => number;
const flatZ: Profile = () => H + 0.01;
const archZ =
  (y0: number, y1: number, rise: number): Profile =>
  (y) =>
    H + rise * Math.sin((Math.PI * (y - y0)) / (y1 - y0));

/** side members for a fabric roof: straight boxes for Flat, curved beams for Curved */
function sides(curved: boolean, y0: number, y1: number, zf: Profile): Item[] {
  if (!curved) return [box([0, y0, H - BH], [B, y1, H]), box([W - B, y0, H - BH], [W, y1, H])];
  return [curvedBeam(0, y0, y1, zf), curvedBeam(W - B, y0, y1, zf)];
}

function tensionRods(y0: number, y1: number, mastZ: number, accent: boolean, both = false): Item[] {
  // rods from a high fixing point at y0 to the far roof corners at y1 (and mirrored if both)
  const r: Item[] = [];
  for (const x of [B / 2, W - B / 2]) {
    r.push(line([[x, y0, mastZ] as V3, [x, y1, H + 0.02] as V3], { accent, w: 'w2' }));
  }
  if (both) for (const x of [B / 2, W - B / 2]) r.push(line([[x, y0, mastZ] as V3, [x, 2 * y0 - y1, H + 0.02] as V3], { accent, w: 'w2' }));
  return r;
}

function fabricRoof(curved: boolean): Spec[] {
  const zf = curved ? archZ(0, D, 0.5) : flatZ;
  const fab = (ya: number, yb: number, z: Profile = zf) => fabric(B, W - B, ya, yb, z, { pitch: 0.2, amp: 0.07 });
  const leadBar = (y: number, z: Profile = zf) => box([B, y - 0.05, z(y) - 0.07], [W - B, y + 0.05, z(y) + 0.02]);
  const endBeam = (y0: number, y1: number, z: number) => box([0, y0, z - BH], [W, y1, z]);
  const lead = D * 0.45;
  const wallMount = (posts: boolean): Item[] => [
    wall([-0.5, D, 0], [W + 0.5, D + 0.3, H + 1.25]),
    endBeam(0, B, H),
    ...sides(curved, B, D, zf),
    fab(lead, D - 0.02),
    leadBar(lead),
    mv([W / 2, 0.05, zf(0.05) + 0.45], [W / 2, lead + 0.55, zf(lead + 0.55) + 0.45]),
    ...(posts ? [post(0, 0, H - BH, true), post(W - B, 0, H - BH, true)] : tensionRods(D, B / 2, H + 1.05, true)),
    roofShadow(0, 0, W, D, H),
  ];
  const freestanding: Item[] = curved
    ? [
        // single motor, four posts, roof gathers at the back end
        endBeam(0, B, H),
        endBeam(D - B, D, H),
        ...sides(true, B, D - B, zf),
        fab(D * 0.62, D - B),
        leadBar(D * 0.62),
        mv([W / 2, -0.4, zf(0) + 0.45], [W / 2, D * 0.62 - 0.1, zf(D * 0.62 - 0.1) + 0.45]),
        ...corners(W, D).map(([x, y]) => post(x, y, H - BH, true)),
        roofShadow(0, 0, W, D, H),
      ]
    : [
        // two motors, two roof sections gathering in the centre
        endBeam(0, B, H),
        endBeam(D - B, D, H),
        ...sides(false, B, D - B, zf),
        fab(D * 0.4, D * 0.6),
        leadBar(D * 0.4),
        leadBar(D * 0.6),
        mv([W / 2, -0.45, H + 0.45], [W / 2, D * 0.4 - 0.1, H + 0.45]),
        mv([W / 2, D + 0.45, H + 0.45], [W / 2, D * 0.6 + 0.1, H + 0.45]),
        ...corners(W, D).map(([x, y]) => post(x, y, H - BH, true)),
        roofShadow(0, 0, W, D, H),
      ];
  const ym = D / 2;
  const zfc = curved ? archZ(0, D, 0.5) : flatZ;
  const zt = zfc(ym);
  const centralBeam: Item[] = [
    // central beam on two posts; the roof frames cantilever both ways, held by rods from the post heads
    endBeam(0, B, H),
    endBeam(D - B, D, H),
    ...sides(curved, B, D - B, zfc),
    box([B, ym - B / 2, zt - BH + 0.04], [W - B, ym + B / 2, zt + 0.05], { tone: 'a' }),
    post(0, ym - B / 2, zt - BH, true),
    post(W - B, ym - B / 2, zt - BH, true),
    box([0, ym - B / 2, zt + 0.02], [B, ym + B / 2, zt + 0.9], { tone: 'a' }),
    box([W - B, ym - B / 2, zt + 0.02], [W, ym + B / 2, zt + 0.9], { tone: 'a' }),
    fab(D * 0.36, ym - B / 2, zfc),
    fab(ym + B / 2, D * 0.64, zfc),
    leadBar(D * 0.36, zfc),
    leadBar(D * 0.64, zfc),
    mv([W / 2, -0.45, zfc(0) + 0.45], [W / 2, D * 0.36 - 0.1, zfc(D * 0.36 - 0.1) + 0.45]),
    mv([W / 2, D + 0.45, zfc(D) + 0.45], [W / 2, D * 0.64 + 0.1, zfc(D * 0.64 + 0.1) + 0.45]),
    ...[B / 2, W - B / 2].flatMap((x) => [
      line([[x, ym, zt + 0.86], [x, B / 2, H + 0.02]], { w: 'w2' }),
      line([[x, ym, zt + 0.86], [x, D - B / 2, H + 0.02]], { w: 'w2' }),
    ]),
    roofShadow(0, 0, W, D, H),
  ];
  const kind = curved ? { bg: 'Арковидна пергола', en: 'Arched pergola' } : { bg: 'Пергола', en: 'Pergola' };
  return [
    {
      build: () => wallMount(false),
      label: {
        bg: `${kind.bg} към фасадата, носена от обтегачи, без колони`,
        en: `${kind.en} fixed to the façade and carried by tension rods, no posts`,
      },
    },
    {
      build: () => wallMount(true),
      label: { bg: `${kind.bg} към фасадата с две колони отпред`, en: `${kind.en} fixed to the façade with two front posts` },
    },
    {
      build: () => freestanding,
      label: curved
        ? { bg: 'Самоносеща арковидна пергола на четири колони, покривът се прибира в единия край', en: 'Self-supporting arched pergola on four posts, the roof gathers at one end' }
        : { bg: 'Самостоятелна пергола на четири колони, два покрива се събират в центъра', en: 'Freestanding pergola on four posts, two roof sections gathering in the centre' },
    },
    {
      build: () => centralBeam,
      label: {
        bg: `${kind.bg} с централна носеща греда и обтегачи, два покрива се прибират към центъра`,
        en: `${kind.en} on a central supporting beam with tension rods, two roofs retracting to the centre`,
      },
    },
  ];
}

// ---------------------------------------------------------------------------
// Glass roofs
// ---------------------------------------------------------------------------
const RISE = 0.45; // ~15 % slope

/** Sloped-roof module x0..x1: rafters, front and back beams. Returns items and the glass plane function. */
function slopedModule(x0: number, x1: number, opts: { left?: boolean; right?: boolean; back?: boolean; rise?: number } = {}): Item[] {
  const zb = H + (opts.rise ?? RISE);
  const it: Item[] = [box([x0, 0, H - BH], [x1, B, H])];
  if (opts.back !== false) it.push(box([x0, D - B, zb - BH], [x1, D, zb]));
  if (opts.left !== false) it.push(rafter(x0, B, H, D - B, zb));
  if (opts.right !== false) it.push(rafter(x1 - B, B, H, D - B, zb));
  return it;
}
const zAt = (y: number, rise = RISE) => H + (rise * y) / D;
const FR = 0.8; // the fixed sloped roof is drawn steeper so the slope reads at a glance

function movingGlass(x0: number, x1: number, panes: Array<[number, number, boolean]>): Item {
  // panes: [ya, yb, moving]; each later pane sits a little higher (telescoping), drawn in order
  return group(
    panes.map(([ya, yb, m], i) => slopePane(x0 + B * 0.5, x1 - B * 0.5, ya, zAt(ya) + 0.03 + 0.04 * i, yb, zAt(yb) + 0.03 + 0.04 * i, m)),
  );
}

const glassRoof: Spec[] = [
  {
    build: () => [
      ...slopedModule(0, W),
      ...corners(W, D).map(([x, y]) => post(x, y, (y > 0 ? zAt(D) : H) - BH)),
      movingGlass(0, W, [
        [D * 0.62, D, false],
        [D * 0.42, D * 0.8, true],
        [D * 0.24, D * 0.62, true],
      ]),
      mv([W / 2, -0.2, zAt(-0.2) + 0.55], [W / 2, 1.5, zAt(1.5) + 0.55]),
      roofShadow(0, 0, W, D, H),
    ],
    label: { bg: 'Самостоятелна пергола с подвижни стъклени панели в покрива', en: 'Freestanding pergola with sliding glass roof panels' },
  },
  {
    build: () => [
      wall([-0.5, D, 0], [W + 0.5, D + 0.3, H + RISE + 0.75]),
      ...slopedModule(0, W, { back: true }),
      post(0, 0, H - BH),
      post(W - B, 0, H - BH),
      movingGlass(0, W, [
        [D * 0.62, D, false],
        [D * 0.42, D * 0.8, true],
        [D * 0.24, D * 0.62, true],
      ]),
      mv([W / 2, -0.2, zAt(-0.2) + 0.55], [W / 2, 1.5, zAt(1.5) + 0.55]),
      roofShadow(0, 0, W, D, H),
    ],
    label: { bg: 'Пергола към фасадата с подвижни стъклени панели в покрива', en: 'Façade-mounted pergola with sliding glass roof panels' },
  },
  {
    fit: 'double',
    build: () => {
      const W2 = 3.4;
      const items: Item[] = [
        ...slopedModule(0, W2, { right: false }),
        ...slopedModule(W2 - B / 2, 2 * W2, {}),
        rafter(W2 - B / 2 - B / 2, B, H, D - B, H + RISE),
      ];
      for (const x of [0, W2 - B, 2 * W2 - B]) {
        items.push(post(x, 0, H - BH), post(x, D - B, zAt(D) - BH));
      }
      items.push(
        movingGlass(0, W2, [
          [D * 0.62, D, false],
          [D * 0.3, D * 0.68, true],
          [D * 0.06, D * 0.44, true],
        ]),
        movingGlass(W2 - B / 2, 2 * W2, [
          [D * 0.62, D, false],
          [D * 0.48, D * 0.86, true],
          [D * 0.34, D * 0.72, true],
        ]),
        mv([W2 * 1.5, -0.2, zAt(-0.2) + 0.55], [W2 * 1.5, 1.5, zAt(1.5) + 0.55]),
        roofShadow(0, 0, 2 * W2, D, H),
      );
      return items;
    },
    label: {
      bg: 'Двойна самостоятелна пергола: два модула с подвижни и неподвижни стъклени панели',
      en: 'Freestanding double pergola: two modules with moving and fixed glass panels',
    },
  },
];

const fixedGlass: Spec[] = [
  {
    build: () => [
      ...slopedModule(0, W, { rise: FR }),
      ...corners(W, D).map(([x, y]) => post(x, y, (y > 0 ? zAt(D, FR) : H) - BH)),
      group([0, 1, 2].map((i) => slopePane(B / 2 + (i * (W - B)) / 3, B / 2 + ((i + 1) * (W - B)) / 3, B / 2, zAt(B / 2, FR) + 0.03, D - B / 2, zAt(D - B / 2, FR) + 0.03, true))),
      roofShadow(0, 0, W, D, H),
    ],
    label: { bg: 'Пергола с неподвижен наклонен стъклен покрив', en: 'Pergola with a fixed sloped glass roof' },
  },
  {
    build: () => [
      ...frame({ W, D, H, posts: corners(W, D) }),
      group([0, 1, 2].map((i) => slopePane(B + (i * (W - 2 * B)) / 3, B + ((i + 1) * (W - 2 * B)) / 3, B, H - 0.05, D - B, H - 0.02, true))),
      // the glass slope hidden inside the frame, shown dashed on the side beam
      line([[W + 0.001, B + 0.05, H - 0.17], [W + 0.001, D - B - 0.05, H - 0.06]], { dash: true, w: 'w2', layer: 2 }),
      roofShadow(0, 0, W, D, H),
    ],
    label: { bg: 'Пергола с плосък стъклен покрив, наклонът е скрит в рамката', en: 'Pergola with a flat glass roof, the slope hidden in the frame' },
  },
];

// ---------------------------------------------------------------------------
// Insulated panel roof: carport, garage, glazed room
// ---------------------------------------------------------------------------
const CW = 3.4;
const CD = 5.4;
const CH = 2.45;
function carportRoof(accent: boolean): Item[] {
  return [
    box([-0.05, -0.05, CH - 0.24], [CW + 0.05, CD + 0.05, CH], { tone: accent ? 'a' : 'n' }),
    quad([-0.05, -0.05, CH + 0.001], [CW + 0.05, -0.05, CH + 0.001], [CW + 0.05, CD + 0.05, CH + 0.001], [-0.05, CD + 0.05, CH + 0.001], {
      tone: accent ? 'a' : 'n',
      seams: 5,
      w: 'w3',
    }),
  ];
}
/** A simple car massing: a side profile extruded across its width, with two wheels on the visible side. */
function car(): Item[] {
  const x0 = 0.8;
  const x1 = 2.6;
  const y0 = -1.5; // parked nose-out so the car reads under the roof
  // side profile (y, z) from the front bumper over the roof to the tail
  const prof: [number, number][] = [
    [y0, 0.3],
    [y0, 0.72],
    [y0 + 1.0, 0.86],
    [y0 + 1.75, 1.38],
    [y0 + 3.15, 1.4],
    [y0 + 3.85, 0.94],
    [y0 + 4.25, 0.9],
    [y0 + 4.25, 0.3],
  ];
  return [extrudeX(prof, x0, x1, { w: 'w3' }), ...[y0 + 0.8, y0 + 3.45].map((y) => wheel(x1 + 0.01, y, 0.3))];
}
function carportPosts(): Item[] {
  return [0, CD / 2 - B / 2, CD - B].flatMap((y) => [post(0, y, CH - 0.24), post(CW - B, y, CH - 0.24)]);
}
const thermo: Spec[] = [
  {
    build: () => [...carportRoof(true), ...carportPosts(), ...car(), roofShadow(0, 0, CW, CD, CH)],
    label: { bg: 'Открит навес за автомобил с покрив от термопанели на шест колони', en: 'Open carport: insulated panel roof on six posts' },
  },
  {
    build: () => [
      ...carportRoof(false),
      ...carportPosts(),
      ...car(),
      box([0.02, B, 0.02], [0.08, CD - B, CH - 0.26], { tone: 'a' }),
      box([CW - 0.08, B, 0.02], [CW - 0.02, CD - B, CH - 0.26], { tone: 'a' }),
      box([B, CD - 0.08, 0.02], [CW - B, CD - 0.02, CH - 0.26], { tone: 'a' }),
      roofShadow(0, 0, CW, CD, CH),
    ],
    label: { bg: 'Навес, затворен отстрани и отзад с плътни панели', en: 'Carport enclosed at the sides and back with solid panels' },
  },
  {
    build: () => [
      ...carportRoof(false),
      ...carportPosts(),
      ...[
        [B, CD / 2 - B / 2],
        [CD / 2 + B / 2, CD - B],
      ].flatMap(([a, b]) => [pane([0.08, a], [0.08, b], 0.03, CH - 0.26, true), pane([CW - 0.08, a], [CW - 0.08, b], 0.03, CH - 0.26, true)]),
      pane([B, CD - 0.08], [CW - B, CD - 0.08], 0.03, CH - 0.26, true),
      pane([B, 0.08], [CW / 2, 0.08], 0.03, CH - 0.26, true),
      pane([CW / 2, 0.08], [CW - B, 0.08], 0.03, CH - 0.26, true),
      roofShadow(0, 0, CW, CD, CH),
    ],
    label: { bg: 'Остъклено помещение с вертикално остъкляване от всички страни', en: 'Glazed room with vertical glazing on every side' },
  },
];

export const pergolaSpecs: Record<string, Spec[]> = {
  balance: louvred('tilt'),
  infinity: louvred('retract'),
  flat: fabricRoof(false),
  curved: fabricRoof(true),
  'automatic-glass-roof': glassRoof,
  'fixed-glass-roof': fixedGlass,
  'thermo-panel-roof': thermo,
};
