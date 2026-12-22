// Procedural textures (canvas 2D → three textures). No external images.
import * as THREE from 'three';

/** deterministic PRNG so the scene looks the same on every load */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!] as const;
}

function tex(c: HTMLCanvasElement, srgb = true, repeat = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/**
 * Pale timber deck: boards run along x. The texture covers BOARDS boards (across, v) × 1 tile length (along, u).
 * World mapping: 1 tile = DECK_TILE.u metres along, DECK_TILE.v metres across.
 */
export const DECK_TILE = { u: 4.8, v: 0.145 * 8 };
export function deckTextures() {
  const W = 2048;
  const H = 512;
  const boards = 8;
  const [c, g] = canvas(W, H);
  const [rc, rg] = canvas(W, H);
  const r = rng(7);
  const bh = H / boards;
  g.fillStyle = '#b8a487';
  g.fillRect(0, 0, W, H);
  rg.fillStyle = '#9a9a9a';
  rg.fillRect(0, 0, W, H);
  for (let i = 0; i < boards; i++) {
    const y = i * bh;
    // two board lengths per row, staggered joints
    const joint = (0.25 + r() * 0.5) * W;
    for (const [x0, x1] of [
      [0, joint],
      [joint, W],
    ]) {
      const l = 77 + r() * 4.5;
      const hue = 34 + r() * 4;
      g.fillStyle = `hsl(${hue} ${22 + r() * 6}% ${l}%)`;
      g.fillRect(x0, y, x1 - x0, bh);
      // grain
      for (let k = 0; k < 26; k++) {
        const gy = y + 2 + r() * (bh - 4);
        g.strokeStyle = `hsla(${hue - 4} 28% ${l - 10 - r() * 8}% / ${0.05 + r() * 0.08})`;
        g.lineWidth = 0.6 + r() * 1.4;
        g.beginPath();
        g.moveTo(x0, gy);
        const amp = 0.6 + r() * 2.2;
        const f = 0.002 + r() * 0.006;
        const ph = r() * 6;
        for (let x = x0; x <= x1; x += 24) g.lineTo(x, gy + Math.sin(x * f + ph) * amp);
        g.stroke();
      }
      // a few knots, small and soft
      if (r() < 0.35) {
        const kx = x0 + r() * (x1 - x0);
        const ky = y + bh * (0.3 + r() * 0.4);
        const grad = g.createRadialGradient(kx, ky, 0, kx, ky, 7);
        grad.addColorStop(0, 'rgba(110,80,50,.35)');
        grad.addColorStop(1, 'rgba(110,80,50,0)');
        g.fillStyle = grad;
        g.fillRect(kx - 10, ky - 10, 20, 20);
      }
      // joint
      g.fillStyle = 'rgba(60,45,30,.55)';
      g.fillRect(x1 - 1.5, y, 3, bh);
      rg.fillStyle = `rgb(${150 + r() * 40},0,0)`;
      rg.fillRect(x0, y + 3, x1 - x0, bh - 6);
    }
    // gap between boards
    g.fillStyle = 'rgba(48,36,26,.85)';
    g.fillRect(0, y, W, 3);
    rg.fillStyle = '#ffffff';
    rg.fillRect(0, y, W, 3);
  }
  // roughness texture uses the red channel only → convert to grey
  const rough = rg.getImageData(0, 0, W, H);
  for (let i = 0; i < rough.data.length; i += 4) {
    const v = rough.data[i];
    rough.data[i + 1] = rough.data[i + 2] = v;
  }
  rg.putImageData(rough, 0, 0);
  return { map: tex(c), roughnessMap: tex(rc, false) };
}

/** Pale stone / fine gravel ground beyond the deck */
export function groundTexture() {
  const S = 512;
  const [c, g] = canvas(S, S);
  const r = rng(11);
  g.fillStyle = '#c9c4ba';
  g.fillRect(0, 0, S, S);
  const img = g.getImageData(0, 0, S, S);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (r() - 0.5) * 26;
    img.data[i] += n;
    img.data[i + 1] += n;
    img.data[i + 2] += n * 0.9;
  }
  g.putImageData(img, 0, 0);
  // large stone slabs, very faint joints
  g.strokeStyle = 'rgba(90,84,74,.22)';
  g.lineWidth = 2;
  for (let k = 0; k <= 2; k++) {
    g.beginPath();
    g.moveTo(0, (k * S) / 2);
    g.lineTo(S, (k * S) / 2);
    g.moveTo((k * S) / 2, 0);
    g.lineTo((k * S) / 2, S);
    g.stroke();
  }
  return tex(c);
}

/** Soft round shadow for contact shadows under furniture and posts */
export function blobTexture() {
  const S = 128;
  const [c, g] = canvas(S, S);
  const grad = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  grad.addColorStop(0, 'rgba(0,0,0,1)');
  grad.addColorStop(0.45, 'rgba(0,0,0,.55)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  return tex(c, false, false);
}

/** Linear soft edge (for AO strips along walls and rug edges) */
export function edgeTexture() {
  const [c, g] = canvas(4, 128);
  const grad = g.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, 'rgba(0,0,0,1)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 128);
  return tex(c, false, false);
}

/** Woven fabric (rug / cushions / screens): subtle weave in grey, tinted by material colour */
export function weaveTexture(fine = 4, contrast = 0.12) {
  const S = 256;
  const [c, g] = canvas(S, S);
  const r = rng(3);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += fine) {
    for (let x = 0; x < S; x += fine) {
      const odd = ((x / fine) ^ (y / fine)) & 1;
      const v = 255 - (odd ? contrast * 255 : 0) - r() * contrast * 120;
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(x, y, fine, fine);
    }
  }
  return tex(c);
}

/** Vertical gradient for the backdrop (rendered as scene.background) */
export function gradientTexture(stops: [number, string][]) {
  const [c, g] = canvas(4, 512);
  const grad = g.createLinearGradient(0, 0, 0, 512);
  for (const [o, col] of stops) grad.addColorStop(o, col);
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 512);
  const t = tex(c, true, false);
  return t;
}
