import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { validateCredentials } from "@/lib/auth/validation";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const input = validateCredentials(body);
  if (!input.ok) return NextResponse.json({ error: input.message }, { status: 400 });

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword({
      email: input.email,
      password: input.password,
    });

    if (error) return NextResponse.json({ error: error.message }, { status: 401 });

    const { data } = await supabase.auth.getUser();
    return NextResponse.json({
      message: "Signed in successfully.",
      user: data.user ? { id: data.user.id, email: data.user.email } : null,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Authentication service is unavailable." }, { status: 503 });
  }
}
