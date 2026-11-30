CREATE OR REPLACE FUNCTION public.fill_shipment_project_id()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
  IF NEW.project_id IS NULL AND NEW.project IS NOT NULL THEN
    SELECT p.id INTO NEW.project_id
    FROM projects p JOIN registres r ON r.cooperative_id = p.cooperative_id
    WHERE r.id = NEW.registre_id AND lower(trim(p.name)) = lower(trim(NEW.project))
    ORDER BY p.is_active DESC, p.created_at LIMIT 1;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_fill_shipment_project_id ON public.shipments;
CREATE TRIGGER trg_fill_shipment_project_id BEFORE INSERT OR UPDATE OF project, registre_id, project_id ON public.shipments
FOR EACH ROW EXECUTE FUNCTION public.fill_shipment_project_id();

UPDATE public.shipments s SET project_id = p.id
FROM public.registres r, public.projects p
WHERE s.project_id IS NULL AND r.id = s.registre_id AND p.cooperative_id = r.cooperative_id
  AND lower(trim(p.name)) = lower(trim(s.project));