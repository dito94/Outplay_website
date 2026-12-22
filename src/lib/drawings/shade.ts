// Sun protection and windbreak drawings: vertical ZIP, roof ZIP, Shell awning, telescopic windbreak.
import { box, group, quad, type Item } from './axo.ts';
import { B, BH, corners, frame, mv, pane, post, rafter, roofShadow, slopePane, wall } from './parts.ts';
import type { Spec } from './types.ts';

// ---------------------------------------------------------------------------
// Vertical ZIP in a wall opening (recessed or surface) or in a pergola
// ---------------------------------------------------------------------------
const OW = 2.6; // opening width
const OH = 2.4; // opening height
const WT = 0.36; // wall thickness
const WH = 3.15; // wall height
const FAB_Z = 1.15; // bottom of the half-lowered screen

function opening(recessed: boolean): Item[] {
  const items: Item[] = [
    wall([-0.85, 0, 0], [0, WT, WH], ['top', 'side']),
    wall([OW, 0, 0], [OW + 0.85, WT, WH], ['top', 'side']),
    // the door glazing inside the opening
    pane([0, WT - 0.1], [OW, WT - 0.1], 0, OH, false),
  ];
  if (recessed) {
    // cassette in the lintel, flush with the façade; rails inside the reveals
    items.push(wall([0, 0, 2.66], [OW, WT, WH], ['top']));
    items.push(wall([0, 0.21, OH], [OW, WT, 2.66], []));
    items.push(box([0, 0.0, OH], [OW, 0.21, 2.66], { tone: 'a' }));
    items.push(box([0, 0.04, 0], [0.05, 0.14, OH], { tone: 'a' }), box([OW - 0.05, 0.04, 0], [OW, 0.14, OH], { tone: 'a' }));
    items.push(quad([0.05, 0.09, FAB_Z], [OW - 0.05, 0.09, FAB_Z], [OW - 0.05, 0.09, OH], [0.05, 0.09, OH], { tone: 'm' }));
    items.push(box([0.05, 0.06, FAB_Z - 0.06], [OW - 0.05, 0.12, FAB_Z]));
  } else {
    // cassette and rails on the face of the wall
    items.push(wall([0, 0, OH], [OW, WT, WH], ['top']));
    items.push(box([-0.12, -0.21, OH], [OW + 0.12, 0, OH + 0.24], { tone: 'a' }));
    items.push(box([-0.12, -0.11, 0], [0, 0, OH], { tone: 'a' }), box([OW, -0.11, 0], [OW + 0.12, 0, OH], { tone: 'a' }));
    items.push(quad([0, -0.06, FAB_Z], [OW, -0.06, FAB_Z], [OW, -0.06, OH], [0, -0.06, OH], { tone: 'm' }));
    items.push(box([0, -0.09, FAB_Z - 0.06], [OW, -0.03, FAB_Z]));
  }
  items.push(mv([OW / 2, -0.45, OH - 0.2], [OW / 2, -0.45, FAB_Z - 0.35]));
  return items;
}

function zipPergola(): Item[] {
  const W = 3.6;
  const D = 2.8;
  const H = 2.5;
  const z1 = H - BH;
  const items: Item[] = [...frame({ W, D, H, posts: corners(W, D) }), roofShadow(0, 0, W, D, H)];
  // roof drawn as a simple closed lid so the drawing stays about the screens
  items.push(quad([B, B, H - 0.04], [W - B, B, H - 0.04], [W - B, D - B, H - 0.04], [B, D - B, H - 0.04], { seams: 10, dir: 'v', w: 'w3' }));
  // front screen: cassette under the beam, rails on the posts
  items.push(box([B, -0.02, z1 - 0.18], [W - B, 0.16, z1], { tone: 'a' }));
  items.push(box([B, 0.02, 0], [B + 0.05, 0.12, z1 - 0.18], { tone: 'a' }), box([W - B - 0.05, 0.02, 0], [W - B, 0.12, z1 - 0.18], { tone: 'a' }));
  items.push(quad([B + 0.05, 0.07, 1.0], [W - B - 0.05, 0.07, 1.0], [W - B - 0.05, 0.07, z1 - 0.18], [B + 0.05, 0.07, z1 - 0.18], { tone: 'm' }));
  items.push(box([B + 0.05, 0.04, 0.94], [W - B - 0.05, 0.1, 1.0]));
  // right-hand screen fully lowered
  items.push(box([W - 0.16, B, z1 - 0.18], [W + 0.02, D - B, z1], { tone: 'a' }));
  items.push(quad([W - 0.07, B + 0.05, 0.05], [W - 0.07, D - B - 0.05, 0.05], [W - 0.07, D - B - 0.05, z1 - 0.18], [W - 0.07, B + 0.05, z1 - 0.18], { tone: 'm' }));
  items.push(mv([W / 2, -0.4, z1 - 0.3], [W / 2, -0.4, 0.75]));
  return items;
}

