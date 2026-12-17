"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function AuthCallbackPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [message, setMessage] = useState("Verifying your account…");

  useEffect(() => {
    let active = true;

    async function finishAuthentication() {
      const errorDescription = searchParams.get("error_description");
      if (errorDescription) {
        if (active) setMessage(errorDescription);
        return;
      }

      const code = searchParams.get("code");
      if (!code) {
        if (active) setMessage("The sign-in link is invalid or has expired.");
        return;
      }

      const supabase = createClient();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) {
        if (active) setMessage(error.message || "The sign-in link is invalid or has expired.");
        return;
      }

      const next = searchParams.get("next");
      const destination = next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";

      if (active) {
        setMessage("Authentication successful. Redirecting…");
        router.replace(destination);
        router.refresh();
      }
    }

    finishAuthentication().catch(() => {
      if (active) setMessage("Authentication could not be completed. Please try signing in again.");
    });

    return () => { active = false; };
  }, [router, searchParams]);

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24 }}>
      <section style={{ width: "min(440px, 100%)", padding: 32, border: "1px solid var(--border, #3f372f)", borderRadius: 18, textAlign: "center" }}>
        <div style={{ fontSize: 12, letterSpacing: 2, fontWeight: 700 }}>CRYPTO SENTINEL</div>
        <h1 style={{ fontSize: 24, margin: "14px 0" }}>Account verification</h1>
        <p style={{ lineHeight: 1.6 }}>{message}</p>
      </section>
    </main>
  );
}
