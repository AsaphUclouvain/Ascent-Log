import { NextResponse, type NextRequest } from "next/server";
import { ROUTES, isPublicPath } from "@/lib/routes";

/**
 * Fast path: no session cookie at all means signed out, so send the visitor
 * to the sign-in page before any app page renders. Marketing pages and the
 * sign-in pages are public (lib/routes.ts). A stale cookie is caught client-side by
 * AuthProvider (the API answers 401). The API itself enforces auth either way.
 */
const COOKIE = process.env.SESSION_COOKIE_NAME || "ascent_session";

export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (isPublicPath(pathname)) return NextResponse.next();
  if (req.cookies.get(COOKIE)?.value) return NextResponse.next();
  const url = req.nextUrl.clone();
  url.pathname = ROUTES.login;
  url.search = `?next=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  // Everything except the API proxy, Next internals and static files.
  matcher: ["/((?!api/|_next/|favicon|.*\\.(?:png|jpg|jpeg|gif|svg|ico|webp|txt|xml)$).*)"],
};
