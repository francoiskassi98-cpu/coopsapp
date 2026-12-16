import { useCooperativeContext } from "@/hooks/useCooperativeContext";
import { useAuth } from "@/hooks/useAuth";

/**
 * Bloque l'accès aux modules métier lorsque l'abonnement est expiré ou suspendu.
 * Le super_admin n'est jamais bloqué, même entré dans une coopérative.
 */
export function useSubscriptionGuard() {
  const { subscription, loading } = useCooperativeContext();
  const { isPlatformAdmin } = useAuth();
  if (isPlatformAdmin || loading) return { blocked: false as const, reason: null };
  if (!subscription) return { blocked: false as const, reason: null };
  if (subscription.status === "expired") {
    return { blocked: true as const, reason: "expired" as const, subscription };
  }
  if (subscription.status === "suspended") {
    return { blocked: true as const, reason: "suspended" as const, subscription };
  }
  return { blocked: false as const, reason: null, subscription };
}
