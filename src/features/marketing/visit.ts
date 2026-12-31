export type VisitContext = {
  visit_id: string;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  started_at: string;
};

const STORAGE_KEY = "fashion_fit_visit";

export function getVisit(): VisitContext | null {
  if (typeof window === "undefined") return null;

  try {
    const stored = sessionStorage.getItem(STORAGE_KEY);

    if (!stored) return null;

    const visit = JSON.parse(stored) as VisitContext;

    return typeof visit.visit_id === "string" ? visit : null;
  } catch {
    return null;
  }
}

export function captureVisit(search: string): VisitContext | null {
  if (typeof window === "undefined") return null;

  const params = new URLSearchParams(search);

  const utm = {
    utm_source: params.get("utm_source")?.trim().slice(0, 120) || null,
    utm_medium: params.get("utm_medium")?.trim().slice(0, 120) || null,
    utm_campaign: params.get("utm_campaign")?.trim().slice(0, 120) || null,
  };

  const previous = getVisit();

  const hasUtm = Object.values(utm).some(Boolean);

  if (previous) {
    const sameCampaign =
      previous.utm_source === utm.utm_source &&
      previous.utm_medium === utm.utm_medium &&
      previous.utm_campaign === utm.utm_campaign;

    if (!hasUtm || sameCampaign) return previous;
  }

  const visit: VisitContext = {
    visit_id: crypto.randomUUID(),
    ...utm,
    started_at: new Date().toISOString(),
  };

  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(visit));
    return visit;
  } catch {
    return null;
  }
}
export function renewVisit(
  previous: VisitContext,
): VisitContext | null {
  if (typeof window === "undefined") return null;

  const current = getVisit();

  if (!current) return null;

  if (current.visit_id !== previous.visit_id) {
    const sameCampaign =
      current.utm_source === previous.utm_source &&
      current.utm_medium === previous.utm_medium &&
      current.utm_campaign === previous.utm_campaign;

    return sameCampaign ? current : null;
  }

  try {
    const next: VisitContext = {
      ...current,
      visit_id: crypto.randomUUID(),
      started_at: new Date().toISOString(),
    };

    sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(next),
    );

    return next;
  } catch {
    return null;
  }
}