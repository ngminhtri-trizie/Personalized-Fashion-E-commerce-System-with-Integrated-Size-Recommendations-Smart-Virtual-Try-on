import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/auth";

export async function proxy(request: NextRequest) {
  const session = await auth.api.getSession({
    headers: request.headers,
    query: {
      disableRefresh: true,
      disableCookieCache: true,
    },
  });

  if (session) {
    return NextResponse.next();
  }

  if (request.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json(
      { error: "Vui lòng đăng nhập." },
      { status: 401 },
    );
  }

  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = {
  matcher: [
    "/",
    "/products/:path*",
    "/cart/:path*",
    "/api/products/:path*",
    "/api/cart-quote",
    "/api/orders",
  ],
};