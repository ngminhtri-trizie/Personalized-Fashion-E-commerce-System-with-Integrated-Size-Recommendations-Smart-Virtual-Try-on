export const maxCartLines = 20;
export const maxItemQuantity = 10;

export type CartSelection = { variantId: number; quantity: number };

export type CartLine = CartSelection & {
  name: string;
  slug: string;
  color: string;
  size: string;
  priceVnd: number;
  availableStock: number;
};

export type CartQuote = {
  lines: CartLine[];
  missingIds: number[];
  totalVnd: number;
};

export function validateSelections(value: unknown): CartSelection[] | null {
  if (!Array.isArray(value) || value.length > maxCartLines) return null;
  const selections: CartSelection[] = [];
  const ids = new Set<number>();

  for (const item of value) {
    if (!item || typeof item !== "object") return null;
    const { variantId, quantity } = item as CartSelection;
    if (!Number.isInteger(variantId) || variantId < 1 || variantId > 2147483647 ||
        !Number.isInteger(quantity) || quantity < 1 || quantity > maxItemQuantity ||
        ids.has(variantId)) return null;

    ids.add(variantId);
    selections.push({ variantId, quantity });
  }

  return selections;
}
