// Geometry for the pergola, its setting and the lounge set. Units: metres. x = width (along the façade),
// z = depth (back/façade at -D/2, front at +D/2), y = up, deck top at y = 0.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { PergolaState } from './index';
import { DECK_TILE, rng } from './textures';

export const POST = 0.15;
export const BEAM_W = 0.15;
export const BEAM_H = 0.22;
const PITCH = 0.2;
const CHORD = 0.212;
const THICK = 0.034;
const STACK = 0.052;
/** max module span along the lamellas (x) and along the beams (z) */
const SPAN_X = 4.5;
const SPAN_Z = 6;

export interface Mats {
  frame: THREE.MeshStandardMaterial;
  lamella: THREE.MeshStandardMaterial;
  deck: THREE.MeshStandardMaterial;
  deckEdge: THREE.MeshStandardMaterial;
  ground: THREE.MeshStandardMaterial;
  wall: THREE.MeshStandardMaterial;
  wallTrim: THREE.MeshStandardMaterial;
  window: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  fabric: THREE.MeshStandardMaterial;
  screen: THREE.MeshStandardMaterial;
  panelUnder: THREE.MeshStandardMaterial;
  led: THREE.MeshStandardMaterial;
  heater: THREE.MeshStandardMaterial;
  dark: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  cushion: THREE.MeshStandardMaterial;
  cushionAlt: THREE.MeshStandardMaterial;
  stone: THREE.MeshStandardMaterial;
  rug: THREE.MeshStandardMaterial;
  person: THREE.MeshBasicMaterial;
  plant: THREE.MeshStandardMaterial;
  pot: THREE.MeshStandardMaterial;
  blob: THREE.MeshBasicMaterial;
  edge: THREE.MeshBasicMaterial;
}

export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export interface LamellaRig {
  mesh: THREE.InstancedMesh;
  update(angle: number, retract: number): void;
}

export interface Built {
  group: THREE.Group;
  lamellas: LamellaRig | null;
  /** points under the roof for the warm LED lights (dusk) */
  lightPoints: THREE.Vector3[];
  /** the roof footprint (no rain inside) */
  roof: Rect;
  /** box the camera frames */
  frame: THREE.Box3;
  /** box the sun's shadow camera has to cover */
  shadow: THREE.Box3;
  /** façade plane (rain stops there), or null */
  wallZ: number | null;
  sideWalls: boolean;
  /** flat scale figure; has to face the camera */
  person: THREE.Mesh | null;
}

// ------------------------------------------------------------------------------------------- helpers
const boxCache = new Map<string, THREE.BufferGeometry>();
/** rounded box (cached per size), so edges catch the light like extruded aluminium */
function rbox(w: number, h: number, d: number, r = 0.006): THREE.BufferGeometry {
  const key = [w, h, d, r].map((v) => v.toFixed(4)).join('|');
  let g = boxCache.get(key);
  if (!g) {
    const rr = Math.min(r, w / 2.01, h / 2.01, d / 2.01);
    g = rr > 0.0015 ? new RoundedBoxGeometry(w, h, d, 2, rr) : new THREE.BoxGeometry(w, h, d);
    boxCache.set(key, g);
  }
  return g;
}
export function clearGeometryCache() {
  boxCache.forEach((g) => g.dispose());
  boxCache.clear();
}

function mesh(g: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0, cast = true, receive = true) {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  o.castShadow = cast;
  o.receiveShadow = receive;
  return o;
}

/** A box spanning two points along one axis */
function bar(parent: THREE.Object3D, m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, r = 0.006, cast = true) {
  const o = mesh(rbox(w, h, d, r), m, x, y, z, cast);
  parent.add(o);
  return o;
}

/** Contact shadow decal (soft dark ellipse on the floor) */
function blob(parent: THREE.Object3D, m: THREE.Material, w: number, d: number, x: number, z: number, y = 0.003, opacity = 1) {
  const g = new THREE.PlaneGeometry(w, d);
  g.rotateX(-Math.PI / 2);
  const mm = opacity === 1 ? m : (m as THREE.MeshBasicMaterial).clone();
  if (opacity !== 1) (mm as THREE.MeshBasicMaterial).opacity *= opacity;
  const o = new THREE.Mesh(g, mm);
  o.position.set(x, y, z);
  o.renderOrder = 1;
  parent.add(o);
  return o;
}

/** divide [a, b] into n equal modules, returning n+1 boundaries */
function splits(a: number, b: number, n: number) {
  return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
}

// ------------------------------------------------------------------------------------------- lamella profile
function lamellaGeometry(length: number) {
  const c = CHORD / 2;
  const t = THICK / 2;
  const s = new THREE.Shape();
  const N = 22;
  // aerofoil-like lens: fuller top, flatter belly, rounded noses
  const top = (u: number) => t * Math.pow(Math.max(0, 1 - u * u), 0.55) * (1 + 0.08 * u);
  const bot = (u: number) => -t * 0.72 * Math.pow(Math.max(0, 1 - u * u), 0.7) * (1 - 0.1 * u);
  for (let i = 0; i <= N; i++) {
    const u = -1 + (2 * i) / N;
    const x = u * c;
    const y = top(u);
    if (i === 0) s.moveTo(x, 0);
    else s.lineTo(x, y);
  }
  for (let i = N - 1; i > 0; i--) {
    const u = -1 + (2 * i) / N;
    s.lineTo(u * c, bot(u));
  }
  s.closePath();
  let g: THREE.BufferGeometry = new THREE.ExtrudeGeometry(s, { depth: length, bevelEnabled: false, steps: 1, curveSegments: 4 });
  g.rotateY(-Math.PI / 2);
  g.translate(length / 2, 0, 0);
  g = toCreasedNormals(g, Math.PI / 5);
  return g;
}

