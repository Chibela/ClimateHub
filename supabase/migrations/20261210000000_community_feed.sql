-- =====================================================================
-- Climate Hub: Community feed (v2)
--
-- Adds what the new feed needs:
--   * posts:    optional title, topic, up to 4 photos (media), hashtags,
--               an anonymous alias ("Anonymous Fern") and comment_count
--   * comments: an anonymous alias and like_count
--   * comment_likes: one like per visitor per comment
--   * post_reports:  Spam / Off-topic / Harmful reports (write-only for
--                    visitors; read them in the Table Editor)
--
-- BEFORE RUNNING
--   20261208000000_anonymous_auth_rls.sql must already have been run.
--
-- HOW TO RUN
--   Paste into Dashboard -> SQL Editor and click Run, or `supabase db push`.
--   Everything runs in one transaction: if any step fails, nothing changes.
--
-- EXISTING DATA
--   Old posts and comments keep their text, images and likes. Each one
--   gets its own random alias, and hashtags/comment counts are backfilled.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 0. Preflight
-- ---------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'posts' and column_name = 'like_count') then
    raise exception 'Run 20261208000000_anonymous_auth_rls.sql first (posts.like_count is missing)';
  end if;

  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'posts' and column_name = 'alias') then
    raise exception 'This migration has already been run (posts.alias exists)';
  end if;

  -- comment_likes needs a foreign key to comments.id
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.comments'::regclass and contype in ('p', 'u')
      and conkey = array[(select attnum from pg_attribute
                          where attrelid = 'public.comments'::regclass and attname = 'id')]
  ) then
    raise exception 'comments.id has no primary key or unique constraint';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 1. Helper functions
-- ---------------------------------------------------------------------
-- A random nature alias. Assigned by the database so nobody can pick
-- someone else's alias.
create function public.random_alias()
returns text
language sql
volatile
set search_path = ''
as $$
  select 'Anonymous ' || (array[
    'Fern', 'Moss', 'Willow', 'Cedar', 'Maple', 'Birch', 'Clover', 'Juniper', 'Sage', 'Aspen',
    'Heron', 'Otter', 'Wren', 'Kestrel', 'Sparrow', 'Robin', 'Badger', 'Lynx', 'Puffin', 'Falcon',
    'Coral', 'Pebble', 'River', 'Meadow', 'Lichen', 'Acorn', 'Thistle', 'Bramble', 'Tide', 'Ember'
  ])[1 + floor(random() * 30)::int];
$$;

-- "#Solar power and #solar panels" -> {solar}. Lower-cased, no duplicates.
create function public.extract_hashtags(body text)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select coalesce(array_agg(distinct lower(m[1])), '{}')
  from regexp_matches(coalesce(body, ''), '#(\w+)', 'g') as m;
$$;

-- ---------------------------------------------------------------------
-- 2. posts
-- ---------------------------------------------------------------------
-- The feed's composer has a single text box, so titles become optional.
alter table public.posts alter column title drop not null;
alter table public.posts drop constraint if exists posts_title_length;

-- A volatile default is evaluated per row, so each existing post gets
-- its own alias.
alter table public.posts
  add column topic         text,
  add column media         jsonb   not null default '[]'::jsonb,
  add column hashtags      text[]  not null default '{}',
  add column alias         text    not null default public.random_alias(),
  add column comment_count integer not null default 0;

alter table public.posts
  add constraint posts_title_length
    check (title is null or char_length(title) between 1 and 200) not valid,
  add constraint posts_topic_allowed
    check (topic is null or topic in ('Cleanup', 'Solar', 'Recycling', 'Trees', 'Transport', 'Food')),
  -- media = [{"url": "https://...", "alt": "..."}], at most 4 photos
  add constraint posts_media_shape
    check (
      jsonb_typeof(media) = 'array'
      and jsonb_array_length(media) <= 4
      and octet_length(media::text) <= 8000
      and not jsonb_path_exists(
        media,
        '$[*] ? (!(exists(@.url)) || !(@.url.type() == "string") || !(@.url like_regex "^https://"))'
      )
    ),
  -- A post needs some text or at least one photo.
  add constraint posts_not_empty
    check (
      coalesce(char_length(btrim(title)), 0) + coalesce(char_length(btrim(content)), 0) > 0
      or jsonb_array_length(media) > 0
    ) not valid;

-- Hashtags are worked out by the database from the text.
create function public.set_post_hashtags()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.hashtags := public.extract_hashtags(coalesce(new.title, '') || ' ' || coalesce(new.content, ''));
  return new;
