DROP POLICY IF EXISTS "Users can create their own sources" ON public.document_sources;
CREATE POLICY "Users can create their own sources" ON public.document_sources
FOR INSERT TO authenticated
WITH CHECK (
  (select auth.uid()) = user_id
  AND EXISTS (SELECT 1 FROM public.documents d WHERE d.id = document_sources.document_id AND d.user_id = (select auth.uid()))
);

DROP POLICY IF EXISTS "Users can update their own sources" ON public.document_sources;
CREATE POLICY "Users can update their own sources" ON public.document_sources
FOR UPDATE TO authenticated
USING ((select auth.uid()) = user_id)
WITH CHECK (
  (select auth.uid()) = user_id
  AND EXISTS (SELECT 1 FROM public.documents d WHERE d.id = document_sources.document_id AND d.user_id = (select auth.uid()))
);

DROP POLICY IF EXISTS "Users can update their own versions" ON public.document_versions;
CREATE POLICY "Users can update their own versions" ON public.document_versions
FOR UPDATE TO authenticated
USING ((select auth.uid()) = user_id)
WITH CHECK (
  (select auth.uid()) = user_id
  AND EXISTS (SELECT 1 FROM public.documents d WHERE d.id = document_versions.document_id AND d.user_id = (select auth.uid()))
);