"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";

import { api, onUnauthorized, setActiveCompany } from "@/lib/api";
import type { MyAccess, MyCompany, SessionResponse, SessionUser } from "@/types/api";

const COMPANY_KEY = "erp.companyId";

type SessionContextValue = {
  user: SessionUser;
  companies: MyCompany[];
  company: MyCompany | null;
  access: MyAccess | undefined;
  accessError: unknown;
  switchCompany: (id: string) => void;
  /** Permission check for UI affordances only. The backend enforces every permission. */
  can: (permission: string) => boolean;
  canAnyScope: (permission: string) => boolean;
  refreshSession: () => Promise<void>;
  logout: () => Promise<void>;
};

const SessionContext = createContext<SessionContextValue | null>(null);

export const sessionQueryKey = ["session"] as const;

export function fetchSession() {
  return api.get<SessionResponse>("/api/v1/auth/session");
}

function covers(granted: string, required: string) {
  if (granted === required) return true;
  const [gr, ga] = granted.split(":");
  const [rr] = required.split(":");
  return ga === "manage" && gr === rr;
}

/**
 * Authenticated application context: session user, company switcher state and effective permissions.
 * Company-scoped queries use keys starting with ["c", companyId] so switching company never shows data
 * of the previous company.
 */
export function SessionProvider({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [preference, setPreference] = useState<string | null>(null);

  const session = useQuery({ queryKey: sessionQueryKey, queryFn: fetchSession, staleTime: 60_000 });
  const authenticated = session.data?.authenticated === true;
  const user = session.data?.user ?? null;

  useEffect(() => {
    onUnauthorized(() => {
      queryClient.clear();
      router.replace("/login");
    });
    return () => onUnauthorized(null);
  }, [queryClient, router]);

  useEffect(() => {
    if (session.isSuccess && !authenticated) router.replace("/login");
  }, [session.isSuccess, authenticated, router]);

  const companies = useQuery({
    queryKey: ["me", "companies", user?.id],
    queryFn: () => api.get<MyCompany[]>("/api/v1/me/companies", { noCompany: true }),
    enabled: authenticated && !user?.mustChangePassword,
  });

  // Resolve the active company (derived, no effect): explicit choice / stored choice if still accessible,
  // else the first membership. Assigned to the API client during render so child queries — whose effects
  // run before this component's effects — already send the right X-Company-Id.
  const selected = useMemo(() => {
    if (!companies.data) return null;
    const preferred = preference ?? (typeof window === "undefined" ? null : window.localStorage.getItem(COMPANY_KEY));
    const pick = companies.data.find((c) => c.id === preferred) ?? companies.data.find((c) => c.member) ?? companies.data[0];
    return pick?.id ?? null;
  }, [companies.data, preference]);
  setActiveCompany(selected);
  const ready = user?.mustChangePassword === true || companies.isSuccess;

  const access = useQuery({
    queryKey: ["c", selected, "me", "access"],
    queryFn: () => api.get<MyAccess>("/api/v1/me/access"),
    enabled: ready && !!selected,
  });

  const switchCompany = useCallback(
    (id: string) => {
      window.localStorage.setItem(COMPANY_KEY, id);
      // Drop every cached company-scoped query before activating the new tenant.
      queryClient.removeQueries({ queryKey: ["c"] });
      setActiveCompany(id);
      setPreference(id);
      router.push("/dashboard");
    },
    [queryClient, router],
  );

  const logout = useCallback(async () => {
    try {
      await api.post("/api/v1/auth/logout");
    } finally {
      setActiveCompany(null);
      queryClient.clear();
      router.replace("/login");
    }
  }, [queryClient, router]);

  const refreshSession = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: sessionQueryKey });
    await queryClient.invalidateQueries({ queryKey: ["me"] });
  }, [queryClient]);

  const value = useMemo<SessionContextValue | null>(() => {
    if (!user) return null;
    const perms = access.data?.permissions ?? [];
    return {
      user,
      companies: companies.data ?? [],
      company: companies.data?.find((c) => c.id === selected) ?? null,
      access: access.data,
      accessError: access.error,
      switchCompany,
      can: (p) => access.data?.superAdmin === true || perms.some((g) => covers(g, p)),
      canAnyScope: (p) =>
        access.data?.superAdmin === true ||
        perms.some((g) => covers(g, p)) ||
        (access.data?.scopedGrants ?? []).some((g) => covers(g.permission, p)),
      refreshSession,
      logout,
    };
  }, [user, companies.data, selected, access.data, access.error, switchCompany, refreshSession, logout]);

  if (!authenticated || !value || !ready) return <>{fallback}</>;
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used inside SessionProvider");
  return ctx;
}

/** Query key helper for company-scoped data. */
export function useCompanyKey() {
  const { company } = useSession();
  return (...parts: unknown[]) => ["c", company?.id ?? null, ...parts] as const;
}