end $$;

create trigger posts_set_hashtags
before insert or update of title, content on public.posts
for each row execute function public.set_post_hashtags();

update public.posts
set hashtags = public.extract_hashtags(coalesce(title, '') || ' ' || coalesce(content, ''));

-- Count topic and photo edits as edits too.
create or replace function public.set_post_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.title, new.content, new.image_url, new.flags, new.topic, new.media)
     is distinct from (old.title, old.content, old.image_url, old.flags, old.topic, old.media) then
    new.updated_at := now();
  end if;
  return new;
end $$;

-- Keep posts.comment_count in sync (same pattern as like_count).
create function public.sync_post_comment_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.posts set comment_count = comment_count + 1 where id = new.post_id;
  elsif tg_op = 'DELETE' then
    update public.posts set comment_count = greatest(comment_count - 1, 0) where id = old.post_id;
  end if;
  return null;
end $$;

revoke execute on function public.sync_post_comment_count() from public, anon, authenticated;

create trigger comments_sync_comment_count
after insert or delete on public.comments
for each row execute function public.sync_post_comment_count();

update public.posts p
set comment_count = (select count(*) from public.comments c where c.post_id = p.id);

-- Visitors may set topic and media on their own posts (RLS still
-- limits which rows). alias, hashtags and the counts stay server-only.
grant insert (topic, media) on public.posts to authenticated;
grant update (topic, media) on public.posts to authenticated;

-- ---------------------------------------------------------------------
-- 3. comments
-- ---------------------------------------------------------------------
alter table public.comments
  add column alias      text    not null default public.random_alias(),
  add column like_count integer not null default 0;

-- ---------------------------------------------------------------------
-- 4. comment_likes (comment_id matches the type of comments.id)
-- ---------------------------------------------------------------------
do $$
declare
  id_type text;
begin
  select format_type(atttypid, atttypmod) into id_type
  from pg_attribute where attrelid = 'public.comments'::regclass and attname = 'id';

  execute format($f$
    create table public.comment_likes (
      id         bigint generated always as identity primary key,
      comment_id %s not null references public.comments(id) on delete cascade,
      user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
      created_at timestamptz not null default now(),
      unique (comment_id, user_id)
    )$f$, id_type);
end $$;

create function public.sync_comment_like_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.comments set like_count = like_count + 1 where id = new.comment_id;
  elsif tg_op = 'DELETE' then
    update public.comments set like_count = greatest(like_count - 1, 0) where id = old.comment_id;
  end if;
  return null;
end $$;

revoke execute on function public.sync_comment_like_count() from public, anon, authenticated;

create trigger comment_likes_sync_like_count
after insert or delete on public.comment_likes
for each row execute function public.sync_comment_like_count();

alter table public.comment_likes enable row level security;

create policy "Comment likes are readable by everyone"
  on public.comment_likes for select to anon, authenticated using (true);
create policy "Users add their own comment likes"
  on public.comment_likes for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Users remove their own comment likes"
  on public.comment_likes for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.comment_likes from anon, authenticated;
grant select on public.comment_likes to anon, authenticated;
grant insert (comment_id, user_id) on public.comment_likes to authenticated;
grant delete on public.comment_likes to authenticated;

-- ---------------------------------------------------------------------
-- 5. post_reports (post_id matches the type of posts.id)
-- ---------------------------------------------------------------------
do $$
declare
  id_type text;
begin
  select format_type(atttypid, atttypmod) into id_type
  from pg_attribute where attrelid = 'public.posts'::regclass and attname = 'id';

  execute format($f$
    create table public.post_reports (
      id         bigint generated always as identity primary key,
      post_id    %s not null references public.posts(id) on delete cascade,
      user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
      reason     text not null check (reason in ('spam', 'off_topic', 'harmful')),
      created_at timestamptz not null default now(),
      unique (post_id, user_id)
    )$f$, id_type);
end $$;

alter table public.post_reports enable row level security;

-- Visitors can file a report but never read reports (yours or anyone's).
create policy "Users file their own reports"
  on public.post_reports for insert to authenticated with check (user_id = (select auth.uid()));

revoke all on public.post_reports from anon, authenticated;
grant insert (post_id, reason, user_id) on public.post_reports to authenticated;

-- ---------------------------------------------------------------------
-- 6. Indexes
-- ---------------------------------------------------------------------
create index posts_hashtags_idx         on public.posts using gin (hashtags);
create index comment_likes_user_id_idx  on public.comment_likes (user_id);
create index post_reports_post_id_idx   on public.post_reports (post_id);

commit;
