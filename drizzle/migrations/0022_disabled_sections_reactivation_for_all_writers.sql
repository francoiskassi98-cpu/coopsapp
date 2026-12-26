DROP POLICY IF EXISTS disabled_sections_delete_admin ON public.disabled_sections;
DROP POLICY IF EXISTS disabled_sections_update_admin ON public.disabled_sections;

CREATE POLICY disabled_sections_delete ON public.disabled_sections
  FOR DELETE TO authenticated
  USING (public.can_write_registre(registre_id));

CREATE POLICY disabled_sections_update ON public.disabled_sections
  FOR UPDATE TO authenticated
  USING (public.can_access_registre(registre_id))
  WITH CHECK (public.can_write_registre(registre_id));