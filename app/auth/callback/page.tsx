"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function AuthCallbackPage() {
  const router = useRouter();
  const params = useSearchParams();
  const [message, setMessage] = useState("Verifying your account…");

  useEffect(() => {
    let active = true;
    async function finishAuthentication() {
      if (!supabase) {
        setMessage("Authentication is not configured. Please contact the site administrator.");
        return;
      }

      const code = params.get("code");
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) {
          setMessage(error.message || "The sign-in link is invalid or has expired.");
          return;
        }
      }

      const { data, error } = await supabase.auth.getSession();
      if (error || !data.session) {
        setMessage("We could not verify your session. Please return to the dashboard and sign in again.");
        return;
      }

      if (active) {
        setMessage("Authentication successful. Redirecting to Crypto Sentinel…");
        router.replace("/");
        router.refresh();
      }
    }

    finishAuthentication().catch(() => {
      if (active) setMessage("Authentication could not be completed. Please try signing in again.");
    });
    return () => { active = false; };
  }, [params, router]);

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "#070b12", color: "#e8eef8", padding: 24 }}>
      <section style={{ width: "min(440px, 100%)", padding: 32, border: "1px solid #263448", borderRadius: 18, background: "#0d1522", textAlign: "center" }}>
        <div style={{ color: "#69d7bd", fontSize: 12, letterSpacing: 2, fontWeight: 700 }}>CRYPTO SENTINEL</div>
        <h1 style={{ fontSize: 24, margin: "14px 0" }}>Account verification</h1>
        <p style={{ color: "#aab8ca", lineHeight: 1.6 }}>{message}</p>
      </section>
    </main>
  );
}
