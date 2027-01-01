"use client";

import { trackEvent } from "@/features/marketing/track-event";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { loadCart, updateCartItem } from "./cart-storage";
import type { CartQuote, CartSelection } from "./cart-types";
import { maxItemQuantity } from "./cart-types";

const currency = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });

export function CartCheckout() {
  const [items, setItems] = useState<CartSelection[] | null>(null);
  const [quote, setQuote] = useState<CartQuote | null>(null);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<{ orderId: number; orderCode: string; totalVnd: number } | null>(null);
  const [paying, setPaying] = useState(false);
  const [paymentMessage, setPaymentMessage] = useState("");
  const requestId = useRef("");
  const operation = useRef(false);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    let active = true;
    loadCart().then(next => { if (active) setItems(next); }).catch(error => {
      if (active) setMessage(error instanceof Error ? error.message : "Không tải được giỏ.");
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!items?.length) return;

    const controller = new AbortController();
    fetch("/api/cart-quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(items),
      signal: controller.signal,
    }).then(async (response) => {
      if (!response.ok) throw new Error();
      const nextQuote = await response.json();
      if (!controller.signal.aborted) setQuote(nextQuote);
    }).catch(() => {
      if (!controller.signal.aborted) setMessage("Không tải được giỏ. Hãy tải lại trang.");
    });

    return () => controller.abort();
  }, [items]);

  async function updateItem(variantId: number, quantity: number) {
    if (operation.current) return;
    operation.current = true;
    setUpdating(true);
    setMessage("");
    try {
      const next = await updateCartItem(variantId, quantity);
      setQuote(null);
      requestId.current = "";
      setItems(next);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không lưu được giỏ.");
    } finally {
      operation.current = false;
      setUpdating(false);
    }
  }

  async function submitOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!items?.length || !quote || operation.current) return;

    const data = new FormData(event.currentTarget);
    operation.current = true;
    setSubmitting(true);
    setMessage("");

    try {
      if (!requestId.current) {
        requestId.current = crypto.randomUUID();

        void trackEvent("begin_checkout");
      }
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestId: requestId.current,
          customerName: data.get("customerName"),
          customerEmail: data.get("customerEmail"),
          shippingAddress: data.get("shippingAddress"),
          expectedTotalVnd: quote.totalVnd,
          items,
        }),
      });

      const result = await response.json();
      if (!response.ok) {
        setMessage(result.error ?? "Chưa tạo được đơn.");
        if (response.status === 409) {
          requestId.current = "";
          setQuote(null);
          try {
            setItems(await loadCart());
          } catch {
            setMessage("Giỏ đã thay đổi. Vui lòng tải lại trang.");
          }
        }
        return;
      }

      setReceipt(result);
      setItems([]);
    } catch {
      setMessage("Chưa nhận được kết quả. Hãy thử gửi lại để kiểm tra đơn.");
    } finally {
      operation.current = false;
      setSubmitting(false);
    }
  }

  async function beginPayment() {
    if (!receipt || paying) return;
    setPaying(true);
    setPaymentMessage("");

    try {
      const response = await fetch("/api/payments/vnpay/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: receipt.orderId }),
      });
      const result = await response.json();
      if (!response.ok || typeof result.url !== "string") {
        setPaymentMessage(result.error ?? "Chưa mở được trang Sandbox.");
        return;
      }
      const url = new URL(result.url);
      if (url.origin !== "https://sandbox.vnpayment.vn") throw new Error();
      window.location.assign(url.toString());
    } catch {
      setPaymentMessage("Chưa mở được trang Sandbox.");
    } finally {
      setPaying(false);
    }
  }

  if (receipt) return (
    <div className="ff-order-panel">
      <h2>Đã tạo đơn {receipt.orderCode}</h2>
      <p>Tổng đơn {currency.format(receipt.totalVnd)}. Trạng thái chờ thanh toán.</p>
      <button type="button" className="ff-button" onClick={beginPayment} disabled={paying}>
        {paying ? "Đang mở Sandbox…" : "Thanh toán VNPAY Sandbox"}
      </button>
      <p role="status">{paymentMessage}</p>
      <Link className="ff-text-link" href="/products">Tiếp tục xem sản phẩm</Link>
    </div>
  );

  if (!items) return <p role="status">{message || "Đang tải giỏ hàng…"} {message && <Link href="/login">Đăng nhập</Link>}</p>;
  if (!items.length) return <p>Giỏ hàng đang trống. <Link className="ff-text-link" href="/products">Xem sản phẩm</Link></p>;

  const hasStock = quote && quote.missingIds.length === 0 &&
    quote.lines.every((line) => line.quantity <= line.availableStock);

  return (
    <div className="ff-checkout">
      <section aria-label="Sản phẩm trong giỏ">
        {!quote && !message && <p>Đang kiểm tra giá và tồn kho…</p>}
        {quote?.lines.map((line) => (
          <article key={line.variantId} className="ff-order-panel">
            <Link className="ff-text-link" href={`/products/${line.slug}`}>{line.name}</Link>
            <p>{line.color} · Size {line.size} · {currency.format(line.priceVnd)}</p>
            {line.availableStock < line.quantity && <p>Chỉ còn {line.availableStock} sản phẩm.</p>}
            <div className="ff-cart-quantity">
              <label>
                Số lượng
                <select value={line.quantity} disabled={submitting || updating}
                  onChange={(e) => updateItem(line.variantId, Number(e.target.value))}>
                  {Array.from({ length: maxItemQuantity }, (_, index) => index + 1)
                    .map((quantity) => <option key={quantity}>{quantity}</option>)}
                </select>
              </label>
              <button type="button" onClick={() => updateItem(line.variantId, 0)}
                disabled={submitting || updating}>Xóa</button>
            </div>
          </article>
        ))}
        {quote?.missingIds.map((id) => (
          <p key={id}>Sản phẩm không còn bán.{" "}
            <button type="button" onClick={() => updateItem(id, 0)} disabled={submitting || updating}>Xóa khỏi giỏ</button>
          </p>
        ))}
      </section>

      <form className="ff-order-panel ff-order-form" onSubmit={submitOrder}>
        <h2>Thông tin đặt hàng</h2>
        <label>Họ và tên <input name="customerName" autoComplete="name" required minLength={2} maxLength={100} /></label>
        <label>Email <input name="customerEmail" type="email" autoComplete="email" required maxLength={254} /></label>
        <label>Địa chỉ nhận hàng <textarea name="shippingAddress" autoComplete="street-address" required minLength={5} maxLength={350} /></label>
        {quote && <p><strong>Tổng tiền hàng {currency.format(quote.totalVnd)}</strong></p>}
        <button className="ff-button" type="submit" disabled={!hasStock || submitting || updating}>
          {submitting ? "Đang gửi đơn…" : "Tạo đơn chờ thanh toán"}
        </button>
        <p role="status">{message}</p>
      </form>
    </div>
  );
}
