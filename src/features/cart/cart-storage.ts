import { validateSelections, type CartSelection } from "./cart-types";

async function requestCart(method: string, body?: object): Promise<CartSelection[]> {
  const response = await fetch("/api/cart", {
    method,
    credentials: "same-origin",
    cache: "no-store",
    ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(typeof result?.error === "string" ? result.error : "Không kết nối được giỏ hàng.");
  }
  const items = validateSelections(result?.items);
  if (!items) throw new Error("Dữ liệu giỏ hàng không hợp lệ.");
  return items;
}

export function loadCart() { return requestCart("GET"); }
export function addCartItem(variantId: number) { return requestCart("POST", { variantId }); }
export function updateCartItem(variantId: number, quantity: number) {
  return requestCart(quantity === 0 ? "DELETE" : "PATCH", { variantId, quantity });
}
