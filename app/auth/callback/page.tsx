"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function AuthCallbackPage() {
  const router = useRouter();
  const [message, setMessage] = useState("Verifying your account…");

  useEffect(() => {
    let active = true;
    async function finishAuthentication() {
      if (!supabase) {
        setMessage("Authentication is not configured. Please contact the site administrator.");
        return;
      }

      const code = new URLSearchParams(window.location.search).get("code");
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
        router.replace("/dashboard");
        router.refresh();
      }
    }

    finishAuthentication().catch(() => {
      if (active) setMessage("Authentication could not be completed. Please try signing in again.");
    });
    return () => { active = false; };
  }, [router]);

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "rgba(19,14,11,0.5)", color: "#f4f0ec", padding: 24 }}>
      <section style={{ width: "min(440px, 100%)", padding: 32, border: "1px solid #3f372f", borderRadius: 18, background: "rgba(33,24,19,0.5)", textAlign: "center" }}>
        <div style={{ color: "#69d784", fontSize: 12, letterSpacing: 2, fontWeight: 700 }}>CRYPTO SENTINEL</div>
        <h1 style={{ fontSize: 24, margin: "14px 0" }}>Account verification</h1>
        <p style={{ color: "#c1bab3", lineHeight: 1.6 }}>{message}</p>
      </section>
    </main>
  );
}
