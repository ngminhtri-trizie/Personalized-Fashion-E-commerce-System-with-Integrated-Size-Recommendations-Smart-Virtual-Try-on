import {
  captureVisit,
  renewVisit,
  type VisitContext,
} from "./visit";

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

    const eventKey = crypto.randomUUID();
    const pagePath = window.location.pathname;

    function send(context: VisitContext) {
      return fetch("/api/marketing/events", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "same-origin",
        keepalive: true,
        body: JSON.stringify({
          ...context,
          event_key: eventKey,
          event_name: eventName,
          page_path: pagePath,
          ...details,
        }),
      });
    }

    let response = await send(visit);

    if (response.status === 409) {
      const nextVisit = renewVisit(visit);

      if (!nextVisit) return false;

      response = await send(nextVisit);
    }

    if (!response.ok) return false;

    const result = await response.json();

    return result.ok === true && result.skipped !== true;
  } catch {
    return false;
  }
}