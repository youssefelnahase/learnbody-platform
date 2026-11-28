import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const STATIC_EXT_RE = /\.(?:png|jpg|jpeg|gif|svg|webp|avif|ico|mp4|webm|vtt|pdf|css|js|woff2?|ttf)$/i;

function buildRedirectResponse(request: NextRequest, targetPathname: string, localeCookie?: "en" | "ar") {
  const target = request.nextUrl.clone();
  target.pathname = targetPathname;
  const res = NextResponse.redirect(target, 308);
  if (localeCookie) {
    res.cookies.set("lb_locale", localeCookie, { path: "/", maxAge: 31536000, sameSite: "lax" });
  }
  return res;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/brand") ||
    pathname.startsWith("/api") ||
    STATIC_EXT_RE.test(pathname)
  ) {
    return NextResponse.next();
  }

  // Canonicalize /en and /en/* -> root English paths
  if (pathname === "/en" || pathname.startsWith("/en/")) {
    const cleanEnPath = pathname.replace(/^\/en(?=\/|$)/, "") || "/";
    return buildRedirectResponse(request, cleanEnPath, "en");
  }

  // Legacy /paths* -> /learning-paths*
  if (pathname === "/paths" || pathname.startsWith("/paths/")) {
    return buildRedirectResponse(request, pathname.replace(/^\/paths(?=\/|$)/, "/learning-paths"));
  }
  if (pathname === "/ar/paths" || pathname.startsWith("/ar/paths/")) {
    return buildRedirectResponse(
      request,
      pathname.replace(/^\/ar\/paths(?=\/|$)/, "/ar/learning-paths"),
      "ar"
    );
  }

  // Legacy V1 product links -> redirect cleanly to the v3 module path
  if (pathname.startsWith("/product/")) {
    return buildRedirectResponse(request, `/modules/${pathname.replace(/^\/product\//, "")}`);
  }
  if (pathname.startsWith("/ar/product/")) {
    return buildRedirectResponse(
      request,
      `/ar/modules/${pathname.replace(/^\/ar\/product\//, "")}`,
      "ar"
    );
  }

  // Detect /ar prefix vs cookie locale
  const hasArPrefix = pathname === "/ar" || pathname.startsWith("/ar/");
  const strippedPath = hasArPrefix ? pathname.replace(/^\/ar(?=\/|$)/, "") || "/" : pathname;
  const cookieLocale = request.cookies.get("lb_locale")?.value;
  const locale = hasArPrefix ? "ar" : cookieLocale === "ar" && !strippedPath.startsWith("/admin") ? "ar" : "en";

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-lb-locale", locale);
  requestHeaders.set("x-lb-pathname", strippedPath);

  let response: NextResponse;
  if (hasArPrefix) {
    const rewriteUrl = request.nextUrl.clone();
    rewriteUrl.pathname = strippedPath;
    response = NextResponse.rewrite(rewriteUrl, { request: { headers: requestHeaders } });
    response.cookies.set("lb_locale", "ar", { path: "/", maxAge: 31536000, sameSite: "lax" });
  } else {
    response = NextResponse.next({ request: { headers: requestHeaders } });
  }

  // Refresh Supabase auth session cookies
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return response;
  }

  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        if (hasArPrefix) {
          const rewriteUrl = request.nextUrl.clone();
          rewriteUrl.pathname = strippedPath;
          response = NextResponse.rewrite(rewriteUrl, { request: { headers: requestHeaders } });
          response.cookies.set("lb_locale", "ar", { path: "/", maxAge: 31536000, sameSite: "lax" });
        } else {
          response = NextResponse.next({ request: { headers: requestHeaders } });
        }
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Guard /my-library and /account
  if ((strippedPath.startsWith("/my-library") || strippedPath.startsWith("/account")) && !user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = hasArPrefix ? "/ar/login" : "/login";
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Guard /admin strictly: must be logged in AND in admins table (owner or editor)
  if (strippedPath.startsWith("/admin")) {
    if (!user) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      loginUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(loginUrl);
    }

    const { data: adminRow } = await supabase
      .from("admins")
      .select("role")
      .eq("user_id", user.id)
      .maybeSingle();

    if (!adminRow || !["owner", "editor"].includes(adminRow.role)) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      loginUrl.searchParams.set("error", "admin_required");
      return NextResponse.redirect(loginUrl);
    }
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|brand/).*)"],
};
