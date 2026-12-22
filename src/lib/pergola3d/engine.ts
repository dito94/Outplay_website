// Real-time pergola: renderer, light, camera, interaction. Renders on demand only.
import * as THREE from 'three';
import { buildScene, clearGeometryCache, type Built, type Mats } from './build';
import { DEFAULT_STATE, prefersReducedMotion, type LightMode, type PergolaHandle, type PergolaOptions, type PergolaState } from './index';
import { blobTexture, deckTextures, edgeTexture, groundTexture, weaveTexture } from './textures';

const STRUCTURAL: (keyof PergolaState)[] = ['width', 'depth', 'height', 'roof', 'mounting', 'zip', 'glazing', 'heaters', 'sound'];
const ORBIT_MAX = THREE.MathUtils.degToRad(38);
const ROTATE_STEP = THREE.MathUtils.degToRad(19);

interface Look {
  zenith: THREE.Color;
  horizon: THREE.Color;
  ground: THREE.Color;
  sunDir: THREE.Vector3;
  sunColor: THREE.Color;
  sun: number;
  env: number;
  exposure: number;
}

const LOOKS: Record<LightMode, Look> = {
  day: {
    zenith: new THREE.Color('#b4c3cf'),
    horizon: new THREE.Color('#dedbd5'),
    ground: new THREE.Color('#b9b3a8'),
    sunDir: new THREE.Vector3(-0.17, 0.88, 0.3).normalize(),
    sunColor: new THREE.Color('#fff1dc'),
    sun: 4.6,
    env: 0.5,
    exposure: 0.82,
  },
  rain: {
    zenith: new THREE.Color('#8f989e'),
    horizon: new THREE.Color('#c3c7c9'),
    ground: new THREE.Color('#8e8f8d'),
    sunDir: new THREE.Vector3(-0.3, 0.9, 0.3).normalize(),
    sunColor: new THREE.Color('#dce6ee'),
    sun: 0.45,
    env: 1.05,
    exposure: 1.05,
  },
  dusk: {
    zenith: new THREE.Color('#1d2a40'),
    horizon: new THREE.Color('#7d7e8c'),
    ground: new THREE.Color('#2c2d33'),
    sunDir: new THREE.Vector3(-0.86, 0.12, 0.5).normalize(),
    sunColor: new THREE.Color('#ffa77a'),
    sun: 0.22,
    env: 1.0,
    exposure: 0.95,
  },
};

const skyVert = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_Position = p.xyww;
  }`;
const skyFrag = /* glsl */ `
  uniform vec3 zenith; uniform vec3 horizon; uniform vec3 ground; uniform vec3 sunDir; uniform vec3 sunColor; uniform float sunGlow; uniform float groundMix;
  varying vec3 vDir;
  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;
    vec3 c = mix(horizon, zenith, pow(clamp(h, 0.0, 1.0), 0.55));
    c = mix(c, mix(horizon, ground, groundMix), smoothstep(0.0, -0.25, h) );
    float s = max(dot(d, sunDir), 0.0);
    c += sunColor * (pow(s, 900.0) * sunGlow * 40.0 + pow(s, 12.0) * sunGlow * 0.35);
    gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

const rainVert = /* glsl */ `
  attribute float seed; attribute float tip;
  uniform float time; uniform float top; uniform float len;
  varying float vA;
  void main() {
    vec3 p = position;
    float y = mod(seed * top - time * 7.5, top);
    p.y = y + tip * len;
    p.x += tip * len * 0.06;
    vA = (1.0 - tip * 0.85) * smoothstep(0.0, 0.6, y) * smoothstep(top, top - 1.5, y);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }`;
const rainFrag = /* glsl */ `
  uniform vec3 color; uniform float opacity; varying float vA;
  void main() { gl_FragColor = vec4(color, opacity * vA); }`;

