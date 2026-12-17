import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSafeRedirect } from "@/lib/auth/validation";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  let body: { next?: unknown } = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const next = getSafeRedirect(typeof body.next === "string" ? body.next : null);
  try {
    const supabase = await createClient();
    const redirectTo = new URL("/auth/callback", request.url);
    redirectTo.searchParams.set("next", next);

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: redirectTo.toString() },
    });

    if (error || !data.url) {
      return NextResponse.json({ error: error?.message ?? "Could not start Google sign-in." }, { status: 400 });
    }

    return NextResponse.json({ url: data.url }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json({ error: "Authentication service is unavailable." }, { status: 503 });
  }
}