// ------------------------------------------------------------------------------------------- structure
export function buildScene(s: PergolaState, m: Mats, opts: { person: boolean }): Built {
  const W = s.width;
  const D = s.depth;
  const H = s.height;
  const g = new THREE.Group();
  const top = H + BEAM_H;
  const hx = W / 2;
  const hz = D / 2;
  const wall = s.mounting === 'wall' || s.mounting === 'between-walls';
  const sideWalls = s.mounting === 'between-walls';
  const nx = Math.max(1, Math.ceil((W - 0.05) / SPAN_X));
  const nz = Math.max(1, Math.ceil((D - 0.05) / SPAN_Z));
  const xb = splits(-hx + BEAM_W / 2, hx - BEAM_W / 2, nx);
  const zb = splits(-hz + BEAM_W / 2, hz - BEAM_W / 2, nz);
  const lightPoints: THREE.Vector3[] = [];

  // ---- deck + ground
  const margin = Math.max(0.75, Math.min(2.4, 0.16 * Math.max(W, D)));
  const dx0 = -hx - (sideWalls ? 0 : margin);
  const dx1 = hx + (sideWalls ? 0 : margin);
  const dz0 = -hz - (wall ? 0 : margin);
  const dz1 = hz + margin;
  const deckT = 0.07;
  {
    const pw = dx1 - dx0;
    const pd = dz1 - dz0;
    const pg = new THREE.PlaneGeometry(pw, pd, 1, 1);
    pg.rotateX(-Math.PI / 2);
    pg.translate((dx0 + dx1) / 2, 0, (dz0 + dz1) / 2);
    const pos = pg.attributes.position;
    const uv = pg.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / DECK_TILE.u, -pos.getZ(i) / DECK_TILE.v);
    g.add(mesh(pg, m.deck, 0, 0, 0, false, true));
    // deck edge (fascia)
    const e1 = new THREE.BoxGeometry(pw, deckT, 0.02);
    g.add(mesh(e1, m.deckEdge, (dx0 + dx1) / 2, -deckT / 2, dz1 - 0.01, false));
    if (!sideWalls) {
      const e2 = new THREE.BoxGeometry(0.02, deckT, pd);
      g.add(mesh(e2, m.deckEdge, dx1 - 0.01, -deckT / 2, (dz0 + dz1) / 2, false));
      g.add(mesh(e2, m.deckEdge, dx0 + 0.01, -deckT / 2, (dz0 + dz1) / 2, false));
    }
    if (!wall) g.add(mesh(e1, m.deckEdge, (dx0 + dx1) / 2, -deckT / 2, dz0 + 0.01, false));
    // soft shadow line where the deck meets the ground
    const sh = new THREE.PlaneGeometry(pw + 0.6, pd + 0.6);
    sh.rotateX(-Math.PI / 2);
    const shm = new THREE.Mesh(sh, m.blob.clone());
    (shm.material as THREE.MeshBasicMaterial).opacity = 0.22;
    shm.position.set((dx0 + dx1) / 2, -deckT + 0.002, (dz0 + dz1) / 2);
    g.add(shm);
  }
  const gr = new THREE.PlaneGeometry(600, 600);
  gr.rotateX(-Math.PI / 2);
  const grPos = gr.attributes.position;
  const grUv = gr.attributes.uv;
  for (let i = 0; i < grPos.count; i++) grUv.setXY(i, grPos.getX(i) / 2.4, grPos.getZ(i) / 2.4);
  g.add(mesh(gr, m.ground, 0, -deckT, 0, false, true));

  // ---- façade / side walls
  let wallZ: number | null = null;
  if (wall) {
    const WT = 0.3;
    wallZ = -hz;
    const ext = sideWalls ? WT : Math.max(6, W * 0.8);
    const wh = sideWalls ? top + 0.45 : Math.max(3.3, top + 1.1);
    const ww = W + ext * 2;
    const wallMesh = mesh(new THREE.BoxGeometry(ww, wh + deckT, WT), m.wall, 0, wh / 2 - deckT / 2, -hz - WT / 2, true, true);
    g.add(wallMesh);
    // plinth
    bar(g, m.wallTrim, ww + 0.002, 0.12, WT + 0.02, 0, 0.06 - 0.001, -hz - WT / 2, 0.002, false);
    // coping
    bar(g, m.wallTrim, ww + 0.04, 0.05, WT + 0.06, 0, wh + 0.025, -hz - WT / 2, 0.004, true);
    // glazed openings in the façade, behind the pergola
    const oh = Math.min(2.45, H - 0.12);
    const maxOpen = 3.6;
    const usable = W - 0.8;
    const count = usable > 1.2 ? Math.max(1, Math.round(usable / (maxOpen + 1.2))) : 0;
    const ow = count ? Math.min(maxOpen, (usable - (count - 1) * 1.2) / count) : 0;
    for (let i = 0; i < count; i++) {
      const cx = count === 1 ? -W * 0.08 : -usable / 2 + ow / 2 + i * (ow + 1.2);
      const z = -hz + 0.004;
      // reveal (dark recess) + frame + glass + mullions
      bar(g, m.dark, ow + 0.1, oh + 0.05, 0.02, cx, oh / 2 + 0.025, z - 0.008, 0.002, false);
      const glass = mesh(new THREE.PlaneGeometry(ow - 0.06, oh - 0.06), m.window, cx, oh / 2 + 0.01, z + 0.004, false, false);
      g.add(glass);
      const mullions = Math.max(1, Math.round(ow / 1.3));
      for (let k = 0; k <= mullions; k++) {
        const x = cx - ow / 2 + (ow * k) / mullions;
        bar(g, m.frame, 0.05, oh, 0.05, x, oh / 2, z + 0.02, 0.004, true);
      }
      bar(g, m.frame, ow + 0.05, 0.06, 0.05, cx, oh - 0.01, z + 0.02, 0.004, true);
      bar(g, m.frame, ow + 0.05, 0.04, 0.05, cx, 0.02, z + 0.02, 0.004, false);
    }
    // AO where the deck meets the façade
    const ao = new THREE.PlaneGeometry(ww, 0.5);
    ao.rotateX(-Math.PI / 2);
    const aoM = new THREE.Mesh(ao, m.edge);
    aoM.position.set(0, 0.002, -hz + 0.25);
    aoM.renderOrder = 1;
    g.add(aoM);
    if (sideWalls) {
      const sd = D + 0.6;
      for (const sx of [-1, 1]) {
        g.add(mesh(new THREE.BoxGeometry(WT, wh + deckT, sd), m.wall, sx * (hx + WT / 2), wh / 2 - deckT / 2, -hz + sd / 2, true, true));
        bar(g, m.wallTrim, WT + 0.06, 0.05, sd + 0.03, sx * (hx + WT / 2), wh + 0.025, -hz + sd / 2, 0.004, true);
        bar(g, m.wallTrim, WT + 0.02, 0.12, sd, sx * (hx + WT / 2), 0.06, -hz + sd / 2, 0.002, false);
        // edge texture fades along local v; orient so the dark side touches the wall
        const ag = new THREE.PlaneGeometry(D, 0.5);
        ag.rotateX(-Math.PI / 2);
        const agm = new THREE.Mesh(ag, m.edge);
        agm.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
        agm.position.set(sx * (hx - 0.25), 0.002, 0);
        agm.renderOrder = 1;
        g.add(agm);
      }
    }
  }

  // ---- posts
  const postX = [-hx + POST / 2, ...xb.slice(1, -1), hx - POST / 2];
  const postZ = [-hz + POST / 2, ...zb.slice(1, -1), hz - POST / 2];
  postX.forEach((x, ix) => {
    postZ.forEach((z, iz) => {
      const edgeX = ix === 0 || ix === postX.length - 1;
      const back = iz === 0;
      const interiorX = !edgeX;
      const interiorZ = iz > 0 && iz < postZ.length - 1;
      if (s.mounting === 'wall' && back) return;
      if (s.mounting === 'between-walls' && (back || edgeX)) return;
      // freestanding: every grid point; others: interior points only where they carry a beam
      if (interiorX && interiorZ && nx === 1 && nz === 1) return;
      const p = bar(g, m.frame, POST, H, POST, x, H / 2, z, 0.008);
      p.name = 'post';
      // base plate + contact shadow
      bar(g, m.frame, POST + 0.05, 0.012, POST + 0.05, x, 0.006, z, 0.003, false);
      blob(g, m.blob, 0.55, 0.55, x, z, 0.002, 0.55);
    });
  });

  // ---- perimeter and module beams
  const beamY = H + BEAM_H / 2;
  // along x (front, back, intermediate)
  zb.forEach((z, i) => {
    const edge = i === 0 || i === zb.length - 1;
    const zz = i === 0 ? -hz + BEAM_W / 2 : i === zb.length - 1 ? hz - BEAM_W / 2 : z;
    bar(g, m.frame, W, BEAM_H, edge ? BEAM_W : 0.11, 0, beamY, zz, 0.008);
    // gutter lip on the inside of perimeter beams
    if (edge) bar(g, m.frame, W - 2 * BEAM_W, 0.025, 0.02, 0, top - 0.035, zz + (i === 0 ? 1 : -1) * (BEAM_W / 2 + 0.01), 0.003);
  });
  // along z (sides, intermediate)
  xb.forEach((x, i) => {
    const edge = i === 0 || i === xb.length - 1;
    const xx = i === 0 ? -hx + BEAM_W / 2 : i === xb.length - 1 ? hx - BEAM_W / 2 : x;
    bar(g, m.frame, edge ? BEAM_W : 0.11, BEAM_H, D - 2 * BEAM_W, xx, beamY, 0, 0.008);
    if (edge) bar(g, m.frame, 0.02, 0.025, D - 2 * BEAM_W, xx + (i === 0 ? 1 : -1) * (BEAM_W / 2 + 0.01), top - 0.035, 0, 0.003);
  });
  // wall bracket plates
  if (s.mounting === 'wall') {
    for (const x of postX) bar(g, m.frame, 0.2, 0.36, 0.012, x, beamY, -hz - 0.002, 0.003);
  }

  // inner opening of each module (between beam faces)
  const cells: Rect[] = [];
  for (let ix = 0; ix < nx; ix++)
    for (let iz = 0; iz < nz; iz++) {
      const ax = ix === 0 ? -hx + BEAM_W : xb[ix] + 0.055;
      const bx = ix === nx - 1 ? hx - BEAM_W : xb[ix + 1] - 0.055;
      const az = iz === 0 ? -hz + BEAM_W : zb[iz] + 0.055;
      const bz = iz === nz - 1 ? hz - BEAM_W : zb[iz + 1] - 0.055;
      cells.push({ x0: ax, x1: bx, z0: az, z1: bz });
      lightPoints.push(new THREE.Vector3((ax + bx) / 2, H - 0.25, (az + bz) / 2));
    }

  // ---- roof
  let lamellas: LamellaRig | null = null;
  let roofTop = top;
  if (s.roof === 'lamellas') lamellas = buildLamellas(g, m, cells, top - BEAM_H * 0.42);
  else if (s.roof === 'pvc' || s.roof === 'curved') roofTop = buildFabric(g, m, cells, top, s.roof === 'curved');
  else if (s.roof === 'glass') roofTop = buildGlass(g, m, cells, top);
  else roofTop = buildThermo(g, m, cells, top);

  // ---- extras
  const leds = new THREE.Group();
  leds.name = 'leds';
  for (const c of cells) {
    const y = H + 0.06;
    const t = 0.026;
    const inset = 0.014;
    bar(leds, m.led, c.x1 - c.x0, t, t, (c.x0 + c.x1) / 2, y, c.z0 + inset, 0.002, false);
    bar(leds, m.led, c.x1 - c.x0, t, t, (c.x0 + c.x1) / 2, y, c.z1 - inset, 0.002, false);
    bar(leds, m.led, t, t, c.z1 - c.z0, c.x0 + inset, y, (c.z0 + c.z1) / 2, 0.002, false);
    bar(leds, m.led, t, t, c.z1 - c.z0, c.x1 - inset, y, (c.z0 + c.z1) / 2, 0.002, false);
  }
  g.add(leds);

  if (s.heaters) {
    const n = Math.min(4, Math.max(1, Math.round(W / 3)));
    for (let i = 0; i < n; i++) {
      const x = -hx + (W * (i + 0.5)) / n;
      const z = hz - BEAM_W - 0.09;
      bar(g, m.dark, 0.9, 0.06, 0.12, x, H - 0.06, z, 0.008);
      bar(g, m.heater, 0.82, 0.01, 0.07, x, H - 0.093, z, 0.002, false);
      bar(g, m.dark, 0.04, 0.05, 0.04, x - 0.3, H - 0.005, z, 0.004, false);
      bar(g, m.dark, 0.04, 0.05, 0.04, x + 0.3, H - 0.005, z, 0.004, false);
    }
  }
  if (s.sound) {
    for (const x of [-hx + BEAM_W + 0.16, hx - BEAM_W - 0.16]) {
      const z = -hz + BEAM_W + 0.1;
      bar(g, m.dark, 0.16, 0.24, 0.12, x, H - 0.13, z, 0.012);
    }
  }

  // vertical sides: which faces are open
  const open = {
    front: true,
    left: s.mounting !== 'between-walls',
    right: s.mounting !== 'between-walls',
    back: s.mounting === 'freestanding',
  };
  if (s.glazing) {
    if (open.left) buildGlazing(g, m, 'left', W, D, H), (open.left = false);
    else buildGlazing(g, m, 'front', W, D, H), (open.front = false);
  }
  if (s.zip) {
    if (open.front) buildZip(g, m, 'front', W, D, H, 0.22, postX);
    if (open.left) buildZip(g, m, 'left', W, D, H, 0.78, postZ);
    if (open.back) buildZip(g, m, 'back', W, D, H, 0.5, postX);
    if (open.right) buildZip(g, m, 'right', W, D, H, 0.12, postZ);
  }

  // ---- lounge set and person
  const furn = buildFurniture(m, W, D, H, s.mounting);
  g.add(furn);
  let personBox: THREE.Box3 | null = null;
  let personCard: THREE.Mesh | null = null;
  if (opts.person) {
    const { group: p, card } = buildPerson(m);
    personCard = card;
    // beside the front corner post, just outside the roof, turned towards the lounge
    const px = sideWalls ? hx - Math.min(0.7, W * 0.2) : hx + 0.55;
    const pz = sideWalls ? hz + 0.35 : hz - Math.min(0.6, D * 0.25);
    p.position.set(px, 0, pz);
    g.add(p);
    blob(g, m.blob, 0.7, 0.55, px, pz, 0.004, 0.6);
    personBox = new THREE.Box3(new THREE.Vector3(px - 0.3, 0, pz - 0.3), new THREE.Vector3(px + 0.3, 1.78, pz + 0.3));
  }

  const frame = new THREE.Box3(new THREE.Vector3(-hx, 0, -hz), new THREE.Vector3(hx, Math.max(roofTop, top), hz));
  if (personBox) frame.union(personBox);
  const shadow = new THREE.Box3(new THREE.Vector3(dx0 - 0.5, -0.1, dz0 - 0.5), new THREE.Vector3(dx1 + 0.5, Math.max(roofTop, top) + 0.4, dz1 + 0.5));
  return {
    group: g,
    lamellas,
    lightPoints,
    roof: { x0: -hx - 0.05, x1: hx + 0.05, z0: -hz - 0.05, z1: hz + 0.08 },
    frame,
    shadow,
    person: personCard,
    wallZ,
    sideWalls,
  };
}

