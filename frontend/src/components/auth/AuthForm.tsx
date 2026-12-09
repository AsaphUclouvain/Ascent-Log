"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { safeNext, useAuth } from "@/components/layout/AuthProvider";

export default function AuthForm({ mode }: { mode: "login" | "register" }) {
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const { user, loading, setUser } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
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

  const otherHref = `${isLogin ? "/register" : "/login"}${next !== "/" ? `?next=${encodeURIComponent(next)}` : ""}`;

  return (
    <div className="min-h-[70vh] flex items-center justify-center py-6">
      <div className="w-full max-w-[400px] rounded-[14px] border border-line bg-white p-6 sm:p-8 animate-fade-in-up">
        <div className="mono text-[11px] tracking-[0.18em] text-ink-muted uppercase">Ascent Log</div>
        <h1 className="text-[26px] font-semibold leading-tight mt-2">{isLogin ? "Sign in" : "Create your account"}</h1>
        <p className="text-sm text-ink-muted mt-1">
          {isLogin ? "Pick up your redo queue where you left it." : "Your attempts, redo queue and stats are saved to your account."}
        </p>

        <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
          {!isLogin && (
            <label className="block">
              <span className="mono text-[11px] uppercase tracking-widest text-ink-muted">Name (optional)</span>
              <input
                type="text"
                autoComplete="name"
                value={name}
                maxLength={80}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-line bg-paper px-3 py-2.5 text-sm outline-none focus:border-ink focus:bg-white"
              />
            </label>
          )}
          <label className="block">
            <span className="mono text-[11px] uppercase tracking-widest text-ink-muted">Email</span>
            <input
              type="email"
              required
              autoComplete="email"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-lg border border-line bg-paper px-3 py-2.5 text-sm outline-none focus:border-ink focus:bg-white"
            />
          </label>
          <label className="block">
            <span className="mono text-[11px] uppercase tracking-widest text-ink-muted">Password</span>
            <input
              type="password"
              required
              minLength={isLogin ? 1 : 8}
              autoComplete={isLogin ? "current-password" : "new-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-line bg-paper px-3 py-2.5 text-sm outline-none focus:border-ink focus:bg-white"
            />
            {!isLogin && <span className="mono text-[11px] text-ink-muted mt-1 block">At least 8 characters.</span>}
          </label>

          {error && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy || !email || !password}
            className="w-full rounded-full bg-ink text-white px-5 py-2.5 text-sm font-medium hover:bg-black disabled:opacity-40 transition"
          >
            {busy ? (isLogin ? "Signing in…" : "Creating account…") : isLogin ? "Sign in" : "Create account"}
          </button>
        </form>

        <div className="mt-5 text-sm text-ink-muted text-center">
          {isLogin ? "New here? " : "Already have an account? "}
          <Link href={otherHref} className="text-ink underline decoration-dotted">
            {isLogin ? "Create an account" : "Sign in"}
          </Link>
        </div>
      </div>
    </div>
  );
}
