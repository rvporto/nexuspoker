-- profiles: hide phone from everyone except owner (via function)
REVOKE SELECT ON public.profiles FROM anon, authenticated;
GRANT SELECT (id, nickname, full_name, avatar_url, gender, level, xp, profile_completed, current_rank, achievements, created_at, updated_at, experience_points, achievements_unlocked, achievements_rr_count, achievements_seasonal, achievements_rr_progress) ON public.profiles TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_my_phone()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT phone FROM public.profiles WHERE id = auth.uid();
$$;
REVOKE EXECUTE ON FUNCTION public.get_my_phone() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_my_phone() TO authenticated;

-- user_roles: only own roles or admins
DROP POLICY IF EXISTS "Roles are viewable by everyone" ON public.user_roles;
CREATE POLICY "Users see own roles" ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()));

-- game_participations: signed-in members only
DROP POLICY IF EXISTS "Participations are viewable by everyone" ON public.game_participations;
CREATE POLICY "Signed-in users view participations" ON public.game_participations FOR SELECT TO authenticated
  USING ((select auth.uid()) IS NOT NULL);