// ------------------------------------------------------------------------------------------- roofs
function buildLamellas(g: THREE.Group, m: Mats, cells: Rect[], y: number): LamellaRig {
  const L = cells[0].x1 - cells[0].x0 - 0.01;
  type Item = { x: number; z: number; stack: number };
  const items: Item[] = [];
  for (const c of cells) {
    const depth = c.z1 - c.z0;
    const n = Math.max(1, Math.floor((depth - 0.02) / PITCH));
    const used = n * PITCH;
    const start = c.z0 + (depth - used) / 2 + PITCH / 2;
    for (let i = 0; i < n; i++) items.push({ x: (c.x0 + c.x1) / 2, z: start + i * PITCH, stack: c.z0 + 0.04 + i * STACK });
    // end caps / side rails the lamellas pivot in
    bar(g, m.frame, 0.03, 0.06, depth, c.x0 + 0.015, y, (c.z0 + c.z1) / 2, 0.004, false);
    bar(g, m.frame, 0.03, 0.06, depth, c.x1 - 0.015, y, (c.z0 + c.z1) / 2, 0.004, false);
  }
  const geo = lamellaGeometry(L);
  const im = new THREE.InstancedMesh(geo, m.lamella, items.length);
  im.castShadow = true;
  im.receiveShadow = true;
  im.name = 'lamellas';
  g.add(im);
  const q = new THREE.Quaternion();
  const ax = new THREE.Vector3(1, 0, 0);
  const p = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  const mat = new THREE.Matrix4();
  const update = (angle: number, retract: number) => {
    // Infinity: turn to 90° first, then slide to the back end
    const turn = Math.min(1, retract / 0.3);
    const slide = Math.max(0, (retract - 0.3) / 0.7);
    const sm = slide * slide * (3 - 2 * slide);
    const a = THREE.MathUtils.degToRad(angle + (90 - angle) * turn);
    q.setFromAxisAngle(ax, a);
    items.forEach((it, i) => {
      p.set(it.x, y, it.z + (it.stack - it.z) * sm);
      mat.compose(p, q, one);
      im.setMatrixAt(i, mat);
    });
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
  };
  update(0, 0);
  return { mesh: im, update };
}