// ---------------------------------------------------------------------------
// Roof ZIP above or below a sloped glass roof
// ---------------------------------------------------------------------------
function roofZip(above: boolean): Item[] {
  const W = 3.8;
  const D = 3.2;
  const H = 2.45;
  const R = 0.5;
  const zAt = (y: number) => H + (R * y) / D;
  const zb = H + R;
  const rafters = [rafter(0, B, H, D - B, zb), rafter(W / 2 - B / 2, B, H, D - B, zb), rafter(W - B, B, H, D - B, zb)];
  const items: Item[] = [
    box([0, 0, H - BH], [W, B, H]),
    box([0, D - B, zb - BH], [W, D, zb]),
    ...corners(W, D).map(([x, y]) => post(x, y, (y > 0 ? zb : H) - BH)),
    roofShadow(0, 0, W, D, H),
  ];
  // the roof layers are drawn in an explicit order (they are parallel planes, so the box sort cannot tell)
  const glass = [
    slopePane(B / 2, W / 2, B / 2, zAt(B / 2) + 0.03, D - B / 2, zAt(D - B / 2) + 0.03),
    slopePane(W / 2, W - B / 2, B / 2, zAt(B / 2) + 0.03, D - B / 2, zAt(D - B / 2) + 0.03),
  ];
  const yEnd = D * 0.35;
  let screen: Item[];
  if (above) {
    const o = 0.12;
    screen = [
      quad([0.15, yEnd, zAt(yEnd) + o], [W - 0.15, yEnd, zAt(yEnd) + o], [W - 0.15, D - 0.3, zAt(D - 0.3) + o], [0.15, D - 0.3, zAt(D - 0.3) + o], { tone: 'a', w: 'w2' }),
      box([0.15, yEnd - 0.05, zAt(yEnd) + o - 0.02], [W - 0.15, yEnd + 0.05, zAt(yEnd) + o + 0.05]),
    ];
    items.push(box([0.05, D - 0.3, zAt(D - 0.3) + 0.05], [W - 0.05, D - 0.02, zAt(D) + 0.2], { tone: 'a' }));
    items.push(group([...rafters, ...glass, ...screen]));
  } else {
    const o = -BH - 0.04;
    screen = [
      box([B, D - 0.42, zAt(D - 0.42) + o - 0.14], [W - B, D - B, zAt(D - B) + o + 0.02], { tone: 'a' }),
      quad([B, yEnd, zAt(yEnd) + o], [W - B, yEnd, zAt(yEnd) + o], [W - B, D - 0.42, zAt(D - 0.42) + o], [B, D - 0.42, zAt(D - 0.42) + o], { tone: 'a', w: 'w2' }),
      box([B, yEnd - 0.05, zAt(yEnd) + o - 0.06], [W - B, yEnd + 0.05, zAt(yEnd) + o + 0.01]),
    ];
    items.push(group([...screen, ...rafters, ...glass]));
  }
  items.push(mv([W + 0.45, D - 0.3, zAt(D - 0.3) + 0.2], [W + 0.45, yEnd - 0.3, zAt(yEnd - 0.3) + 0.2]));
  return items;
}

