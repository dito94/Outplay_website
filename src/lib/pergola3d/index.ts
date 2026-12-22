// Lightweight entry for the 3D pergola: types, colour helpers and a lazy loader.
// Nothing here imports three.js; the engine (and three) arrive in a separate chunk via dynamic import().

export type Roof = 'lamellas' | 'pvc' | 'curved' | 'glass' | 'thermo';
export type Mounting = 'wall' | 'freestanding' | 'between-walls';
export type LightMode = 'day' | 'rain' | 'dusk';

export interface PergolaState {
  /** metres, along the façade (x) */
  width: number;
  /** metres, projection from the façade (z) */
  depth: number;
  /** metres, clear height */
  height: number;
  roof: Roof;
  /** lamella rotation 0–120° */
  angle: number;
  /** 0 = lamellas spread, 1 = stacked at the back end (Infinity) */
  retract: number;
  mounting: Mounting;
  /** frame colour, hex */
  colour: string;
  led: boolean;
  zip: boolean;
  glazing: boolean;
  heaters: boolean;
  sound: boolean;
  light: LightMode;
}

export interface PergolaOptions {
  state?: Partial<PergolaState>;
  /** 'showcase' = large demo; 'inquiry' = configurator preview (adds a person for scale) */
  view?: 'showcase' | 'inquiry';
  person?: boolean;
  /** called after the first frame is on screen */
  onReady?: () => void;
  /** WebGL context lost (show the fallback) / restored */
  onLost?: () => void;
  onRestored?: () => void;
}

export interface PergolaHandle {
  set(state: Partial<PergolaState>, opts?: { animate?: boolean }): void;
  /** rotate the view by a step (-1 left, 1 right) */
  rotate(dir: number): void;
  resize(): void;
  dispose(): void;
  readonly state: PergolaState;
}

export const DEFAULT_STATE: PergolaState = {
  width: 4.2,
  depth: 3.6,
  height: 2.6,
  roof: 'lamellas',
  angle: 60,
  retract: 0,
  mounting: 'wall',
  colour: '#383e42',
  led: false,
  zip: false,
  glazing: false,
  heaters: false,
  sound: false,
  light: 'day',
};

/** product id → roof drawn in the 3D view */
export const PRODUCT_ROOF: Record<string, Roof> = {
  balance: 'lamellas',
  infinity: 'lamellas',
  flat: 'pvc',
  curved: 'curved',
  'automatic-glass-roof': 'glass',
  'fixed-glass-roof': 'glass',
  'thermo-panel-roof': 'thermo',
};

/** RAL swatches offered in the inquiry form (approximate sRGB values for the preview) */
export const RAL_SWATCHES: { code: string; hex: string; name: { bg: string; en: string } }[] = [
  { code: '7016', hex: '#383e42', name: { bg: 'антрацит', en: 'anthracite grey' } },
  { code: '9005', hex: '#101114', name: { bg: 'черно', en: 'jet black' } },
  { code: '9016', hex: '#f1f0ea', name: { bg: 'бяло', en: 'traffic white' } },
  { code: '9006', hex: '#a5a5a3', name: { bg: 'бял алуминий', en: 'white aluminium' } },
  { code: '8017', hex: '#45322e', name: { bg: 'шоколадово кафяво', en: 'chocolate brown' } },
  { code: '7039', hex: '#6c6960', name: { bg: 'кварцово сиво', en: 'quartz grey' } },
];

/** Other common RAL codes, so a typed code still recolours the model */
const RAL_MORE: Record<string, string> = {
  '1013': '#e3d9c6', '1015': '#e6d2b5', '3004': '#6d1f23', '5011': '#1a2b3c', '6005': '#0f4336',
  '6009': '#27352a', '7001': '#8c969d', '7004': '#9ea0a1', '7006': '#766a5e', '7012': '#5d6970',
  '7015': '#51565c', '7021': '#2f3234', '7022': '#4b4d46', '7024': '#474a50', '7030': '#939388',
  '7035': '#c5c7c4', '7037': '#7a7b7a', '7040': '#9ca2a5', '7046': '#82898e', '7047': '#d0d0d0',
  '8014': '#4a3526', '8019': '#3d3635', '8022': '#1a1718', '9001': '#e9e0d2', '9002': '#d7d5cb',
  '9004': '#2e3032', '9007': '#8f8e8c', '9010': '#f1ece1', '9011': '#27292b', '9017': '#1e1e20',
  '9018': '#cfd3cd',
};

const WORDS: [RegExp, string][] = [
  [/антрацит|anthracite/i, '#383e42'],
  [/черн|black/i, '#16171a'],
  [/бял алуминий|white alu|сребр|silver|алуминий|alumin/i, '#a5a5a3'],
  [/бял|бяло|white/i, '#f1f0ea'],
  [/кафяв|brown|бронз|bronze/i, '#4a3a30'],
  [/сив|grey|gray/i, '#7a7b78'],
  [/беж|beige|cream|крем/i, '#ddd2bd'],
  [/зелен|green/i, '#27352a'],
];

/** Colour for the preview from free text ("RAL 7016", "антрацит", "#334455"), or null if unknown */
export function colourFromText(text: string): string | null {
  const s = text.trim();
  if (!s) return null;
  const hex = s.match(/#([0-9a-f]{6}|[0-9a-f]{3})\b/i);
  if (hex) return hex[0].length === 4 ? '#' + [...hex[1]].map((c) => c + c).join('') : hex[0].toLowerCase();
  const code = s.match(/(?:^|\D)([1-9]\d{3})(?!\d)/);
  if (code) {
    const sw = RAL_SWATCHES.find((x) => x.code === code[1]);
    if (sw) return sw.hex;
    if (RAL_MORE[code[1]]) return RAL_MORE[code[1]];
  }
  for (const [re, c] of WORDS) if (re.test(s)) return c;
  return null;
}

/** True when this browser can create a WebGL context */
export function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

export const prefersReducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Run cb once when el comes within `margin` of the viewport */
export function whenNear(el: Element, cb: () => void, margin = '600px'): void {
  if (typeof IntersectionObserver !== 'function') return void cb();
  const io = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        io.disconnect();
        cb();
      }
    },
    { rootMargin: margin },
  );
  io.observe(el);
}

/** Load the engine chunk (three.js included) and mount on canvas. Resolves null when WebGL or the chunk is unavailable. */
export async function mountPergola(canvas: HTMLCanvasElement, options: PergolaOptions): Promise<PergolaHandle | null> {
  if (!hasWebGL()) return null;
  try {
    const mod = await import('./engine');
    return mod.createPergola(canvas, options);
  } catch (e) {
    console.warn('[pergola3d] 3D view unavailable', e);
    return null;
  }
}
