import { createContext, Fragment, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Session, User } from "@supabase/supabase-js";
import { useVersionGuard } from "@/hooks/useVersionGuard";

export type AppRole = "super_admin" | "coop_admin" | "agent";

interface Profile {
  username: string | null;
  email: string | null;
  full_name?: string | null;
  phone?: string | null;
}

export interface CoopRef { id: string; name: string }

interface AuthContextType {
  session: Session | null;
  user: User | null;
  loading: boolean;
  role: AppRole | null;
  cooperatives: string[]; // names (rétrocompat — consommé par les pages/reporting)
  cooperativeRefs: CoopRef[]; // id + name
  profile: Profile | null;
  isSuperAdmin: boolean;
  isCoopAdmin: boolean;
  isAdmin: boolean; // true pour super_admin OU coop_admin
  /** Vrai rôle super_admin, même lorsqu'il est entré dans une coopérative. */
  isPlatformAdmin: boolean;
  /** Coopérative dans laquelle le super_admin est entré (mode assistance), sinon null. */
  supportCooperative: CoopRef | null;
  enterCooperative: (coop: CoopRef) => Promise<boolean>;
  exitCooperative: () => Promise<boolean>;
  signOut: () => Promise<void>;
}

const SUPPORT_KEY = "knf-support-coop";

