"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/components/layout/AuthProvider";
import { ROUTES, safeNext } from "@/lib/routes";
import { LogoMark } from "@/components/ui/Logo";
import { ButtonBusy } from "@/components/ui/Spinner";

export default function AuthForm({ mode }: { mode: "login" | "register" }) {
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const { user, loading, setUser } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const isLogin = mode === "login";

  // Already signed in: skip the form.
  useEffect(() => {
    if (!loading && user) window.location.replace(next);
  }, [loading, user, next]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isLogin && password.length < 8) {
      setError("Use at least 8 characters for your password.");
      return;
    }
    setBusy(true);
    try {
      const u = isLogin
        ? await api.login({ email, password })
        : await api.register({ email, password, display_name: name.trim() || undefined });
      setUser(u);
      // Full navigation: the router may hold a pre-login cached redirect for this path.
      window.location.assign(next);
    } catch (err: any) {
      setError(err?.message || "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const otherHref = `${isLogin ? ROUTES.register : ROUTES.login}${next !== ROUTES.app ? `?next=${encodeURIComponent(next)}` : ""}`;

  return (
    <div className="min-h-[70vh] flex items-center justify-center py-6">
      <div className="w-full max-w-[380px] rounded-xl border border-line bg-surface p-6 sm:p-8 shadow-sm animate-fade-in-up">
        <div className="flex justify-center"><LogoMark size={40} /></div>
        <h1 className="text-[22px] font-bold leading-tight mt-4 text-center">{isLogin ? "Sign in to Ascent Log" : "Create your account"}</h1>

        <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
          {!isLogin && (
            <label className="block">
              <span className="text-[13px] font-medium text-ink">Name <span className="text-ink-muted font-normal">(optional)</span></span>
              <input
                type="text"
                autoComplete="name"
                value={name}
                maxLength={80}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-md border border-line-strong bg-surface px-3 py-2.5 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
              />
            </label>
          )}
          <label className="block">
            <span className="text-[13px] font-medium text-ink">Email</span>
            <input
              type="email"
              required
              autoComplete="email"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-md border border-line-strong bg-surface px-3 py-2.5 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
            />
          </label>
          <label className="block">
            <span className="text-[13px] font-medium text-ink">Password</span>
            <div className="relative">
            <input
              type={showPw ? "text" : "password"}
              required
              minLength={isLogin ? 1 : 8}
              autoComplete={isLogin ? "current-password" : "new-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-md border border-line-strong bg-surface pl-3 pr-10 py-2.5 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
            />
            <button
              type="button"
              onClick={() => setShowPw((v) => !v)}
              aria-label={showPw ? "Hide password" : "Show password"}
              className="absolute right-2 top-1/2 -translate-y-1/2 mt-0.5 w-7 h-7 inline-flex items-center justify-center text-ink-muted hover:text-ink"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
                <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />
                {showPw && <path d="M4 4l16 16" />}
              </svg>
            </button>
            </div>
            {!isLogin && <span className="text-[12px] text-ink-muted mt-1 block">8+ characters</span>}
          </label>

          {error && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy || !email || !password}
            className="w-full rounded-md bg-accent text-white px-5 py-2.5 text-sm font-semibold hover:bg-accent-dark disabled:opacity-40 transition"
          >
            {busy ? <ButtonBusy text={isLogin ? "Signing in" : "Creating account"} /> : isLogin ? "Sign in" : "Create account"}
          </button>
        </form>

        <div className="mt-5 text-sm text-ink-muted text-center">
          {isLogin ? "New here? " : "Already have an account? "}
          <Link href={otherHref} className="text-accent font-medium hover:underline">
            {isLogin ? "Create an account" : "Sign in"}
          </Link>
        </div>
      </div>
    </div>
  );
}