/** Retractable PVC (flat, gently sloped) or curved fabric roof; returns the highest point */
function buildFabric(g: THREE.Group, m: Mats, cells: Rect[], top: number, curved: boolean): number {
  let maxY = top;
  for (const c of cells) {
    const w = c.x1 - c.x0;
    const d = c.z1 - c.z0;
    const rise = curved ? Math.min(0.38, 0.07 * d + 0.06) : 0;
    const yBack = curved ? top - 0.02 : top - 0.015;
    const yFront = curved ? top - 0.02 : top - BEAM_H + 0.05;
    const yAt = (t: number) => yBack + (yFront - yBack) * t + rise * Math.sin(Math.PI * t);
    const bays = Math.max(2, Math.round(d / 0.5));
    const seg = bays * 8;
    const geo = new THREE.PlaneGeometry(w, d, 1, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const t = (pos.getZ(i) + d / 2) / d;
      const f = (t * bays) % 1;
      const sag = 0.035 * Math.sin(Math.PI * f) ** 2;
      pos.setY(i, yAt(t) - sag);
    }
    geo.computeVertexNormals();
    const o = mesh(geo, m.fabric, (c.x0 + c.x1) / 2, 0, (c.z0 + c.z1) / 2);
    g.add(o);
    // rods between bays
    for (let k = 0; k <= bays; k++) {
      const t = k / bays;
      bar(g, m.frame, w, 0.03, 0.035, (c.x0 + c.x1) / 2, yAt(t) - 0.005, c.z0 + d * t, 0.006);
    }
    if (curved) {
      // arched bows along the sides
      for (const x of [c.x0 + 0.03, c.x1 - 0.03]) {
        const pts = Array.from({ length: 25 }, (_, i) => new THREE.Vector3(x, yAt(i / 24) - 0.01, c.z0 + (d * i) / 24));
        const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.03, 8, false);
        g.add(mesh(tube, m.frame));
      }
    }
    maxY = Math.max(maxY, yBack, yAt(0.5));
  }
  return maxY;
}