const AuthContext = createContext<AuthContextType>({
  session: null,
  user: null,
  loading: true,
  role: null,
  cooperatives: [],
  cooperativeRefs: [],
  profile: null,
  isSuperAdmin: false,
  isCoopAdmin: false,
  isAdmin: false,
  isPlatformAdmin: false,
  supportCooperative: null,
  enterCooperative: async () => false,
  exitCooperative: async () => false,
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const identity = useRef<string | null | undefined>(undefined);
  const generation = useRef(0);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [role, setRole] = useState<AppRole | null>(null);
  const [cooperativeRefs, setCooperativeRefs] = useState<CoopRef[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [supportCooperative, setSupportCooperative] = useState<CoopRef | null>(null);

  const resetIdentity = (userId: string | null) => {
    identity.current = userId;
    generation.current += 1;
    setRole(null);
    setCooperativeRefs([]);
    setProfile(null);
    setSupportCooperative(null);
    void queryClient.cancelQueries();
    queryClient.clear();
    sessionStorage.removeItem("knf-update-session");
  };

  const fetchProfile = async (userId: string, requestGeneration: number) => {
    const isCurrent = () => generation.current === requestGeneration && identity.current === userId;
    try {
      const [{ data: roleRow }, { data: ucRows }, { data: profileRow }] = await Promise.all([
        supabase.from("user_roles").select("role").eq("user_id", userId).maybeSingle(),
        supabase.from("user_cooperatives")
          .select("cooperative_id, cooperatives(id, name)")
          .eq("user_id", userId),
        supabase.from("profiles")
          .select("username, email, full_name, phone")
          .eq("user_id", userId)
          .maybeSingle(),
      ]);
      if (!isCurrent()) return;
      const realRole = (roleRow?.role as AppRole) ?? "agent";
      // Un super_admin entré dans une coopérative est limité à celle-ci par la base :
      // l'interface doit refléter ce même périmètre.
      let support: CoopRef | null = null;
      if (realRole === "super_admin") {
        const { data: supportRows } = await supabase.rpc("current_support_cooperative");
        if (!isCurrent()) return;
        const first = Array.isArray(supportRows) ? supportRows[0] : null;
        if (first?.id) support = { id: first.id, name: first.name };
      }
      setRole(realRole);
      setSupportCooperative(support);
      const refs = ((ucRows as Array<{ cooperatives: { id: string; name: string } | null }> | null) ?? [])
        .map((r) => r.cooperatives)
        .filter(Boolean) as CoopRef[];
      setCooperativeRefs(refs);
      setProfile((profileRow as Profile | null) ?? null);
    } catch (e) {
      console.error("[useAuth] fetchProfile", e);
      if (!isCurrent()) return;
      setRole("agent");
      setCooperativeRefs([]);
      setProfile(null);
      setSupportCooperative(null);
    }
  };

  useEffect(() => {
    let active = true;
    let authEventReceived = false;
    const applySession = (newSession: Session | null, event?: string) => {
      if (!active) return;
      const userId = newSession?.user.id ?? null;
      const changed = identity.current !== userId;
      if (changed) resetIdentity(userId);
      setSession(newSession);
      // Token refreshes must not unmount the current user's pages or clear their cache.
      if (!changed) return;
      if (newSession?.user) {
        setLoading(true);
        const requestGeneration = generation.current;
        setTimeout(async () => {
          if (!active || generation.current !== requestGeneration) return;
          await fetchProfile(newSession.user.id, requestGeneration);
          if (!active || generation.current !== requestGeneration) return;
          setLoading(false);
          if (event === "SIGNED_IN") {
            try {
              await supabase.rpc("log_login_event", { p_user_agent: navigator.userAgent });
            } catch (e) { console.error("[useAuth] log_login_event", e); }
          }
        }, 0);
      } else {
        setLoading(false);
      }
    };
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, newSession) => {
      authEventReceived = true;
      applySession(newSession, event);
    });

    supabase.auth.getSession().then(({ data: { session: existing } }) => {
      // A late bootstrap response cannot overwrite a newer login/logout event.
      if (!authEventReceived) applySession(existing);
    }).catch((error: unknown) => {
      console.error("[useAuth] getSession", error);
      if (!authEventReceived) applySession(null);
    });

    return () => {
      active = false;
      generation.current += 1;
      identity.current = undefined;
      subscription.unsubscribe();
    };
  }, [queryClient]);

  useVersionGuard(!!session);

  // Entrer ou sortir d'une coopérative dans un onglet recharge les autres onglets,
  // sinon ils afficheraient des écrans globaux avec des données limitées (ou l'inverse).
  useEffect(() => {
    const onStorage = (e: StorageEvent) => { if (e.key === SUPPORT_KEY) window.location.reload(); };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const enterCooperative = async (coop: CoopRef) => {
    const { error } = await supabase.rpc("enter_cooperative", { _cooperative_id: coop.id });
    if (error) { console.error("[useAuth] enter_cooperative", error); return false; }
    localStorage.setItem(SUPPORT_KEY, coop.id);
    window.location.assign("/");
    return true;
  };

  const exitCooperative = async () => {
    const { error } = await supabase.rpc("exit_cooperative");
    if (error) { console.error("[useAuth] exit_cooperative", error); return false; }
    localStorage.removeItem(SUPPORT_KEY);
    window.location.assign("/gestion/cooperatives");
    return true;
  };

  const signOut = async () => {
    if (supportCooperative) {
      const { error } = await supabase.rpc("exit_cooperative");
      if (error) console.error("[useAuth] exit_cooperative", error);
      localStorage.removeItem(SUPPORT_KEY);
    }
    resetIdentity(null);
    setSession(null);
    setLoading(false);
    const { error } = await supabase.auth.signOut();
    if (error) {
      console.error("[useAuth] signOut", error);
      await supabase.auth.signOut({ scope: "local" });
    }
  };

  const isPlatformAdmin = role === "super_admin";
  const inSupport = isPlatformAdmin && !!supportCooperative;
  const effectiveRole: AppRole | null = inSupport ? "coop_admin" : role;
  const effectiveRefs = inSupport && supportCooperative ? [supportCooperative] : cooperativeRefs;
  const isSuperAdmin = effectiveRole === "super_admin";
  const isCoopAdmin = effectiveRole === "coop_admin";

  return (
    <AuthContext.Provider value={{
      session,
      user: session?.user ?? null,
      loading,
      role: effectiveRole,
      cooperatives: effectiveRefs.map((c) => c.name),
      cooperativeRefs: effectiveRefs,
      profile,
      isSuperAdmin,
      isCoopAdmin,
      isAdmin: isSuperAdmin || isCoopAdmin,
      isPlatformAdmin,
      supportCooperative: inSupport ? supportCooperative : null,
      enterCooperative,
      exitCooperative,
      signOut,
    }}>
      <Fragment key={session?.user.id ?? "signed-out"}>{children}</Fragment>
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
