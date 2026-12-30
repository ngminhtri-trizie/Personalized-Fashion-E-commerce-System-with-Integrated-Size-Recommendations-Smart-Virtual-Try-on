export async function analyticsAccess(headers: Headers) {
  const source =
    process.env.ANALYTICS_DATA_SOURCE ??
    (process.env.DATABASE_URL ? "postgres" : "mock");
  if (source !== "demo" && source !== "mock" && source !== "postgres")
    return 503;
  if (!process.env.DATABASE_URL) {
    return source === "mock" && process.env.NODE_ENV === "development"
      ? "mock"
      : 503;
  }
  const { auth } = await import("../auth");
  const session = await auth.api.getSession({
    headers,
    query: { disableCookieCache: true },
  });
  if (!session) return 401;
  if (session.user.role !== "admin") return 403;
  return source;
}
