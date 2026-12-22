// Configuration drawings: one axonometric line drawing per product configuration, rendered to inline SVG
// at build time. `accord` and `harmonia` have no configurations; index 0 is a "how it moves" drawing.
import { fitFor, render } from './axo.ts';
import { glassSpecs } from './glass.ts';
import { pergolaSpecs } from './pergolas.ts';
import { shadeSpecs } from './shade.ts';
import type { Spec } from './types.ts';

const SPECS: Record<string, Spec[]> = { ...pergolaSpecs, ...glassSpecs, ...shadeSpecs };

export interface Drawing {
  /** SVG inner markup for a 400 × 300 viewBox */
  body: string;
  label: { bg: string; en: string };
}

const cache = new Map<string, Drawing[]>();

function renderProduct(product: string): Drawing[] {
  const hit = cache.get(product);
  if (hit) return hit;
  const specs = SPECS[product] ?? [];
  const scenes = specs.map((s) => s.build());
  const fits = new Map<string, ReturnType<typeof fitFor>>();
  const out = specs.map((s, i) => {
    const key = s.fit ?? 'main';
    if (!fits.has(key)) fits.set(key, fitFor(scenes.filter((_, j) => (specs[j].fit ?? 'main') === key)));
    return { body: render(scenes[i], fits.get(key)!), label: s.label };
  });
  cache.set(product, out);
  return out;
}

export function hasDrawing(product: string, index: number): boolean {
  return index >= 0 && index < (SPECS[product]?.length ?? 0);
}

export function renderDrawing(product: string, index: number): Drawing | null {
  return hasDrawing(product, index) ? renderProduct(product)[index] : null;
}

/** All products that have drawings, with their counts (for review pages). */
export function drawingCatalog(): { product: string; count: number }[] {
  return Object.entries(SPECS).map(([product, s]) => ({ product, count: s.length }));
}
