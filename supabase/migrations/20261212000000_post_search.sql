-- =====================================================================
-- Climate Hub: search and topic filter for the community feed
--
--   * posts.search_text: lower-cased title + text, kept up to date by
--     Postgres. The feed searches it with ILIKE '%term%'.
--   * A trigram index so that search stays fast as posts grow, and an
--     index for the topic filter.
--
-- BEFORE RUNNING
--   20261211000000_profiles_and_post_delete.sql must already have been run.
--
-- HOW TO RUN
--   Dashboard -> SQL Editor -> + New query, paste this whole file, Run.
--   Safe to run again: steps that are already done are skipped.
-- =====================================================================

begin;

do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'posts' and column_name = 'author_avatar') then
    raise exception 'Run 20261211000000_profiles_and_post_delete.sql first (posts.author_avatar is missing)';
  end if;
end $$;

alter table public.posts
  add column if not exists search_text text
  generated always as (lower(coalesce(title, '') || ' ' || coalesce(content, ''))) stored;

create extension if not exists pg_trgm with schema extensions;

-- Use whichever schema pg_trgm lives in (it may have been enabled before).
do $$
declare
  trgm_schema text;
begin
  select n.nspname into trgm_schema
  from pg_extension e join pg_namespace n on n.oid = e.extnamespace
  where e.extname = 'pg_trgm';

  execute format(
    'create index if not exists posts_search_text_trgm_idx on public.posts using gin (search_text %I.gin_trgm_ops)',
    trgm_schema);
end $$;

-- Topic filter
create index if not exists posts_topic_created_idx on public.posts (topic, created_at desc);

commit;