function buildGlass(g: THREE.Group, m: Mats, cells: Rect[], top: number): number {
  for (const c of cells) {
    const w = c.x1 - c.x0;
    const d = c.z1 - c.z0;
    const yb = top - 0.03;
    const yf = top - BEAM_H + 0.07;
    const slope = Math.atan2(yb - yf, d);
    const len = Math.hypot(d, yb - yf);
    const n = Math.max(1, Math.round(w / 1.0));
    const cy = (yb + yf) / 2;
    const cz = (c.z0 + c.z1) / 2;
    for (let k = 0; k <= n; k++) {
      const x = c.x0 + (w * k) / n;
      const b = bar(g, m.frame, 0.05, 0.075, len, x, cy, cz, 0.005);
      b.rotation.x = slope;
    }
    for (let k = 0; k < n; k++) {
      const x = c.x0 + (w * (k + 0.5)) / n;
      const p = mesh(new THREE.BoxGeometry(w / n - 0.05, 0.012, len - 0.02), m.glass, x, cy + 0.04, cz, false, false);
      p.rotation.x = slope;
      p.renderOrder = 2;
      g.add(p);
    }
  }
  return top;
}

function buildThermo(g: THREE.Group, m: Mats, cells: Rect[], top: number): number {
  for (const c of cells) {
    const w = c.x1 - c.x0;
    const d = c.z1 - c.z0;
    const yb = top - 0.01;
    const yf = top - BEAM_H + 0.08;
    const slope = Math.atan2(yb - yf, d);
    const len = Math.hypot(d, yb - yf);
    const n = Math.max(1, Math.round(w / 1.0));
    const cz = (c.z0 + c.z1) / 2;
    const cy = (yb + yf) / 2 - 0.04;
    const pw = w / n;
    for (let k = 0; k < n; k++) {
      const x = c.x0 + pw * (k + 0.5);
      const mats = [m.frame, m.frame, m.frame, m.panelUnder, m.frame, m.frame];
      const p = mesh(new THREE.BoxGeometry(pw - 0.006, 0.08, len), mats, x, cy, cz);
      p.rotation.x = slope;
      g.add(p);
      // standing seam on top
      const seam = bar(g, m.frame, 0.02, 0.03, len, c.x0 + pw * k, cy + 0.05, cz, 0.004);
      seam.rotation.x = slope;
    }
  }
  return top;
}

