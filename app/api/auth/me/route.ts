import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();

    if (error || !data.user) {
      return NextResponse.json({ user: null }, {
        status: 401,
        headers: { "Cache-Control": "no-store" },
      });
    }

    return NextResponse.json({
      user: {
        id: data.user.id,
        email: data.user.email,
        createdAt: data.user.created_at,
      },
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Authentication service is unavailable." }, { status: 503 });
  }
}
