import type { AvatarLayer, AvatarLoadout } from './contracts.ts';

export interface AvatarItem {
  id: string;
  layer: AvatarLayer;
  owned: boolean;
  cost?: number;
}

export const AVATAR_CATALOG: readonly AvatarItem[] = [
  { id: 'frame_royal', layer: 'frame', owned: true },
  { id: 'frame_emerald', layer: 'frame', owned: true },
  { id: 'frame_gold', layer: 'frame', owned: false, cost: 300 },
  { id: 'hair_short', layer: 'hairStyle', owned: true },
  { id: 'hair_wavy', layer: 'hairStyle', owned: true },
  { id: 'hair_tall', layer: 'hairStyle', owned: false, cost: 200 },
  { id: 'hcolor_obsidian', layer: 'hairColor', owned: true },
  { id: 'hcolor_chestnut', layer: 'hairColor', owned: true },
  { id: 'hcolor_silver', layer: 'hairColor', owned: false, cost: 150 },
  { id: 'eye_espresso', layer: 'eyeColor', owned: true },
  { id: 'eye_cobalt', layer: 'eyeColor', owned: true },
  { id: 'mouth_smile', layer: 'mouth', owned: true },
  { id: 'mouth_calm', layer: 'mouth', owned: true },
  { id: 'mouth_excited', layer: 'mouth', owned: false, cost: 120 },
  { id: 'hat_none', layer: 'hat', owned: true },
  { id: 'hat_cap', layer: 'hat', owned: true },
  { id: 'hat_crown', layer: 'hat', owned: false, cost: 500 }
];

export const DEFAULT_LOADOUT: AvatarLoadout = {
  frame: 'frame_royal',
  hairStyle: 'hair_short',
  hairColor: 'hcolor_obsidian',
  eyeColor: 'eye_espresso',
  mouth: 'mouth_smile',
  hat: 'hat_none'
};

export function randomizeOwnedAvatar(random: () => number = Math.random, catalog: readonly AvatarItem[] = AVATAR_CATALOG): AvatarLoadout {
  const pick = (layer: AvatarLayer) => {
    const choices = catalog.filter((item) => item.layer === layer && item.owned);
    if (choices.length === 0) throw new Error(`No owned avatar items for ${layer}`);
    return choices[Math.min(Math.floor(random() * choices.length), choices.length - 1)].id;
  };
  return {
    frame: pick('frame'),
    hairStyle: pick('hairStyle'),
    hairColor: pick('hairColor'),
    eyeColor: pick('eyeColor'),
    mouth: pick('mouth'),
    hat: pick('hat')
  };
}

export function validateOwnedLoadout(loadout: AvatarLoadout, catalog: readonly AvatarItem[] = AVATAR_CATALOG):
  | { ok: true }
  | { ok: false; code: 'ITEM_LOCKED' | 'INVALID'; itemId: string } {
  for (const [layer, itemId] of Object.entries(loadout) as [AvatarLayer, string][]) {
    const item = catalog.find((candidate) => candidate.id === itemId && candidate.layer === layer);
    if (!item) return { ok: false, code: 'INVALID', itemId };
    if (!item.owned) return { ok: false, code: 'ITEM_LOCKED', itemId };
  }
  return { ok: true };
}