// ------------------------------------------------------------------------------------------- sides
type Side = 'front' | 'back' | 'left' | 'right';
/** Position along a side: returns world x/z for (u along side, centred) and the side's length */
function sideFrame(side: Side, W: number, D: number) {
  const hx = W / 2;
  const hz = D / 2;
  const inset = POST / 2;
  switch (side) {
    case 'front':
      return { len: W, at: (u: number) => [u, hz - inset] as const, rotY: 0 };
    case 'back':
      return { len: W, at: (u: number) => [u, -hz + inset] as const, rotY: 0 };
    case 'left':
      return { len: D, at: (u: number) => [-hx + inset, u] as const, rotY: Math.PI / 2 };
    default:
      return { len: D, at: (u: number) => [hx - inset, u] as const, rotY: Math.PI / 2 };
  }
}

function buildZip(g: THREE.Group, m: Mats, side: Side, W: number, D: number, H: number, drop: number, posts: number[]) {
  const f = sideFrame(side, W, D);
  // bays between posts (or the whole side when there are only two)
  const along = side === 'front' || side === 'back' ? posts : posts;
  const edges = [-f.len / 2, ...along.slice(1, -1), f.len / 2];
  for (let i = 0; i < edges.length - 1; i++) {
    const a = edges[i] + (i === 0 ? POST : 0.06);
    const b = edges[i + 1] - (i === edges.length - 2 ? POST : 0.06);
    const w = b - a;
    if (w < 0.3) continue;
    const u = (a + b) / 2;
    const [x, z] = f.at(u);
    const hgt = (H - 0.14) * drop;
    const grp = new THREE.Group();
    grp.position.set(x, 0, z);
    grp.rotation.y = f.rotY;
    // cassette under the beam
    bar(grp, m.frame, w + 0.04, 0.12, 0.12, 0, H - 0.06, 0, 0.01);
    // side guides
    bar(grp, m.frame, 0.035, H - 0.12, 0.05, -w / 2 - 0.02, (H - 0.12) / 2, 0, 0.004);
    bar(grp, m.frame, 0.035, H - 0.12, 0.05, w / 2 + 0.02, (H - 0.12) / 2, 0, 0.004);
    if (hgt > 0.05) {
      grp.add(mesh(new THREE.PlaneGeometry(w, hgt), m.screen, 0, H - 0.12 - hgt / 2, 0, true, false));
      bar(grp, m.frame, w, 0.04, 0.03, 0, H - 0.12 - hgt, 0, 0.004);
    }
    g.add(grp);
  }
}

function buildGlazing(g: THREE.Group, m: Mats, side: Side, W: number, D: number, H: number) {
  const f = sideFrame(side, W, D);
  const len = f.len - 2 * POST;
  const n = Math.max(2, Math.round(len / 1.0));
  const pw = len / n;
  const grp = new THREE.Group();
  const [x, z] = f.at(0);
  grp.position.set(x, 0, z);
  grp.rotation.y = f.rotY;
  // top and bottom tracks
  bar(grp, m.frame, len, 0.05, 0.1, 0, 0.025, 0, 0.004, false);
  bar(grp, m.frame, len, 0.06, 0.1, 0, H - 0.03, 0, 0.004);
  for (let k = 0; k < n; k++) {
    const u = -len / 2 + pw * (k + 0.5);
    const zz = (k % 2 ? 1 : -1) * 0.022;
    bar(grp, m.frame, 0.035, H - 0.1, 0.03, u - pw / 2 + 0.018, H / 2, zz, 0.003);
    const glass = mesh(new THREE.PlaneGeometry(pw - 0.03, H - 0.12), m.glass, u, H / 2, zz, false, false);
    glass.renderOrder = 2;
    grp.add(glass);
  }
  bar(grp, m.frame, 0.035, H - 0.1, 0.03, len / 2 - 0.018, H / 2, 0.022, 0.003);
  g.add(grp);
}