export function createPergola(canvas: HTMLCanvasElement, options: PergolaOptions = {}): PergolaHandle {
  const state: PergolaState = { ...DEFAULT_STATE, ...(options.state || {}) };
  const view = options.view ?? 'showcase';
  const person = options.person ?? view === 'inquiry';

  // ------------------------------------------------------------------ renderer
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = true;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1.6, 0.1, 900);
  const pmrem = new THREE.PMREMGenerator(renderer);

  // ------------------------------------------------------------------ materials
  const deckT = deckTextures();
  const groundT = groundTexture();
  const blobT = blobTexture();
  const edgeT = edgeTexture();
  const weaveT = weaveTexture(3, 0.1);
  const textures = [deckT.map, deckT.roughnessMap, groundT, blobT, edgeT, weaveT];
  const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p);
  const mats: Mats = {
    frame: std({ color: state.colour, roughness: 0.48, metalness: 0.25 }),
    lamella: std({ color: state.colour, roughness: 0.42, metalness: 0.25 }),
    deck: std({ map: deckT.map, roughnessMap: deckT.roughnessMap, roughness: 0.85, metalness: 0, color: '#ffffff' }),
    deckEdge: std({ color: '#8f7b62', roughness: 0.8 }),
    ground: std({ map: groundT, color: '#ffffff', roughness: 0.95 }),
    wall: std({ color: '#ebe8e2', roughness: 0.92 }),
    wallTrim: std({ color: '#d9d5cd', roughness: 0.85 }),
    window: std({ color: '#3b4852', roughness: 0.04, metalness: 0.35, envMapIntensity: 2.4 }),
    glass: std({ color: '#d6e3e6', roughness: 0.04, metalness: 0.0, transparent: true, opacity: 0.2, depthWrite: false, envMapIntensity: 1.4, side: THREE.DoubleSide }),
    fabric: std({ color: '#efede7', roughness: 0.82, side: THREE.DoubleSide }),
    screen: std({ color: '#3c3e40', roughness: 0.9, transparent: true, opacity: 0.84, side: THREE.DoubleSide, map: weaveT }),
    panelUnder: std({ color: '#efeee9', roughness: 0.7 }),
    led: std({ color: '#fff6e8', emissive: '#ffcc88', emissiveIntensity: 0, roughness: 0.4 }),
    heater: std({ color: '#2a2524', emissive: '#ff6a2a', emissiveIntensity: 0, roughness: 0.5 }),
    dark: std({ color: '#2a2c2e', roughness: 0.55, metalness: 0.2 }),
    wood: std({ color: '#8b6d50', roughness: 0.62 }),
    cushion: std({ color: '#e3ddd1', roughness: 0.96, map: weaveT }),
    cushionAlt: std({ color: '#cfc5b3', roughness: 0.96, map: weaveT }),
    stone: std({ color: '#d8d3ca', roughness: 0.55 }),
    rug: std({ color: '#cbbfa9', roughness: 1, map: weaveT }),
    person: new THREE.MeshBasicMaterial({ color: '#4b4a45', side: THREE.DoubleSide }),
    plant: std({ color: '#9aa07e', roughness: 0.85, side: THREE.DoubleSide }),
    pot: std({ color: '#cfc9be', roughness: 0.75 }),
    blob: new THREE.MeshBasicMaterial({ alphaMap: blobT, transparent: true, opacity: 0.55, depthWrite: false, color: '#000000' }),
    edge: new THREE.MeshBasicMaterial({ alphaMap: edgeT, transparent: true, opacity: 0.18, depthWrite: false, color: '#000000' }),
  };
  const groundBase = mats.ground.color.clone();

  // ------------------------------------------------------------------ sky dome (backdrop) + environment
  const skyU = {
    zenith: { value: new THREE.Color() },
    horizon: { value: new THREE.Color() },
    ground: { value: new THREE.Color() },
    sunDir: { value: new THREE.Vector3() },
    sunColor: { value: new THREE.Color() },
    sunGlow: { value: 0 },
    groundMix: { value: 0 },
  };
  const skyMat = new THREE.ShaderMaterial({ uniforms: skyU, vertexShader: skyVert, fragmentShader: skyFrag, side: THREE.BackSide, depthWrite: false, fog: false });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 48, 24), skyMat);
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  scene.add(sky);
  scene.fog = new THREE.Fog(0xffffff, 30, 120);

  const envCache = new Map<LightMode, THREE.WebGLRenderTarget>();
  function envFor(mode: LightMode) {
    let rt = envCache.get(mode);
    if (rt) return rt.texture;
    const L = LOOKS[mode];
    const es = new THREE.Scene();
    const u = {
      zenith: { value: L.zenith.clone().multiplyScalar(mode === 'dusk' ? 1.4 : 1.0) },
      horizon: { value: L.horizon.clone() },
      ground: { value: L.ground.clone().multiplyScalar(0.7) },
      sunDir: { value: L.sunDir.clone() },
      sunColor: { value: L.sunColor.clone() },
      sunGlow: { value: mode === 'rain' ? 0.02 : 0.25 },
      groundMix: { value: 1 },
    };
    const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: skyVert, fragmentShader: skyFrag.replace('#include <tonemapping_fragment>', '').replace('#include <colorspace_fragment>', ''), side: THREE.BackSide });
    const sph = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), m);
    es.add(sph);
    rt = pmrem.fromScene(es, 0.02, 0.1, 50);
    envCache.set(mode, rt);
    sph.geometry.dispose();
    m.dispose();
    return rt.texture;
  }

  // ------------------------------------------------------------------ lights
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.00025;
  sun.shadow.normalBias = 0.018;
  sun.shadow.radius = 2.2;
  scene.add(sun, sun.target);
  // warm bounce from the sunlit deck onto the undersides of the roof and furniture
  const bounce = new THREE.HemisphereLight('#dfe6ec', '#c8ae8c', 0.5);
  scene.add(bounce);
  // LED strips (dusk): soft downward cones, so the warm light falls on the deck and not through the roof
  const ledLights: THREE.SpotLight[] = [];
  for (let i = 0; i < 4; i++) {
    const l = new THREE.SpotLight('#ffb56e', 0, 8, 1.25, 0.9, 1.4);
    l.castShadow = false;
    ledLights.push(l);
    scene.add(l, l.target);
  }

  // ------------------------------------------------------------------ rain
  const rainU = { time: { value: 0 }, top: { value: 9 }, len: { value: 0.24 }, color: { value: new THREE.Color('#eef3f7') }, opacity: { value: 0.6 } };
  const rainMat = new THREE.ShaderMaterial({ uniforms: rainU, vertexShader: rainVert, fragmentShader: rainFrag, transparent: true, depthWrite: false });
  let rain: THREE.LineSegments | null = null;

  function buildRain(b: Built) {
    if (rain) {
      scene.remove(rain);
      rain.geometry.dispose();
      rain = null;
    }
    const size = b.frame.getSize(new THREE.Vector3());
    const R = Math.max(size.x, size.z) / 2 + 3.5;
    const top = Math.max(7, size.y + 5);
    rainU.top.value = top;
    const count = Math.round(THREE.MathUtils.clamp(R * R * 40, 2500, 12000));
    const pos: number[] = [];
    const seed: number[] = [];
    const tip: number[] = [];
    const r = b.roof;
    let made = 0;
    let guard = 0;
    while (made < count && guard++ < count * 4) {
      const x = (Math.random() * 2 - 1) * R;
      const z = (Math.random() * 2 - 1) * R + 1.5;
      if (x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) continue;
      if (b.wallZ !== null && z < b.wallZ) continue;
      const s = Math.random();
      pos.push(x, 0, z, x, 0, z);
      seed.push(s, s);
      tip.push(0, 1);
      made++;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 1));
    g.setAttribute('tip', new THREE.Float32BufferAttribute(tip, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, top / 2, 0), R * 1.5 + top);
    rain = new THREE.LineSegments(g, rainMat);
    rain.renderOrder = 5;
    rain.visible = state.light === 'rain';
    scene.add(rain);
  }

  // ------------------------------------------------------------------ scene graph
  let built: Built | null = null;
  const target = new THREE.Vector3();
  let distance = 10;
  let baseAz = 0;
  let elev = 0.2;

  function disposeGroup(o: THREE.Object3D) {
    o.traverse((c) => {
      const mm = c as THREE.Mesh;
      mm.geometry?.dispose();
      // only per-object clones (blob decals with their own opacity) are disposed here
      const mat = mm.material as THREE.Material | THREE.Material[] | undefined;
      if (mat && !Array.isArray(mat) && !Object.values(mats).includes(mat as never) && mat !== rainMat) mat.dispose();
    });
  }

  function rebuild() {
    if (built) {
      scene.remove(built.group);
      disposeGroup(built.group);
      clearGeometryCache();
    }
    built = buildScene(state, mats, { person });
    scene.add(built.group);
    // shadow camera hugs the scene
    const sb = built.shadow;
    const c = sb.getCenter(new THREE.Vector3());
    const rad = sb.getSize(new THREE.Vector3()).length() / 2;
    const cam = sun.shadow.camera;
    cam.left = -rad;
    cam.right = rad;
    cam.top = rad;
    cam.bottom = -rad;
    cam.near = 0.5;
    cam.far = rad * 4 + 20;
    cam.updateProjectionMatrix();
    sun.target.position.copy(c);
    placeSun();
    // LED lights at the module centres (max 4, spread)
    const pts = built.lightPoints;
    ledLights.forEach((l, i) => {
      const p = pts.length ? pts[Math.min(pts.length - 1, Math.floor(((i + 0.5) * pts.length) / ledLights.length))] : null;
      l.visible = !!p && i < pts.length;
      if (p) {
        l.position.copy(p).setY(state.height + 0.05);
        l.target.position.copy(p).setY(0);
      }
      l.distance = Math.max(4, state.height * 2.4);
      l.angle = 1.2;
    });
    buildRain(built);
    applyAngle();
    applyLook();
    frameCamera();
  }

  function placeSun() {
    const L = LOOKS[state.light];
    const c = sun.target.position;
    const rad = sun.shadow.camera.right;
    sun.position.copy(c).addScaledVector(L.sunDir, rad * 2 + 10);
    sun.shadow.camera.far = rad * 4 + 20;
    sun.shadow.camera.updateProjectionMatrix();
  }

  // ------------------------------------------------------------------ look (light mode, colour)
  function applyColour() {
    const c = new THREE.Color(state.colour);
    mats.frame.color.copy(c);
    mats.lamella.color.copy(c);
    const hsl = { h: 0, s: 0, l: 0 };
    c.getHSL(hsl);
    // white aluminium / silver reads as metal; others as powder coat
    const metallic = hsl.s < 0.05 && hsl.l > 0.45 && hsl.l < 0.75;
    mats.frame.metalness = mats.lamella.metalness = metallic ? 0.7 : 0.22;
    mats.frame.roughness = metallic ? 0.36 : 0.5;
    mats.lamella.roughness = metallic ? 0.32 : 0.44;
  }

  function applyLook() {
    const L = LOOKS[state.light];
    skyU.zenith.value.copy(L.zenith);
    skyU.horizon.value.copy(L.horizon);
    skyU.ground.value.copy(L.ground);
    skyU.sunDir.value.copy(L.sunDir);
    skyU.sunColor.value.copy(L.sunColor);
    skyU.sunGlow.value = 0;
    (scene.fog as THREE.Fog).color.copy(L.horizon);
    scene.environment = envFor(state.light);
    scene.environmentIntensity = L.env;
    sun.color.copy(L.sunColor);
    sun.intensity = L.sun;
    sun.shadow.intensity = state.light === 'rain' ? 0.55 : 1;
    sun.shadow.radius = state.light === 'rain' ? 6 : 2.2;
    placeSun();
    renderer.toneMappingExposure = L.exposure;
    bounce.intensity = state.light === 'day' ? 0.55 : state.light === 'rain' ? 0.25 : 0.12;
    const ledOn = state.light === 'dusk' || (state.led && state.light !== 'day') ? 1 : state.led ? 0.25 : 0;
    mats.led.emissiveIntensity = ledOn ? (state.light === 'dusk' ? 6 : state.light === 'rain' ? 3 : 1.4) * ledOn : 0;
    mats.led.color.set(ledOn ? '#fff6e8' : '#cfcac2');
    ledLights.forEach((l) => (l.intensity = state.light === 'dusk' ? 9 * (state.width * state.depth > 25 ? 1.6 : 1) : state.light === 'rain' && state.led ? 1.6 : 0));
    mats.heater.emissiveIntensity = state.heaters && state.light !== 'day' ? 2.2 : 0;
    // wet ground outside the roof in the rain
    mats.ground.color.copy(groundBase).multiplyScalar(state.light === 'rain' ? 0.72 : state.light === 'dusk' ? 0.8 : 1);
    mats.ground.roughness = state.light === 'rain' ? 0.38 : 0.95;
    mats.deckEdge.roughness = state.light === 'rain' ? 0.4 : 0.8;
    if (rain) rain.visible = state.light === 'rain';
    applyAngle();
  }

  function applyAngle() {
    if (!built?.lamellas) return;
    const closed = state.light === 'rain';
    built.lamellas.update(closed ? 0 : anim.angle, closed ? 0 : anim.retract);
  }

  // ------------------------------------------------------------------ camera
  function defaultAz() {
    if (state.mounting === 'between-walls') return THREE.MathUtils.degToRad(14);
    if (state.mounting === 'freestanding') return THREE.MathUtils.degToRad(34);
    return THREE.MathUtils.degToRad(30);
  }

  function fit(az: number, el: number, tgt: THREE.Vector3, box: THREE.Box3, aspect: number) {
    const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const tanH = tanV * aspect;
    const c = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    const f = c.clone().negate();
    const r = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0)).normalize();
    const u = new THREE.Vector3().crossVectors(r, f);
    const pts: THREE.Vector3[] = [];
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) pts.push(new THREE.Vector3(x, y, z));
    const padH = aspect < 0.9 ? 0.96 : 0.93;
    const padV = aspect < 0.9 ? 0.86 : 0.9;
    let d = 1;
    for (let iter = 0; iter < 4; iter++) {
      d = 0.5;
      for (const p of pts) {
        const q = p.clone().sub(tgt);
        d = Math.max(d, Math.abs(q.dot(r)) / (tanH * padH) - q.dot(f), Math.abs(q.dot(u)) / (tanV * padV) - q.dot(f));
      }
      // centre the projected box
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const p of pts) {
        const q = p.clone().sub(tgt);
        const depth = q.dot(f) + d;
        const sx = q.dot(r) / depth / tanH;
        const sy = q.dot(u) / depth / tanV;
        x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
      }
      const mx = (x0 + x1) / 2;
      // a little more room above the roof than below the deck
      const my = (y0 + y1) / 2 + 0.02;
      tgt.addScaledVector(r, mx * d * tanH * 0.9).addScaledVector(u, my * d * tanV * 0.9);
    }
    return d;
  }

  function frameCamera() {
    if (!built) return;
    const aspect = Math.max(0.3, camera.aspect);
    const box = built.frame.clone();
    // deck margin in front so the floor reads
    box.max.z += Math.min(0.5, state.depth * 0.1);
    const size = box.getSize(new THREE.Vector3());
    const topY = size.y;
    baseAz = defaultAz();
    // eye a little below the roof for normal sizes; higher for very large footprints so the floor reads
    const span = Math.max(state.width, state.depth);
    // a raised three-quarter view: high enough to read the lamellas and low enough to look under the roof;
    // higher for large footprints so the floor and its light pattern still read
    const eyeWanted = Math.max(topY * 1.3, topY + 0.7, span * 0.34);
    let el = THREE.MathUtils.degToRad(8);
    let d = 10;
    const tgt = new THREE.Vector3();
    for (let i = 0; i < 4; i++) {
      tgt.copy(box.getCenter(new THREE.Vector3()));
      tgt.y = topY * 0.42;
      const dl = Math.max(fit(baseAz - ORBIT_MAX * 0.5, el, tgt.clone(), box, aspect), fit(baseAz + ORBIT_MAX * 0.5, el, tgt.clone(), box, aspect));
      d = fit(baseAz, el, tgt, box, aspect);
      d = d * 0.75 + dl * 0.25;
      el = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp((eyeWanted - tgt.y) / d, -0.2, 0.9)), THREE.MathUtils.degToRad(3), THREE.MathUtils.degToRad(48));
    }
    target.copy(tgt);
    distance = d;
    elev = el;
    const f = scene.fog as THREE.Fog;
    f.near = d * 1.4 + span * 0.5;
    f.far = d * 5 + span * 2;
    camera.near = Math.max(0.05, d * 0.02);
    camera.far = 1200;
    camera.updateProjectionMatrix();
    placeCamera();
  }

  function placeCamera() {
    const az = baseAz + orbit;
    camera.position.set(
      target.x + Math.sin(az) * Math.cos(elev) * distance,
      target.y + Math.sin(elev) * distance,
      target.z + Math.cos(az) * Math.cos(elev) * distance,
    );
    camera.lookAt(target);
    sky.position.copy(camera.position);
    const p = built?.person?.parent;
    if (p) p.children[0].rotation.y = Math.atan2(camera.position.x - p.position.x, camera.position.z - p.position.z);
  }

  // ------------------------------------------------------------------ animation + render loop
  const anim = { angle: state.angle, retract: state.retract };
  type Tween = { key: 'angle' | 'retract'; from: number; to: number; t0: number; dur: number };
  let tweens: Tween[] = [];
  let orbit = 0;
  let orbitVel = 0;
  let orbitTarget: number | null = null;
  let dragging = false;
  let visible = true;
  let raf = 0;
  let lost = false;
  let disposed = false;
  let readySent = false;
  let lastFrame = performance.now();
  const clock = { getDelta: () => { const n = performance.now(); const d = (n - lastFrame) / 1000; lastFrame = n; return d; } };
  const reduce = () => prefersReducedMotion();
  const ease = (t: number) => 1 - Math.pow(1 - t, 3.2);

  function busy() {
    return tweens.length > 0 || dragging || Math.abs(orbitVel) > 1e-4 || orbitTarget !== null || (state.light === 'rain' && !reduce());
  }
  function request() {
    if (raf || disposed || lost || !visible || document.hidden) return;
    raf = requestAnimationFrame(frame);
  }
  function frame(now: number) {
    raf = 0;
    const dt = Math.min(0.05, clock.getDelta());
    if (tweens.length) {
      tweens = tweens.filter((tw) => {
        const t = Math.min(1, (now - tw.t0) / tw.dur);
        anim[tw.key] = tw.from + (tw.to - tw.from) * ease(t);
        return t < 1;
      });
      applyAngle();
    }
    if (orbitTarget !== null) {
      const k = 1 - Math.pow(0.0009, dt);
      orbit += (orbitTarget - orbit) * k;
      if (Math.abs(orbitTarget - orbit) < 0.0008) {
        orbit = orbitTarget;
        orbitTarget = null;
      }
      placeCamera();
    } else if (!dragging && Math.abs(orbitVel) > 1e-4) {
      orbit = THREE.MathUtils.clamp(orbit + orbitVel * dt, -ORBIT_MAX, ORBIT_MAX);
      orbitVel *= Math.pow(0.02, dt);
      if (Math.abs(orbit) >= ORBIT_MAX) orbitVel = 0;
      placeCamera();
    }
    if (state.light === 'rain' && !reduce()) rainU.time.value += dt;
    render();
    if (busy()) request();
  }
  function render() {
    if (lost || disposed) return;
    renderer.render(scene, camera);
    if (!readySent) {
      readySent = true;
      options.onReady?.();
    }
  }

  // ------------------------------------------------------------------ size
  function resize() {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    frameCamera();
    request();
  }
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => resize()) : null;
  ro?.observe(canvas);
  if (!ro) addEventListener('resize', resize);

  const io =
    typeof IntersectionObserver === 'function'
      ? new IntersectionObserver((es) => {
          visible = es.some((e) => e.isIntersecting);
          if (visible) request();
        })
      : null;
  io?.observe(canvas);
  const onVis = () => {
    if (!document.hidden) {
      clock.getDelta();
      request();
    }
  };
  document.addEventListener('visibilitychange', onVis);

  // ------------------------------------------------------------------ drag to orbit (horizontal only)
  let lastX = 0;
  let lastT = 0;
  let pid = -1;
  let startX = 0;
  let startY = 0;
  let decided = false;
  const onDown = (e: PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    pid = e.pointerId;
    lastX = startX = e.clientX;
    startY = e.clientY;
    lastT = performance.now();
    decided = e.pointerType === 'mouse';
    dragging = decided;
    orbitTarget = null;
    orbitVel = 0;
    if (decided) {
      canvas.setPointerCapture(pid);
      canvas.style.cursor = 'grabbing';
    }
    request();
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerId !== pid) return;
    if (!decided) {
      const dx = Math.abs(e.clientX - startX);
      const dy = Math.abs(e.clientY - startY);
      if (dx < 6 && dy < 6) return;
      decided = true;
      // vertical intent: leave it to page scroll (touch-action: pan-y)
      if (dy > dx) {
        pid = -1;
        return;
      }
      dragging = true;
      try {
        canvas.setPointerCapture(pid);
      } catch {}
    }
    if (!dragging) return;
    const now = performance.now();
    const dx = e.clientX - lastX;
    const w = canvas.clientWidth || 600;
    const delta = (-dx / w) * 2.2;
    orbit = THREE.MathUtils.clamp(orbit + delta, -ORBIT_MAX, ORBIT_MAX);
    const dtm = Math.max(1, now - lastT) / 1000;
    orbitVel = orbitVel * 0.6 + (delta / dtm) * 0.4;
    lastX = e.clientX;
    lastT = now;
    placeCamera();
    request();
  };
  const onUp = (e: PointerEvent) => {
    if (e.pointerId !== pid) return;
    pid = -1;
    if (performance.now() - lastT > 90) orbitVel = 0;
    dragging = false;
    canvas.style.cursor = '';
    request();
  };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);

  // ------------------------------------------------------------------ context loss
  const onLost = (e: Event) => {
    e.preventDefault();
    lost = true;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    options.onLost?.();
  };
  const onRestored = () => {
    lost = false;
    envCache.clear();
    textures.forEach((t) => (t.needsUpdate = true));
    applyLook();
    options.onRestored?.();
    request();
  };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);

  // ------------------------------------------------------------------ public API
  function set(p: Partial<PergolaState>, opts: { animate?: boolean } = {}) {
    const prev = { ...state };
    const next: Partial<PergolaState> = {};
    for (const k of Object.keys(p) as (keyof PergolaState)[]) {
      const v = p[k];
      if (v === undefined || v === null || (typeof v === 'number' && !Number.isFinite(v))) continue;
      (next as Record<string, unknown>)[k] = v;
    }
    if (next.width !== undefined) next.width = THREE.MathUtils.clamp(next.width, 0.8, 40);
    if (next.depth !== undefined) next.depth = THREE.MathUtils.clamp(next.depth, 0.8, 30);
    if (next.height !== undefined) next.height = THREE.MathUtils.clamp(next.height, 1.6, 7);
    if (next.angle !== undefined) next.angle = THREE.MathUtils.clamp(next.angle, 0, 120);
    if (next.retract !== undefined) next.retract = THREE.MathUtils.clamp(next.retract, 0, 1);
    Object.assign(state, next);
    const structural = STRUCTURAL.some((k) => prev[k] !== state[k]);
    if (structural) rebuild();
    if (prev.colour !== state.colour) applyColour();
    if (prev.light !== state.light || prev.led !== state.led || prev.heaters !== state.heaters) applyLook();
    const animate = !!opts.animate && !reduce();
    const now = performance.now();
    for (const key of ['angle', 'retract'] as const) {
      if (prev[key] === state[key] && !tweens.some((t) => t.key === key)) continue;
      tweens = tweens.filter((t) => t.key !== key);
      if (animate) {
        const dist = key === 'angle' ? Math.abs(state.angle - anim.angle) / 120 : Math.abs(state.retract - anim.retract);
        tweens.push({ key, from: anim[key], to: state[key], t0: now, dur: 450 + 900 * Math.min(1, dist) + (key === 'retract' ? 500 : 0) });
      } else anim[key] = state[key];
    }
    applyAngle();
    if (animate) clock.getDelta();
    request();
  }

  function rotate(dir: number) {
    const base = orbitTarget ?? orbit;
    orbitVel = 0;
    const t = THREE.MathUtils.clamp(base + Math.sign(dir) * ROTATE_STEP, -ORBIT_MAX, ORBIT_MAX);
    if (reduce()) {
      orbit = t;
      orbitTarget = null;
      placeCamera();
    } else orbitTarget = t;
    request();
  }

  function dispose() {
    disposed = true;
    if (raf) cancelAnimationFrame(raf);
    ro?.disconnect();
    io?.disconnect();
    removeEventListener('resize', resize);
    document.removeEventListener('visibilitychange', onVis);
    canvas.removeEventListener('pointerdown', onDown);
    canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerup', onUp);
    canvas.removeEventListener('pointercancel', onUp);
    canvas.removeEventListener('webglcontextlost', onLost);
    canvas.removeEventListener('webglcontextrestored', onRestored);
    if (built) disposeGroup(built.group);
    clearGeometryCache();
    rain?.geometry.dispose();
    rainMat.dispose();
    sky.geometry.dispose();
    skyMat.dispose();
    Object.values(mats).forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
    envCache.forEach((rt) => rt.dispose());
    pmrem.dispose();
    renderer.dispose();
  }

  // ------------------------------------------------------------------ go
  applyColour();
  const rect = canvas.getBoundingClientRect();
  renderer.setSize(Math.max(1, Math.round(rect.width)), Math.max(1, Math.round(rect.height)), false);
  camera.aspect = Math.max(1, rect.width) / Math.max(1, rect.height);
  camera.updateProjectionMatrix();
  rebuild();
  // compile shaders off the main thread where the browser allows it, then draw the first frame
  renderer
    .compileAsync(scene, camera)
    .catch(() => undefined)
    .then(() => {
      if (disposed) return;
      render();
      if (view !== 'showcase') return;
      // warm up the other light modes when the browser is idle, so the first switch does not stall
      const idle = (cb: () => void) =>
        'requestIdleCallback' in window ? (window as Window).requestIdleCallback(cb, { timeout: 4000 }) : setTimeout(cb, 1500);
      idle(() => {
        if (disposed || lost) return;
        envFor('rain');
        envFor('dusk');
      });
    });

  return {
    set,
    rotate,
    resize,
    dispose,
    get state() {
      return { ...state };
    },
  };
}
