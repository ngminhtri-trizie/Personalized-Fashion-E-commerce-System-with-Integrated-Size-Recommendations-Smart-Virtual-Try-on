export async function analyticsAccess(headers: Headers) {
  if (!process.env.DATABASE_URL) return 503;
  try {
    const { auth } = await import("../auth");
    const session = await auth.api.getSession({
      headers,
      query: { disableCookieCache: true },
    });
    if (!session) return 401;
    return session.user.role === "admin" ? 200 : 403;
  } catch {
    return 503;
  }
}
