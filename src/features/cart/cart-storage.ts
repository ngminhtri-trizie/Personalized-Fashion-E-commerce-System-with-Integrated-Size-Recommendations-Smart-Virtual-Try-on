import { maxCartLines, maxItemQuantity, validateSelections } from "./cart-types";
import type { CartSelection } from "./cart-types";

const cartKey = "fashion-fit-cart";

export function loadCart(): CartSelection[] {
  try {
    return validateSelections(JSON.parse(localStorage.getItem(cartKey) ?? "[]")) ?? [];
  } catch {
    return [];
  }
}

export function saveCart(items: CartSelection[]) {
  localStorage.setItem(cartKey, JSON.stringify(items));
}

export function addCartItem(variantId: number) {
  const items = loadCart();
  const existing = items.find((item) => item.variantId === variantId);

  if (existing) {
    if (existing.quantity >= maxItemQuantity) return false;
    existing.quantity += 1;
  } else {
    if (items.length >= maxCartLines) return false;
    items.push({ variantId, quantity: 1 });
  }

  saveCart(items);
  return true;
}
