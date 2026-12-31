import { captureVisit } from "./visit";

export type MarketingEventName =
  | "page_view"
  | "lookbook_product_click"
  | "product_view"
  | "size_recommendation_used"
  | "try_on_completed"
  | "add_to_cart"
  | "begin_checkout";

type EventDetails = {
  product_id?: number;
  variant_id?: number;
  product_slug?: string;
};

export async function trackEvent(
  eventName: MarketingEventName,
  details: EventDetails = {},
): Promise<boolean> {
  if (typeof window === "undefined") return false;

  try {
    const visit = captureVisit(window.location.search);

    if (!visit) return false;

    const response = await fetch("/api/marketing/events", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      credentials: "same-origin",
      keepalive: true,
      body: JSON.stringify({
        ...visit,
        event_key: crypto.randomUUID(),
        event_name: eventName,
        page_path: window.location.pathname,
        ...details,
      }),
    });

    if (!response.ok) return false;

    const result = await response.json();

    return result.ok === true && result.skipped !== true;
  } catch {
    return false;
  }
}