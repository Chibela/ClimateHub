-- =====================================================================
-- Climate Hub: replace localStorage pseudo-auth + plaintext secret keys
-- with Supabase anonymous auth and Row Level Security (RLS).
--
-- BEFORE RUNNING
--   1. Dashboard -> Authentication -> Sign In / Providers ->
--      enable "Allow anonymous sign-ins".
--   2. Take a backup (Dashboard -> Database -> Backups, or `supabase db dump`).
--
-- HOW TO RUN
--   Paste into Dashboard -> SQL Editor and run, or `supabase db push`.
--   Everything runs in one transaction: if any step fails, nothing changes.
--
-- WHAT HAPPENS TO EXISTING DATA
--   * Old text user ids ("u_xxxx") are kept in `legacy_user_id` columns.
--     Old posts/comments become read-only (nobody owns them any more).
--   * `secret_key` columns are DROPPED (they were readable by anyone).
--   * Existing likes are kept and counted, but can't be un-liked.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 0. Preflight: stop early if the schema isn't what the app expects
-- ---------------------------------------------------------------------
do $$
declare
  missing text;
begin
  select string_agg(t.tbl || '.' || t.col, ', ') into missing
  from (values
    ('posts', 'id'), ('posts', 'title'), ('posts', 'content'), ('posts', 'image_url'),
    ('posts', 'flags'), ('posts', 'user_id'), ('posts', 'secret_key'),
    ('posts', 'referenced_post'), ('posts', 'created_at'),
    ('post_likes', 'post_id'), ('post_likes', 'user_id'),
    ('comments', 'id'), ('comments', 'post_id'), ('comments', 'content'),
    ('comments', 'user_id'), ('comments', 'secret_key')
  ) as t(tbl, col)
  where not exists (
    select 1 from information_schema.columns c
    where c.table_schema = 'public' and c.table_name = t.tbl and c.column_name = t.col
  );

  if missing is not null then
    raise exception 'Schema is not what this migration expects. Missing: % (already migrated?)', missing;
  end if;

  if (select data_type from information_schema.columns
      where table_schema = 'public' and table_name = 'posts' and column_name = 'flags') <> 'ARRAY' then
    raise exception 'posts.flags is not an array column; adjust the flags section of this migration';
  end if;
end $$;

-- Helper (temporary, dropped at end of session): add a foreign key if the
-- column has none yet and its type matches the referenced column.
-- Orphaned rows are deleted (or nulled for ON DELETE SET NULL) first.
create function pg_temp.ensure_post_fk(tbl text, col text, on_delete text)
returns void language plpgsql as $$
declare
  rel regclass := format('public.%I', tbl)::regclass;
  col_num smallint;
  col_type text;
  id_type text;
