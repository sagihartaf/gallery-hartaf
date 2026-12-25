export type SculptureStand = 'pedestal' | 'floor';

export type SculptureSpec = {
  model: string;
  heightCm: number;
  stand: SculptureStand;
};

export const sculptures: Record<string, SculptureSpec> = {
  'anodized-strip': {
    model: '/models/anodized-strip.glb',
    heightCm: 20,
    stand: 'pedestal',
  },
  'candle-stand-anodized': {
    model: '/models/candle-stand-anodized.glb',
    heightCm: 20,
    stand: 'pedestal',
  },
  'golden-leaf-oyster-pearl': {
    model: '/models/golden-leaf-oyster-pearl.glb',
    heightCm: 25,
    stand: 'pedestal',
  },
  'steel-stand-stool': {
    model: '/models/steel-stand-stool.glb',
    heightCm: 97,
    stand: 'floor',
  },
};

export function sculptureFor(id: string): SculptureSpec | null {
  return sculptures[id] ?? null;
}
