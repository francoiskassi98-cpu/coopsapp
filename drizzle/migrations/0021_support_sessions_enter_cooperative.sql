CREATE TABLE public.support_sessions (
  user_id uuid PRIMARY KEY,
  cooperative_id uuid NOT NULL REFERENCES public.cooperatives(id) ON DELETE CASCADE,
  started_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_support_sessions_cooperative_id ON public.support_sessions(cooperative_id);

GRANT SELECT ON public.support_sessions TO authenticated;
GRANT ALL ON public.support_sessions TO service_role;

ALTER TABLE public.support_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY support_sessions_self_read ON public.support_sessions
  FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()));

CREATE TRIGGER trg_audit_support_sessions
  AFTER INSERT OR UPDATE OR DELETE ON public.support_sessions
  FOR EACH ROW EXECUTE FUNCTION public.log_audit();

-- Un super administrateur entré dans une coopérative est traité comme un administrateur de cette coopérative.
CREATE OR REPLACE FUNCTION public.is_super_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'super_admin')
     AND NOT EXISTS (SELECT 1 FROM public.support_sessions WHERE user_id = auth.uid());
$function$;

CREATE OR REPLACE FUNCTION public.is_coop_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND (ur.role = 'coop_admin'
           OR (ur.role = 'super_admin'
               AND EXISTS (SELECT 1 FROM public.support_sessions s WHERE s.user_id = ur.user_id)))
  );
$function$;

CREATE OR REPLACE FUNCTION public.my_cooperative_ids()
 RETURNS uuid[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT COALESCE(
    (SELECT ARRAY[s.cooperative_id] FROM public.support_sessions s
      WHERE s.user_id = auth.uid() AND public.has_role(auth.uid(), 'super_admin')),
    (SELECT array_agg(cooperative_id) FROM public.user_cooperatives WHERE user_id = auth.uid()),
    ARRAY[]::uuid[]
  );
$function$;

CREATE OR REPLACE FUNCTION public.my_registre_ids()
 RETURNS uuid[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE
    WHEN public.is_super_admin() THEN
      COALESCE((SELECT array_agg(id) FROM public.registres), ARRAY[]::uuid[])
    WHEN public.is_coop_admin() THEN
      COALESCE((
        SELECT array_agg(r.id) FROM public.registres r
        WHERE r.cooperative_id = ANY (public.my_cooperative_ids())
      ), ARRAY[]::uuid[])
    ELSE
      COALESCE((SELECT array_agg(registre_id) FROM public.user_registres WHERE user_id = auth.uid()), ARRAY[]::uuid[])
  END;
$function$;

CREATE OR REPLACE FUNCTION public.shares_my_cooperative(_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.user_cooperatives target
    WHERE target.user_id = _user_id
      AND target.cooperative_id = ANY (public.my_cooperative_ids())
  );
$function$;

-- L'abonnement ne bloque jamais un super administrateur, même entré dans une coopérative.
CREATE OR REPLACE FUNCTION public.coop_subscription_active(_coop_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT public.has_role(auth.uid(), 'super_admin') OR EXISTS (
    SELECT 1 FROM public.subscriptions s
    WHERE s.cooperative_id = _coop_id
      AND s.status IN ('trial','active')
      AND (s.end_date IS NULL OR s.end_date >= CURRENT_DATE)
  );
$function$;

CREATE OR REPLACE FUNCTION public.set_project_cooperative()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_ids uuid[];
BEGIN
  IF NEW.cooperative_id IS NULL THEN
    v_ids := public.my_cooperative_ids();
    IF array_length(v_ids, 1) = 1 THEN
      NEW.cooperative_id := v_ids[1];
    ELSE
      RAISE EXCEPTION 'cooperative_id requis';
    END IF;
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.enter_cooperative(_cooperative_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'super_admin') THEN
    RAISE EXCEPTION 'Accès réservé au super administrateur.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.cooperatives WHERE id = _cooperative_id AND deleted_at IS NULL) THEN
    RAISE EXCEPTION 'Coopérative introuvable.';
  END IF;
  INSERT INTO public.support_sessions (user_id, cooperative_id)
  VALUES (auth.uid(), _cooperative_id)
  ON CONFLICT (user_id) DO UPDATE
    SET cooperative_id = EXCLUDED.cooperative_id, started_at = now();
END $function$;

CREATE OR REPLACE FUNCTION public.exit_cooperative()
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  DELETE FROM public.support_sessions WHERE user_id = auth.uid();
$function$;

CREATE OR REPLACE FUNCTION public.current_support_cooperative()
 RETURNS TABLE(id uuid, name text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT c.id, c.name
  FROM public.support_sessions s
  JOIN public.cooperatives c ON c.id = s.cooperative_id
  WHERE s.user_id = auth.uid() AND public.has_role(auth.uid(), 'super_admin');
$function$;

REVOKE EXECUTE ON FUNCTION public.enter_cooperative(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.exit_cooperative() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.current_support_cooperative() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.enter_cooperative(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.exit_cooperative() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.current_support_cooperative() TO authenticated, service_role;