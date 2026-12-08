-- Speeds up the Community search box (title ILIKE '%term%') once there are
-- many posts. A trigram index lets Postgres use an index for "contains"
-- searches instead of scanning every row. Safe to run more than once.

create extension if not exists pg_trgm with schema extensions;

create index if not exists posts_title_trgm_idx
  on public.posts using gin (title extensions.gin_trgm_ops);