// ------------------------------------------------------------------------------------------- lounge set
function sofa(m: Mats, seats: number): THREE.Group {
  const g = new THREE.Group();
  const seatW = 0.78;
  const L = seats * seatW + 0.3;
  const D = 0.9;
  // low frame in timber
  bar(g, m.wood, L, 0.14, D, 0, 0.13, 0, 0.02);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bar(g, m.wood, 0.06, 0.06, 0.06, sx * (L / 2 - 0.08), 0.03, sz * (D / 2 - 0.08), 0.01, false);
  // arms + back
  bar(g, m.cushion, 0.15, 0.36, D, -L / 2 + 0.075, 0.38, 0, 0.05);
  bar(g, m.cushion, 0.15, 0.36, D, L / 2 - 0.075, 0.38, 0, 0.05);
  bar(g, m.cushion, L - 0.3, 0.46, 0.18, 0, 0.43, -D / 2 + 0.09, 0.06);
  for (let i = 0; i < seats; i++) {
    const x = -L / 2 + 0.15 + seatW * (i + 0.5);
    bar(g, m.cushion, seatW - 0.015, 0.16, D - 0.2, x, 0.28, 0.08, 0.06);
    const back = bar(g, m.cushionAlt, seatW - 0.06, 0.4, 0.14, x, 0.56, -D / 2 + 0.24, 0.06);
    back.rotation.x = -0.18;
  }
  return g;
}

function lounger(m: Mats): THREE.Group {
  const g = new THREE.Group();
  bar(g, m.wood, 0.78, 0.12, 0.8, 0, 0.12, 0, 0.02);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bar(g, m.wood, 0.05, 0.06, 0.05, sx * 0.31, 0.03, sz * 0.32, 0.01, false);
  bar(g, m.cushion, 0.13, 0.32, 0.8, -0.325, 0.34, 0, 0.05);
  bar(g, m.cushion, 0.13, 0.32, 0.8, 0.325, 0.34, 0, 0.05);
  bar(g, m.cushion, 0.52, 0.15, 0.66, 0, 0.255, 0.06, 0.06);
  const back = bar(g, m.cushion, 0.52, 0.42, 0.15, 0, 0.47, -0.32, 0.06);
  back.rotation.x = -0.15;
  return g;
}

function table(m: Mats, w: number, d: number): THREE.Group {
  const g = new THREE.Group();
  bar(g, m.stone, w, 0.05, d, 0, 0.36, 0, 0.012);
  bar(g, m.dark, w * 0.55, 0.3, d * 0.5, 0, 0.18, 0, 0.01);
  // a bowl for scale
  const bowl = mesh(new THREE.SphereGeometry(0.11, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), m.wood, w * 0.15, 0.495, 0);
  bowl.rotation.x = Math.PI;
  bowl.position.y = 0.385 + 0.11;
  g.add(bowl);
  return g;
}

