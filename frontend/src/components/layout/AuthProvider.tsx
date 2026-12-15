"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { api, ApiError, type User } from "@/lib/api";
import { DRAFT_KEY } from "@/hooks/useSessionDraft";
import { LogoLoader } from "@/components/ui/Spinner";
import { ROUTES, isPublicPath, loginPath } from "@/lib/routes";

type AuthState = {
  user: User | null;
  loading: boolean;
  setUser: (u: User | null) => void;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthState>({
  user: null,
  loading: true,
  setUser: () => {},
  logout: async () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

export default function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const path = usePathname();
  const router = useRouter(); // used by the signed-out redirect below
  const qc = useQueryClient();

  useEffect(() => {
    let cancelled = false;
    api
      .me()
      .then((u) => !cancelled && setUser(u))
      .catch((e) => {
        if (cancelled) return;
        setUser(null);
        if (e instanceof ApiError && e.status !== 401) console.warn("auth check failed", e);
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  // Signed-out visitors go to /login and come back to where they were.
  useEffect(() => {
    if (loading || user || isPublicPath(path)) return;
    const here = window.location.pathname + window.location.search;
    router.replace(loginPath(here));
  }, [loading, user, path, router]);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      /* the cookie is gone either way */
    }
    try {
      window.localStorage.removeItem(DRAFT_KEY);
    } catch {}
    qc.clear();
    setUser(null);
    window.location.assign(ROUTES.home);
  }, [qc]);

  const signedOutOnPrivate = !user && !isPublicPath(path);

  return (
    <AuthContext.Provider value={{ user, loading, setUser, logout }}>
      {signedOutOnPrivate ? (
        <div className="min-h-[50vh] flex items-center justify-center">
          <LogoLoader size={56} label={loading ? "Checking your session" : "Redirecting to sign in"} />
        </div>
      ) : (
        children
      )}
    </AuthContext.Provider>
  );
}
