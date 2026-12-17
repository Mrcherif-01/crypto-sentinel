"use client";

import { FormEvent, Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Activity, ArrowRight, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Mode = "signin" | "signup";

export default function LoginPage() {
  return (
    <Suspense fallback={<main className="auth-page" aria-busy="true"><section className="auth-card"><p>Loading secure sign-in…</p></section></main>}>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const next = searchParams.get("next");
  const destination = next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const supabase = createClient();
      if (mode === "signin") {
        const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (authError) throw authError;
        router.replace(destination);
        router.refresh();
      } else {
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: window.location.origin + "/auth/callback?next=/dashboard" },
        });
        if (authError) throw authError;
        if (data.session) {
          router.replace("/dashboard");
          router.refresh();
        } else {
          setMessage("Account created. Check your inbox to confirm your email, then sign in.");
          setMode("signin");
        }
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Authentication failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function signInWithGoogle() {
    setBusy(true);
    setError("");
    try {
      const supabase = createClient();
      const { error: authError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: window.location.origin + "/auth/callback?next=" + encodeURIComponent(destination) },
      });
      if (authError) throw authError;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Google sign-in could not be started.");
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-orbit auth-orbit-one" />
      <div className="auth-orbit auth-orbit-two" />
      <section className="auth-card">
        <a className="auth-brand" href="/" aria-label="Crypto Sentinel">
          <span className="auth-brand-icon"><Activity size={22} /></span>
          <span>CRYPTO<span>SENTINEL</span><small>MARKET INTELLIGENCE</small></span>
        </a>

        <div className="auth-eyebrow"><ShieldCheck size={14} /> PRIVATE MARKET WORKSPACE</div>
        <h1>{mode === "signin" ? "Welcome back." : "Create your account."}</h1>
        <p className="auth-intro">{mode === "signin"
          ? "Sign in to access your market dashboard, portfolio and AI intelligence."
          : "Create a secure account to start using your personal Crypto Sentinel workspace."}</p>

        <button className="auth-google" type="button" onClick={signInWithGoogle} disabled={busy}>
          <span className="google-g">G</span> Continue with Google
        </button>
        <div className="auth-divider"><span>OR CONTINUE WITH EMAIL</span></div>

        <form onSubmit={submit}>
          <label htmlFor="auth-email">Email address</label>
          <div className="auth-input-wrap"><Mail size={17} /><input id="auth-email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" /></div>
          <label htmlFor="auth-password">Password</label>
          <div className="auth-input-wrap"><LockKeyhole size={17} /><input id="auth-password" type={showPassword ? "text" : "password"} autoComplete={mode === "signin" ? "current-password" : "new-password"} minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters" /><button type="button" className="auth-eye" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div>
          {error && <p className="auth-error" role="alert">{error}</p>}
          {message && <p className="auth-message" role="status">{message}</p>}
          <button className="auth-submit" type="submit" disabled={busy}>{busy ? "Please wait…" : mode === "signin" ? "Sign in securely" : "Create account"} <ArrowRight size={17} /></button>
        </form>

        <p className="auth-switch">{mode === "signin" ? "New to Crypto Sentinel?" : "Already have an account?"}{" "}
          <button type="button" onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setError(""); setMessage(""); }}>
            {mode === "signin" ? "Create an account" : "Sign in"}
          </button>
        </p>
        <div className="auth-secure"><LockKeyhole size={13} /> Your session is encrypted and managed by Supabase Auth.</div>
      </section>
      <style jsx global>{`
        .cs-rail,.cs-top,.cs-tabbar,.scroll-coin{display:none!important}
        .cs-page{padding:0!important;max-width:none!important}
        .auth-page{min-height:100svh;display:grid;place-items:center;position:relative;overflow:hidden;padding:36px 18px;background:radial-gradient(ellipse at 50% 0%,rgba(255,122,31,.13),transparent 52%),#151211}
        .auth-orbit{position:absolute;border:1px solid rgba(255,232,210,.07);border-radius:50%;pointer-events:none}
        .auth-orbit-one{width:720px;height:720px;top:-440px;right:-160px}
        .auth-orbit-two{width:560px;height:560px;bottom:-390px;left:-130px}
        .auth-card{width:min(100%,460px);position:relative;z-index:1;padding:38px;border:1px solid rgba(255,232,210,.13);border-radius:25px;background:linear-gradient(150deg,rgba(255,238,220,.075),rgba(255,238,220,.02)),rgba(25,19,16,.92);box-shadow:0 35px 100px rgba(0,0,0,.4);backdrop-filter:blur(18px)}
        .auth-brand{display:flex;align-items:center;gap:12px;color:#f6f0e8;text-decoration:none;font-size:13px;font-weight:800;letter-spacing:1.2px;margin-bottom:38px}
        .auth-brand>span:last-child>span{color:#ff9b53}.auth-brand small{display:block;color:rgba(246,240,232,.4);font:9px ui-monospace,monospace;letter-spacing:1.8px;margin-top:4px}
        .auth-brand-icon{width:43px;height:43px;border-radius:14px;display:grid;place-items:center;background:rgba(255,122,31,.12);border:1px solid rgba(255,122,31,.3);color:#ff9b53}
        .auth-eyebrow{display:flex;align-items:center;gap:8px;color:#ffad70;font:10px ui-monospace,monospace;letter-spacing:1.2px}
        .auth-card h1{font-size:34px;letter-spacing:-1.5px;margin:15px 0 8px;color:#f6f0e8}
        .auth-intro{font-size:13px;line-height:1.7;color:rgba(246,240,232,.58);margin:0 0 25px}
        .auth-google{width:100%;height:47px;display:flex;align-items:center;justify-content:center;gap:11px;border:1px solid rgba(255,232,210,.16);border-radius:11px;background:rgba(255,238,220,.045);color:#f6f0e8;font-weight:600;cursor:pointer}
        .auth-google:disabled,.auth-submit:disabled{opacity:.6;cursor:wait}
        .google-g{font-size:18px;font-weight:800;color:#fff}
        .auth-divider{display:flex;align-items:center;gap:12px;margin:23px 0;color:rgba(246,240,232,.35);font:9px ui-monospace,monospace;letter-spacing:1px}
        .auth-divider:before,.auth-divider:after{content:"";height:1px;flex:1;background:rgba(255,232,210,.1)}
        .auth-card form label{display:block;margin:15px 0 8px;color:rgba(246,240,232,.78);font-size:11px;font-weight:600}
        .auth-input-wrap{height:47px;display:flex;align-items:center;gap:10px;padding:0 13px;border:1px solid rgba(255,232,210,.13);border-radius:10px;background:rgba(0,0,0,.18);color:rgba(246,240,232,.42)}
        .auth-input-wrap:focus-within{border-color:rgba(255,145,77,.65);box-shadow:0 0 0 3px rgba(255,122,31,.09)}
        .auth-input-wrap input{width:100%;min-width:0;border:0;outline:0;background:transparent;color:#f6f0e8;font-size:13px}
        .auth-input-wrap input::placeholder{color:rgba(246,240,232,.28)}
        .auth-eye{display:grid;place-items:center;border:0;background:none;color:rgba(246,240,232,.5);cursor:pointer}
        .auth-submit{width:100%;height:49px;display:flex;align-items:center;justify-content:center;gap:10px;margin-top:22px;border:0;border-radius:11px;background:#f6f0e8;color:#1a120e;font-weight:800;cursor:pointer;transition:transform .2s,background .2s}
        .auth-submit:hover:not(:disabled){transform:translateY(-1px);background:#ffad70}
        .auth-error,.auth-message{font-size:11px;line-height:1.5;margin:12px 0 0;padding:10px 12px;border-radius:8px}
        .auth-error{color:#ffaaa4;background:rgba(255,90,80,.09);border:1px solid rgba(255,90,80,.2)}
        .auth-message{color:#9be6ad;background:rgba(90,200,120,.08);border:1px solid rgba(90,200,120,.18)}
        .auth-switch{text-align:center;color:rgba(246,240,232,.52);font-size:11px;margin:22px 0}
        .auth-switch button{border:0;background:none;color:#ffad70;font-weight:700;cursor:pointer}
        .auth-secure{display:flex;justify-content:center;align-items:center;gap:7px;padding-top:17px;border-top:1px solid rgba(255,232,210,.08);color:rgba(246,240,232,.32);font:9px ui-monospace,monospace}
        @media(max-width:520px){.auth-card{padding:27px 22px}.auth-brand{margin-bottom:30px}.auth-card h1{font-size:29px}}
      `}</style>
    </main>
  );
}