// ---------------------------------------------------------------------------
// Shell cassette awning on a wall or under a ceiling
// ---------------------------------------------------------------------------
function awning(ceiling: boolean): Item[] {
  const W = 4.2;
  const wy = 2.6; // façade plane
  const items: Item[] = [wall([-0.4, wy, 0], [W + 0.4, wy + 0.3, ceiling ? 2.95 : 3.3], ceiling ? ['side'] : ['top', 'side'])];
  let cy: number;
  let cz: number;
  if (!ceiling) {
    cy = wy;
    cz = 2.62;
    items.push(box([0.2, cy - 0.22, cz - 0.04], [W - 0.2, cy, cz + 0.2], { tone: 'a' }));
  } else {
    items.push(wall([-0.4, 1.5, 2.95], [W + 0.4, wy + 0.3, 3.2], ['top', 'front', 'side']));
    cy = 1.75;
    cz = 2.7;
    items.push(box([0.2, cy - 0.22, cz], [W - 0.2, cy, cz + 0.25], { tone: 'a' }));
  }
  const fy = cy - 2.3;
  const fz = cz - 0.62;
  items.push(quad([0.25, fy, fz], [W - 0.25, fy, fz], [W - 0.25, cy - 0.2, cz + 0.02], [0.25, cy - 0.2, cz + 0.02], { tone: 'b', seams: 8, w: 'w2' }));
  items.push(box([0.2, fy - 0.08, fz - 0.12], [W - 0.2, fy + 0.02, fz + 0.02]));
  items.push(roofShadow(0.25, fy, W - 0.25, cy, cz));
  items.push(mv([W + 0.15, cy - 0.5, cz - 0.05], [W + 0.15, fy + 0.3, fz + 0.03]));
  return items;
}

// ---------------------------------------------------------------------------
// Telescopic windbreak: fixed lower glass, upper glass rises on telescopic posts
// ---------------------------------------------------------------------------
function windbreak(raised: boolean): Item[] {
  const bay = 1.9;
  const items: Item[] = [];
  const top = raised ? 1.85 : 1.05;
  for (let i = 0; i < 3; i++) {
    const x = i * bay;
    items.push(box([x - 0.14, -0.14, 0], [x + 0.14, 0.14, 0.03]));
    items.push(box([x - 0.05, -0.05, 0.03], [x + 0.05, 0.05, 1.05]));
    if (raised) items.push(box([x - 0.035, -0.035, 1.05], [x + 0.035, 0.035, top], { tone: 'a' }));
  }
  for (let i = 0; i < 2; i++) {
    const x0 = i * bay + 0.05;
    const x1 = (i + 1) * bay - 0.05;
    items.push(pane([x0, -0.015], [x1, -0.015], 0.1, 1.0, false));
    const z0 = raised ? 0.92 : 0.16;
    items.push(pane([x0, 0.02], [x1, 0.02], z0, z0 + 0.86, true));
  }
  items.push(roofShadow(-0.14, -0.14, 2 * bay + 0.14, 0.14, 0.2));
  items.push(raised ? mv([bay / 2, -0.5, 1.1], [bay / 2, -0.5, 1.75]) : mv([bay / 2, -0.5, 1.75], [bay / 2, -0.5, 1.15]));
  return items;
}

export const shadeSpecs: Record<string, Spec[]> = {
  'vertical-zip': [
    {
      build: () => opening(true),
      label: { bg: 'ZIP завеса с касета, вградена в прекъса, и водачи в страниците на отвора', en: 'ZIP screen with the cassette recessed into the lintel and rails inside the reveals' },
    },
    {
      build: () => opening(false),
      label: { bg: 'ZIP завеса с касета и водачи, монтирани върху фасадата', en: 'ZIP screen with cassette and rails mounted on the face of the wall' },
    },
    {
      fit: 'pergola',
      build: zipPergola,
      label: { bg: 'ZIP завеси, затварящи страните на пергола', en: 'ZIP screens closing the sides of a pergola' },
    },
  ],
  'roof-zip': [
    { build: () => roofZip(true), label: { bg: 'Покривна ZIP завеса над стъкления покрив', en: 'Roof ZIP screen above the glass roof' } },
    { build: () => roofZip(false), label: { bg: 'Покривна ZIP завеса под стъкления покрив', en: 'Roof ZIP screen below the glass roof' } },
  ],
  'shell-awning': [
    { build: () => awning(false), label: { bg: 'Касетъчна тента, монтирана на стена', en: 'Cassette awning mounted on a wall' } },
    { build: () => awning(true), label: { bg: 'Касетъчна тента, монтирана под таван или козирка', en: 'Cassette awning mounted under a ceiling or canopy' } },
  ],
  'telescopic-windbreak': [
    { build: () => windbreak(false), label: { bg: 'Стъклен ветробран с прибран горен панел', en: 'Glass windbreak with the upper panel lowered' } },
    { build: () => windbreak(true), label: { bg: 'Стъклен ветробран с повдигнат горен панел', en: 'Glass windbreak with the upper panel raised' } },
  ],
};