begin
  select attnum, format_type(atttypid, atttypmod) into col_num, col_type
  from pg_attribute where attrelid = rel and attname = col;

  select format_type(atttypid, atttypmod) into id_type
  from pg_attribute where attrelid = 'public.posts'::regclass and attname = 'id';

  if exists (select 1 from pg_constraint
             where conrelid = rel and contype = 'f' and col_num = any(conkey)) then
    return; -- already has a foreign key
  end if;

  if col_type is distinct from id_type then
    raise notice 'Skipping FK on %.%: type % does not match posts.id type %', tbl, col, col_type, id_type;
    return;
  end if;

  if on_delete = 'set null' then
    execute format(
      'update public.%I t set %I = null where %I is not null
         and not exists (select 1 from public.posts p where p.id = t.%I)', tbl, col, col, col);
  else
    execute format(
      'delete from public.%I t
        where not exists (select 1 from public.posts p where p.id = t.%I)', tbl, col);
  end if;

  execute format(
    'alter table public.%I add constraint %I foreign key (%I) references public.posts(id) on delete %s',
    tbl, tbl || '_' || col || '_fkey', col, on_delete);
end $$;

-- The old view selected posts.* (including secret_key). The new
-- posts.like_count column replaces it.
drop view if exists public.posts_with_like_counts;

-- ---------------------------------------------------------------------
-- 1. posts
-- ---------------------------------------------------------------------
alter table public.posts rename column user_id to legacy_user_id;
alter table public.posts alter column legacy_user_id drop not null;
alter table public.posts drop column secret_key;

alter table public.posts
  add column user_id uuid default auth.uid() references auth.users(id) on delete set null,
  add column like_count integer not null default 0,
  add column updated_at timestamptz;

update public.posts set flags = '{}' where flags is null;
alter table public.posts
  alter column flags set default '{}',
  alter column flags set not null;

-- NOT VALID = enforced for new/updated rows, existing rows aren't re-checked.
alter table public.posts
  add constraint posts_title_length check (char_length(title) between 1 and 200) not valid,
  add constraint posts_content_length check (char_length(content) <= 5000) not valid,
  add constraint posts_flags_allowed
    check (flags::text[] <@ array['Question', 'Opinion', 'Achievement', 'Tip']) not valid;

select pg_temp.ensure_post_fk('posts', 'referenced_post', 'set null');

-- ---------------------------------------------------------------------
-- 2. post_likes
-- ---------------------------------------------------------------------
-- If the old primary key includes user_id, drop it: new likes won't
-- have a legacy id, and old likes won't have a new one.
do $$
declare
  pk_name text;
begin
  select conname into pk_name
  from pg_constraint
  where conrelid = 'public.post_likes'::regclass and contype = 'p'
    and (select attnum from pg_attribute
         where attrelid = 'public.post_likes'::regclass and attname = 'user_id') = any(conkey);
  if pk_name is not null then
    execute format('alter table public.post_likes drop constraint %I', pk_name);
  end if;
end $$;

alter table public.post_likes rename column user_id to legacy_user_id;
alter table public.post_likes alter column legacy_user_id drop not null;
alter table public.post_likes
  add column user_id uuid default auth.uid() references auth.users(id) on delete cascade;

select pg_temp.ensure_post_fk('post_likes', 'post_id', 'cascade');

-- Realtime and deletes work best with a primary key.
do $$
begin
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.post_likes'::regclass and contype = 'p') then
    if exists (select 1 from information_schema.columns
               where table_schema = 'public' and table_name = 'post_likes' and column_name = 'id') then
      alter table public.post_likes add primary key (id);
    else
      alter table public.post_likes add column id bigint generated always as identity primary key;
    end if;
  end if;
end $$;

-- One like per user per post (legacy rows have NULL user_id and don't collide).
-- (Any old unique constraint now covers legacy_user_id and stays harmless.)
create unique index post_likes_one_per_user on public.post_likes (post_id, user_id);

-- Backfill counts from the existing likes.
update public.posts p
set like_count = (select count(*) from public.post_likes l where l.post_id = p.id);

-- ---------------------------------------------------------------------
-- 3. comments
-- ---------------------------------------------------------------------
alter table public.comments rename column user_id to legacy_user_id;
alter table public.comments alter column legacy_user_id drop not null;
alter table public.comments drop column secret_key;
alter table public.comments
  add column user_id uuid default auth.uid() references auth.users(id) on delete set null;
alter table public.comments
  add constraint comments_content_length check (char_length(content) between 1 and 2000) not valid;

select pg_temp.ensure_post_fk('comments', 'post_id', 'cascade');

-- ---------------------------------------------------------------------
-- 4. Triggers
-- ---------------------------------------------------------------------
-- Keep posts.like_count in sync. SECURITY DEFINER so it can update posts
-- even though users can't write like_count themselves.
create or replace function public.sync_post_like_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.posts set like_count = like_count + 1 where id = new.post_id;
  elsif tg_op = 'DELETE' then
    update public.posts set like_count = greatest(like_count - 1, 0) where id = old.post_id;
  end if;
  return null;
end $$;

revoke execute on function public.sync_post_like_count() from public, anon, authenticated;

create trigger post_likes_sync_like_count
after insert or delete on public.post_likes
for each row execute function public.sync_post_like_count();

-- Stamp updated_at when the author edits a post (not on like changes).
create or replace function public.set_post_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.title, new.content, new.image_url, new.flags)
     is distinct from (old.title, old.content, old.image_url, old.flags) then
    new.updated_at := now();
  end if;
  return new;
end $$;

create trigger posts_set_updated_at
before update on public.posts
for each row execute function public.set_post_updated_at();

-- ---------------------------------------------------------------------
-- 5. Row Level Security
-- ---------------------------------------------------------------------
-- Remove whatever policies existed before (likely "allow everything").
do $$
declare
  r record;
begin
  for r in
    select schemaname, tablename, policyname from pg_policies
    where schemaname = 'public' and tablename in ('posts', 'post_likes', 'comments')
  loop
    execute format('drop policy %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end $$;

alter table public.posts      enable row level security;
alter table public.post_likes enable row level security;
alter table public.comments   enable row level security;

-- posts
create policy "Posts are readable by everyone"
  on public.posts for select to anon, authenticated using (true);
create policy "Users create their own posts"
  on public.posts for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Users update their own posts"
  on public.posts for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Users delete their own posts"
  on public.posts for delete to authenticated using (user_id = (select auth.uid()));

-- post_likes
create policy "Likes are readable by everyone"
  on public.post_likes for select to anon, authenticated using (true);
create policy "Users add their own likes"
  on public.post_likes for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Users remove their own likes"
  on public.post_likes for delete to authenticated using (user_id = (select auth.uid()));

-- comments
create policy "Comments are readable by everyone"
  on public.comments for select to anon, authenticated using (true);
create policy "Users create their own comments"
  on public.comments for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Users delete their own comments"
  on public.comments for delete to authenticated using (user_id = (select auth.uid()));

-- Column-level privileges: RLS decides *which rows*, grants decide *which
-- columns*. This stops users setting like_count, created_at, legacy ids, etc.
revoke insert, update, delete, truncate on public.posts, public.post_likes, public.comments from anon;
revoke insert, update, truncate on public.posts, public.post_likes, public.comments from authenticated;

grant insert (title, content, image_url, flags, referenced_post, user_id) on public.posts to authenticated;
grant update (title, content, image_url, flags) on public.posts to authenticated;
grant insert (post_id, user_id) on public.post_likes to authenticated;
grant insert (post_id, content, user_id) on public.comments to authenticated;
grant delete on public.posts, public.post_likes, public.comments to authenticated;

-- ---------------------------------------------------------------------
-- 6. Realtime: the app listens to posts (incl. like_count) and comments
-- ---------------------------------------------------------------------
do $$
declare
  t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['posts', 'comments'] loop
      if not exists (select 1 from pg_publication_tables
                     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 7. Storage: users may only upload/delete inside "<their uid>/"
--    (Change 'post-images' below if VITE_SUPABASE_BUCKET is different.)
-- ---------------------------------------------------------------------
update storage.buckets
set public = true,
    file_size_limit = 5242880, -- 5 MB
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/gif', 'image/webp']
where id = 'post-images';

do $$
declare
  r record;
begin
  for r in
    select policyname from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and (coalesce(qual, '') || coalesce(with_check, '')) like '%post-images%'
  loop
    execute format('drop policy %I on storage.objects', r.policyname);
  end loop;
end $$;

create policy "Post images: upload to own folder"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'post-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Storage needs select + delete permission to remove a file.
create policy "Post images: read own folder"
  on storage.objects for select to authenticated
  using (bucket_id = 'post-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Post images: delete own files"
  on storage.objects for delete to authenticated
  using (bucket_id = 'post-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------------------------------------------------------------------
-- 8. Indexes for the feed, filters and lookups
-- ---------------------------------------------------------------------
create index if not exists posts_created_at_idx      on public.posts (created_at desc);
create index if not exists posts_like_count_idx      on public.posts (like_count desc);
create index if not exists posts_flags_idx           on public.posts using gin (flags);
create index if not exists posts_user_id_idx         on public.posts (user_id);
create index if not exists post_likes_user_id_idx    on public.post_likes (user_id);
create index if not exists comments_post_created_idx on public.comments (post_id, created_at);

commit;
