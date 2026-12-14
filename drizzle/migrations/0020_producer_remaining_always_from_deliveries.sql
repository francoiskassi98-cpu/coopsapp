CREATE OR REPLACE FUNCTION public.enforce_producer_remaining()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  NEW.remaining_potential := GREATEST(COALESCE(NEW.delivery_potential,0)
    - COALESCE((SELECT SUM(d.net_weight) FROM public.deliveries d WHERE d.producer_id = NEW.id),0), 0);
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.enforce_producer_remaining() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_enforce_producer_remaining ON public.producers;
CREATE TRIGGER trg_enforce_producer_remaining BEFORE INSERT OR UPDATE OF delivery_potential, remaining_potential ON public.producers
FOR EACH ROW EXECUTE FUNCTION public.enforce_producer_remaining();
UPDATE public.producers p SET remaining_potential = remaining_potential
WHERE p.remaining_potential IS DISTINCT FROM GREATEST(COALESCE(p.delivery_potential,0)
  - COALESCE((SELECT SUM(d.net_weight) FROM public.deliveries d WHERE d.producer_id = p.id),0),0);