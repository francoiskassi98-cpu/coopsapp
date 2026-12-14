REVOKE EXECUTE ON FUNCTION public.recompute_producer_potential(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.sync_producer_potential() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.is_primary_coop_admin(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.recompute_producer_potential(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.sync_producer_potential() TO service_role;
GRANT EXECUTE ON FUNCTION public.is_primary_coop_admin(uuid, uuid) TO service_role;