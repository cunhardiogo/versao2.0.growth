-- ============================================================
-- RLS Migration — growth-portal / Mindor
-- Aplica Row Level Security em todas as tabelas com client_id
-- ============================================================
-- Lógica:
--   - Cliente vê apenas linhas onde client_id = seu próprio client_id
--   - Admin (role = 'admin') vê tudo
--   - Service role (n8n, scripts) ignora RLS automaticamente
-- ============================================================

-- Helper function: retorna o client_id do usuário autenticado
CREATE OR REPLACE FUNCTION public.my_client_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT client_id FROM public.profiles WHERE id = auth.uid()
$$;

-- Helper function: retorna true se o usuário é admin
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role = 'admin' FROM public.profiles WHERE id = auth.uid()
$$;

-- ============================================================
-- profiles
-- ============================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "profiles_select" ON public.profiles;
CREATE POLICY "profiles_select" ON public.profiles
  FOR SELECT USING (
    id = auth.uid() OR public.is_admin()
  );

DROP POLICY IF EXISTS "profiles_update" ON public.profiles;
CREATE POLICY "profiles_update" ON public.profiles
  FOR UPDATE USING (id = auth.uid());

-- ============================================================
-- clients
-- ============================================================
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "clients_select" ON public.clients;
CREATE POLICY "clients_select" ON public.clients
  FOR SELECT USING (
    id = public.my_client_id() OR public.is_admin()
  );

-- ============================================================
-- ad_insights
-- ============================================================
ALTER TABLE public.ad_insights ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "ad_insights_select" ON public.ad_insights;
CREATE POLICY "ad_insights_select" ON public.ad_insights
  FOR SELECT USING (
    client_id = public.my_client_id() OR public.is_admin()
  );

-- ============================================================
-- campaign_insights
-- ============================================================
ALTER TABLE public.campaign_insights ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "campaign_insights_select" ON public.campaign_insights;
CREATE POLICY "campaign_insights_select" ON public.campaign_insights
  FOR SELECT USING (
    client_id = public.my_client_id() OR public.is_admin()
  );

-- ============================================================
-- instagram_insights
-- ============================================================
ALTER TABLE public.instagram_insights ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "instagram_insights_select" ON public.instagram_insights;
CREATE POLICY "instagram_insights_select" ON public.instagram_insights
  FOR SELECT USING (
    client_id = public.my_client_id() OR public.is_admin()
  );

-- ============================================================
-- instagram_posts
-- ============================================================
ALTER TABLE public.instagram_posts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "instagram_posts_select" ON public.instagram_posts;
CREATE POLICY "instagram_posts_select" ON public.instagram_posts
  FOR SELECT USING (
    client_id = public.my_client_id() OR public.is_admin()
  );

-- ============================================================
-- instagram_stories
-- ============================================================
ALTER TABLE public.instagram_stories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "instagram_stories_select" ON public.instagram_stories;
CREATE POLICY "instagram_stories_select" ON public.instagram_stories
  FOR SELECT USING (
    client_id = public.my_client_id() OR public.is_admin()
  );

-- ============================================================
-- goals
-- ============================================================
ALTER TABLE public.goals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "goals_select" ON public.goals;
CREATE POLICY "goals_select" ON public.goals
  FOR SELECT USING (
    client_id = public.my_client_id() OR public.is_admin()
  );

-- ============================================================
-- timeline_events
-- ============================================================
ALTER TABLE public.timeline_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "timeline_events_select" ON public.timeline_events;
CREATE POLICY "timeline_events_select" ON public.timeline_events
  FOR SELECT USING (
    client_id = public.my_client_id() OR public.is_admin()
  );

DROP POLICY IF EXISTS "timeline_events_insert" ON public.timeline_events;
CREATE POLICY "timeline_events_insert" ON public.timeline_events
  FOR INSERT WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "timeline_events_update" ON public.timeline_events;
CREATE POLICY "timeline_events_update" ON public.timeline_events
  FOR UPDATE USING (public.is_admin());

-- ============================================================
-- sync_log (somente admin lê; service role escreve via bypass)
-- ============================================================
ALTER TABLE public.sync_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "sync_log_select" ON public.sync_log;
CREATE POLICY "sync_log_select" ON public.sync_log
  FOR SELECT USING (public.is_admin());
