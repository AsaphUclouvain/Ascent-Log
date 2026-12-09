import { NextResponse, type NextRequest } from "next/server";

/**
 * Fast path: no session cookie at all means signed out, so send the visitor
 * to /login before any page renders. A stale cookie is caught client-side by
 * AuthProvider (the API answers 401). The API itself enforces auth either way.
 */
const COOKIE = process.env.SESSION_COOKIE_NAME || "ascent_session";
const PUBLIC = ["/login", "/register"];

export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (PUBLIC.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return NextResponse.next();
  if (req.cookies.get(COOKIE)?.value) return NextResponse.next();
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = `?next=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  // Everything except the API proxy, Next internals and static files.
  matcher: ["/((?!api/|_next/|favicon|.*\\.(?:png|jpg|jpeg|gif|svg|ico|webp|txt|xml)$).*)"],
};
