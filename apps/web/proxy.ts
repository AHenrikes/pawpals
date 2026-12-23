import { updateSession } from "@repo/supabase/proxy";
import { NextResponse, type NextRequest } from "next/server";

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const sessionResponse = await updateSession(request);
  if (
    (sessionResponse.status >= 300 && sessionResponse.status < 400) ||
    !pathname.startsWith("/profile/")
  ) {
    return sessionResponse;
  }

  const destination = request.nextUrl.clone();
  destination.pathname = `/@${pathname.slice("/profile/".length)}`;
  const aliasResponse = NextResponse.redirect(destination);
  for (const cookie of sessionResponse.cookies.getAll()) {
    aliasResponse.cookies.set(cookie);
  }
  return aliasResponse;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - images - .svg, .png, .jpg, .jpeg, .gif, .webp
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
    "/api/media/:path*",
  ],
};
