export const CATEGORY_COIN_COSTS: Readonly<Record<string, number>> = { sports: 20 };

export function categoryCoinCost(categoryId: string): number {
  return CATEGORY_COIN_COSTS[categoryId] ?? 0;
}