function planter(m: Mats): THREE.Group {
  const g = new THREE.Group();
  // tall square planter with a clump of ornamental grass
  bar(g, m.pot, 0.5, 0.7, 0.5, 0, 0.35, 0, 0.01);
  const r = rng(9);
  const blades = 150;
  const pos: number[] = [];
  const seg = 5;
  for (let b = 0; b < blades; b++) {
    const a = r() * Math.PI * 2;
    const rr = Math.sqrt(r()) * 0.16;
    const x0 = Math.cos(a) * rr;
    const z0 = Math.sin(a) * rr;
    const len = 0.55 + r() * 0.55;
    const lean = 0.25 + r() * 0.6 * (rr / 0.16 + 0.3);
    const w = 0.012 + r() * 0.01;
    const side = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(w);
    let prevL: THREE.Vector3 | null = null;
    let prevR: THREE.Vector3 | null = null;
    for (let k = 0; k <= seg; k++) {
      const t = k / seg;
      const out = Math.sin(t * lean * 1.4) * len * 0.55;
      const c = new THREE.Vector3(x0 + Math.cos(a) * out, 0.68 + Math.sin(t * Math.PI * 0.48) * len, z0 + Math.sin(a) * out);
      const tw = 1 - t * 0.9;
      const L = c.clone().addScaledVector(side, tw);
      const R = c.clone().addScaledVector(side, -tw);
      if (prevL && prevR) pos.push(...prevL.toArray(), ...prevR.toArray(), ...L.toArray(), ...prevR.toArray(), ...R.toArray(), ...L.toArray());
      prevL = L;
      prevR = R;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  const grass = mesh(geo, m.plant);
  g.add(grass);
  return g;
}

function loungeSet(m: Mats, w: number, d: number): THREE.Group {
  const g = new THREE.Group();
  const seats = w >= 3.4 ? 3 : 2;
  const rugW = Math.min(w - 0.4, seats === 3 ? 3.0 : 2.4);
  const rugD = Math.min(d - 0.5, 2.1);
  const rug = mesh(new THREE.BoxGeometry(rugW, 0.012, rugD), m.rug, 0, 0.006, 0.05, false, true);
  g.add(rug);
  const s = sofa(m, seats);
  s.position.set(0, 0.012, -rugD / 2 + 0.38);
  g.add(s);
  addBlob(g, m, seats * 0.78 + 0.5, 1.15, 0, -rugD / 2 + 0.38);
  const t = table(m, 1.0, 0.6);
  t.position.set(0, 0.012, 0.15);
  g.add(t);
  addBlob(g, m, 1.15, 0.8, 0, 0.15);
  if (d >= 3) {
    for (const sx of [-1, 1]) {
      if (seats === 2 && sx < 0) continue;
      const c = lounger(m);
      c.position.set(sx * (rugW / 2 - 0.35), 0.012, rugD / 2 - 0.12);
      c.rotation.y = Math.PI + sx * 0.35;
      g.add(c);
      addBlob(g, m, 1.0, 1.0, sx * (rugW / 2 - 0.35), rugD / 2 - 0.12);
    }
  }
  return g;
}

function addBlob(g: THREE.Group, m: Mats, w: number, d: number, x: number, z: number) {
  blob(g, m.blob, w, d, x, z, 0.016, 0.75);
}

function buildFurniture(m: Mats, W: number, D: number, H: number, mounting: string): THREE.Group {
  const g = new THREE.Group();
  const iw = W - 2 * POST;
  const id = D - 2 * POST;
  if (iw >= 2.6 && id >= 2.3) {
    // as many lounge sets as fit comfortably, up to 6
    const cellW = 4.4;
    const cellD = 4.0;
    const cx = Math.max(1, Math.min(3, Math.floor(iw / cellW)));
    const cz = Math.max(1, Math.min(2, Math.floor(id / cellD)));
    const sw = Math.min(iw / cx, 4.2);
    const sd = Math.min(id / cz, 3.6);
    for (let i = 0; i < cx; i++)
      for (let k = 0; k < cz; k++) {
        const set = loungeSet(m, sw, sd);
        const x = cx === 1 ? -Math.min(0.5, (iw - sw) / 2) * 0.6 : -iw / 2 + (iw / cx) * (i + 0.5);
        const z = cz === 1 ? -D / 2 + POST + sd / 2 + (mounting === 'freestanding' ? (id - sd) * 0.25 : 0.1) : -id / 2 + (id / cz) * (k + 0.5);
        set.position.set(x, 0, z);
        g.add(set);
      }
  } else if (iw >= 1.4 && id >= 1.4) {
    const c = lounger(m);
    c.position.set(-0.15, 0, -0.1);
    c.rotation.y = 0.4;
    g.add(c);
    addBlob(g, m, 1.0, 1.0, -0.15, -0.1);
    const t = table(m, 0.5, 0.5);
    t.scale.setScalar(0.9);
    t.position.set(Math.min(0.55, iw / 2 - 0.35), 0, 0.2);
    g.add(t);
  }
  // planters outside the pergola, on the deck margin
  if (W >= 2 && H > 2) {
    const p = planter(m);
    p.position.set(-W / 2 - 0.4, 0, D / 2 + 0.25);
    if (mounting !== 'between-walls') {
      g.add(p);
      addBlob(g, m, 0.7, 0.7, -W / 2 - 0.4, D / 2 + 0.25);
    }
  }
  return g;
}

/**
 * Scale figure, 1.75 m: a flat silhouette like the cut-outs in architects' drawings. The engine keeps it turned
 * to the camera; an invisible solid body behind it casts the shadow, so the shadow stays put while the view turns.
 */
function buildPerson(m: Mats): { group: THREE.Group; card: THREE.Mesh } {
  const group = new THREE.Group();
  // right half of the outline from the neck down to the crotch, metres; `lean` moves the standing leg
  const half = (lean: number): [number, number][] => [
    [0.046, 1.545], [0.062, 1.505], [0.15, 1.47], [0.203, 1.43], [0.226, 1.35], [0.244, 1.2], [0.256, 1.06], [0.262, 0.9],
    [0.266, 0.8], [0.25, 0.735], [0.229, 0.76], [0.222, 0.88], [0.207, 1.05], [0.186, 1.2], [0.168, 1.285],
    [0.15, 1.16], [0.142, 1.06], [0.163, 0.93], [0.17 + lean * 0.2, 0.82], [0.155 + lean * 0.5, 0.62], [0.128 + lean * 0.7, 0.46],
    [0.128 + lean * 0.85, 0.33], [0.092 + lean, 0.1], [0.128 + lean * 1.15, 0.022], [0.1 + lean, 0], [0.04 + lean, 0.004],
    [0.043 + lean, 0.1], [0.04 + lean * 0.85, 0.32], [0.036 + lean * 0.7, 0.47], [0.012, 0.79],
  ];
  const right = half(0.05).map(([x, y]) => new THREE.Vector2(x, y));
  const left = half(0.004).map(([x, y]) => new THREE.Vector2(-x, y)).reverse();
  const shape = new THREE.Shape(new THREE.SplineCurve([...right, ...left]).getPoints(260));
  const head = new THREE.Shape();
  head.absellipse(0, 1.638, 0.08, 0.108, 0, Math.PI * 2, false, 0);
  const neck = new THREE.Shape([new THREE.Vector2(-0.046, 1.5), new THREE.Vector2(0.046, 1.5), new THREE.Vector2(0.044, 1.6), new THREE.Vector2(-0.044, 1.6)]);
  const card = mesh(new THREE.ShapeGeometry([shape, neck, head], 32), m.person, 0, 0, 0, false, false);
  const caster = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const body = mesh(new THREE.CapsuleGeometry(0.17, 1.12, 6, 16), caster, 0, 0.75, 0, true, false);
  body.scale.z = 0.6;
  const skull = mesh(new THREE.SphereGeometry(0.1, 16, 12), caster, 0, 1.64, 0, true, false);
  group.add(card, body, skull);
  return { group, card };
}
