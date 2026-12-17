-- =====================================================================
-- Climate Hub: anonymous profiles + "is this my post?"
--
--   * profiles: each visitor can set an alias, a profile picture and a
--     short bio. No accounts: the profile belongs to the anonymous
--     session in their browser.
--     New posts and comments copy the alias and picture at the moment
--     they're published; older ones keep what they were posted with.
--     Visitors without an alias keep getting a random "Anonymous ..."
--     name per post.
--   * is_mine: a computed field the feed selects to show "Delete" on
--     the visitor's own posts, without downloading anyone's user_id.
--
-- Search for the feed lives in 20261212000000_post_search.sql.
--
-- BEFORE RUNNING
--   20261210000000_community_feed.sql must already have been run.
--
-- HOW TO RUN
--   Dashboard -> SQL Editor -> + New query, paste this whole file, Run.
--   Runs in one transaction: if any step fails, nothing changes.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 0. Preflight
-- ---------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'posts' and column_name = 'alias') then
    raise exception 'Run 20261210000000_community_feed.sql first (posts.alias is missing)';
  end if;

  if to_regclass('public.profiles') is not null then
    raise exception 'public.profiles already exists (already run, or a table with that name is in use)';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 1. profiles: one per anonymous visitor
-- ---------------------------------------------------------------------
create table public.profiles (
  user_id     uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  -- null = random "Anonymous ..." name on each post
  alias       text,
  bio         text,
  -- storage path inside the post-images bucket: "<user_id>/<file>"
  avatar_path text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),

  constraint profiles_alias_length check (alias is null or char_length(alias) between 2 and 30),
  -- letters, numbers, spaces and . _ ' -   (no leading/trailing or double spaces)
  constraint profiles_alias_chars check (
    alias is null or (alias ~ '^[\w .''-]+$' and alias = btrim(alias) and alias !~ '\s{2,}')
  ),
  -- Keep "Anonymous ..." for random names, and don't let anyone pose as staff.
  constraint profiles_alias_reserved check (
    alias is null or (
      lower(alias) not like 'anonymous%'
      and lower(alias) not in ('admin', 'administrator', 'moderator', 'mod', 'staff', 'support',
                               'climate hub', 'climatehub', 'you', 'deleted')
    )
  ),
  constraint profiles_bio_length check (bio is null or char_length(bio) between 1 and 160),
  -- Pictures must be the visitor's own upload in our bucket (no outside URLs).
  constraint profiles_avatar_path check (
    avatar_path is null or (
      avatar_path like user_id::text || '/%'
      and avatar_path !~ '\.\.'
      and char_length(avatar_path) <= 200
    )
  )
);

-- Two people can't hold the same alias at the same time (any letter case).
create unique index profiles_alias_unique on public.profiles (lower(alias)) where alias is not null;

create function public.set_profile_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_profile_updated_at();

alter table public.profiles enable row level security;

-- Visitors only ever see and change their own profile row. (Others see
-- the alias and picture copied onto posts, never the row itself.)
create policy "Users read their own profile"
  on public.profiles for select to authenticated using (user_id = (select auth.uid()));
create policy "Users create their own profile"
  on public.profiles for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Users change their own profile"
  on public.profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Users remove their own profile"
  on public.profiles for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.profiles from anon, authenticated;
grant select, delete on public.profiles to authenticated;
grant insert (alias, bio, avatar_path) on public.profiles to authenticated;
grant update (alias, bio, avatar_path) on public.profiles to authenticated;

-- ---------------------------------------------------------------------
-- 2. New posts and comments carry the author's alias and picture
-- ---------------------------------------------------------------------
alter table public.posts    add column author_avatar text;
alter table public.comments add column author_avatar text;

-- Runs after the column default (a random "Anonymous ..." name), and
-- only on INSERT, so profile changes never rewrite older posts.
-- Visitors can't write alias or author_avatar themselves (no grant).
create function public.apply_author_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  chosen_alias  text;
  chosen_avatar text;
begin
  select p.alias, p.avatar_path into chosen_alias, chosen_avatar
  from public.profiles p where p.user_id = new.user_id;

  if chosen_alias is not null then
    new.alias := chosen_alias;
  end if;
  new.author_avatar := chosen_avatar;
  return new;
end $$;

revoke execute on function public.apply_author_profile() from public, anon, authenticated;

create trigger posts_apply_author_profile
before insert on public.posts
for each row execute function public.apply_author_profile();

create trigger comments_apply_author_profile
before insert on public.comments
for each row execute function public.apply_author_profile();

-- ---------------------------------------------------------------------
-- 3. posts.is_mine: computed field for the API (select=...,is_mine)
-- ---------------------------------------------------------------------
create function public.is_mine(public.posts)
returns boolean
language sql
stable
set search_path = ''
as $$
  select $1.user_id is not null and $1.user_id = auth.uid();
$$;

commit;
