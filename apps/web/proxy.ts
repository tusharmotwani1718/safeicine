import { createServerClient, type SetAllCookies } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { authCookieOptions, getSupabaseConfig } from "@/lib/supabase/config";

export async function proxy(request: NextRequest) {
  const config = getSupabaseConfig();
  if (!config) return NextResponse.next();

  const authCookies: Parameters<SetAllCookies>[0] = [];
  const authHeaders = new Headers();

  const supabase = createServerClient(config.url, config.publishableKey, {
    cookieOptions: authCookieOptions,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet, headers) {
        for (const cookie of cookiesToSet) {
          request.cookies.set(cookie.name, cookie.value);
          authCookies.push(cookie);
        }
        for (const [name, value] of Object.entries(headers)) {
          authHeaders.set(name, value);
        }
      },
    },
  });

  await supabase.auth.getClaims();

  const response = NextResponse.next({ request });
  for (const { name, value, options } of authCookies) {
    response.cookies.set(name, value, options);
  }
  authHeaders.forEach((value, name) => response.headers.set(name, value));

  return response;
}

export const config = {
  matcher: ["/", "/sign-in", "/sign-up", "/dashboard/:path*"],
};
