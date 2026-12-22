import type { Item } from './axo.ts';

export interface Spec {
  build: () => Item[];
  /** Short description of what is drawn, used as the SVG's accessible name */
  label: { bg: string; en: string };
  /** Siblings with the same fit key share one scale and position (default: all siblings of a product) */
  fit?: string;
}
