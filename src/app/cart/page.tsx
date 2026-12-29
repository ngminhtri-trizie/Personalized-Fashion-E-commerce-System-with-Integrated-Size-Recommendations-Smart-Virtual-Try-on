import { Storefront } from "@/components/fashion-storefront";
import { CartCheckout } from "@/features/cart/cart-checkout";

export const metadata = { title: "Giỏ hàng | Fashion Fit" };

export default function CartPage() {
  return (
    <Storefront active="cart">
      <section className="ff-container ff-section ff-cart-page">
        <h1>Giỏ hàng</h1>
        <CartCheckout />
      </section>
    </Storefront>
  );
}
