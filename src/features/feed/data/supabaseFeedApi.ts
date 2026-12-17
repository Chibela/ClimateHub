import { STORAGE_BUCKET, supabase } from "@/lib/supabaseClient";
import { fetchLikedPostIds, setLike } from "@/lib/likes";
import { removePostImage, uploadPostImage } from "@/lib/storage";
import type { Comment, FeedApi, Id, Post, Profile } from "../types";
import { AliasTakenError } from "../lib/alias";

/**
 * Supabase backend. Needs supabase/migrations/20261210000000_community_feed.sql.
 * Each visitor has an anonymous Supabase session (see AuthProvider), so
 * "one like per browser" is enforced by the database.
 */

// user_id is deliberately not selected: is_mine (computed by the
// database) is all the feed needs to know about authorship.
const POST_COLUMNS =
  "id, title, content, image_url, media, flags, topic, hashtags, alias, author_avatar, created_at, like_count, comment_count, is_mine";
const COMMENT_COLUMNS = "id, post_id, content, alias, author_avatar, created_at, like_count";
const PROFILE_COLUMNS = "alias, bio, avatar_path";

interface ProfileRow {
  alias: string | null;
  bio: string | null;
  avatar_path: string | null;
}

interface PostRow {
  id: Id;
  title: string | null;
  content: string | null;
  image_url: string | null;
  media: { url: string; alt?: string }[] | null;
  flags: string[] | null;
  topic: string | null;
  hashtags: string[] | null;
  alias: string | null;
  author_avatar: string | null;
  created_at: string;
  like_count: number | null;
  comment_count: number | null;
  /** From the is_mine() computed field (REST reads). */
  is_mine?: boolean;
  /** Present on Realtime rows, which carry the whole row. */
  user_id?: string | null;
}

interface CommentRow {
  id: Id;
  post_id: Id;
  content: string;
  alias: string | null;
  author_avatar: string | null;
  created_at: string;
  like_count: number | null;
}

/** Storage path -> public URL (pictures live in the public post-images bucket). */
function avatarUrl(path: string | null | undefined): string | null {
  return path ? db().storage.from(STORAGE_BUCKET).getPublicUrl(path).data.publicUrl : null;
}

function rowToProfile(row: ProfileRow | null): Profile {
  return { alias: row?.alias ?? null, bio: row?.bio ?? null, avatarUrl: avatarUrl(row?.avatar_path) };
}

function db() {
  if (!supabase) throw new Error("Supabase is not configured");
  return supabase;
}

// Last known session user, for Realtime rows (which have no is_mine).
let knownUserId: string | null = null;

async function currentUserId(): Promise<string | null> {
  const { data } = await db().auth.getSession();
  knownUserId = data.session?.user.id ?? null;
  return knownUserId;
}

async function requireUserId(): Promise<string> {
  const id = await currentUserId();
  if (!id) throw new Error("You're not connected yet. Please refresh and try again.");
  return id;
}

// Treat % _ \ in the search box as literal characters, not wildcards.
// (PostgREST also reads * as a wildcard, so it's escaped too.)
const escapeLike = (s: string) => s.replace(/[\\%_*]/g, (c) => "\\" + c);

// 23505 = unique violation, e.g. already liked in another tab.
const isDuplicate = (error: { code?: string } | null) => error?.code === "23505";

export function rowToPost(row: PostRow, likedByMe = false): Post {
  // Older posts have a title and a single image_url.
  const media =
    row.media && row.media.length > 0
      ? row.media.map((m) => ({ url: m.url, alt: m.alt ?? "" }))
      : row.image_url
        ? [{ url: row.image_url, alt: row.title ?? "" }]
        : [];
  return {
    id: row.id,
    alias: row.alias ?? "Anonymous",
    avatarUrl: avatarUrl(row.author_avatar),
    text: [row.title, row.content].filter(Boolean).join("\n\n"),
    topic: row.topic ?? row.flags?.[0] ?? null,
    hashtags: row.hashtags ?? [],
    media,
    createdAt: row.created_at,
    likeCount: row.like_count ?? 0,
    commentCount: row.comment_count ?? 0,
    likedByMe,
    isMine: row.is_mine ?? (knownUserId !== null && row.user_id === knownUserId),
  };
}

function rowToComment(row: CommentRow, likedByMe = false): Comment {
  return {
    id: row.id,
    postId: row.post_id,
    alias: row.alias ?? "Anonymous",
    avatarUrl: avatarUrl(row.author_avatar),
    text: row.content,
    createdAt: row.created_at,
    likeCount: row.like_count ?? 0,
    likedByMe,
  };
}

async function likedCommentIds(userId: string | null, ids: Id[]): Promise<Set<Id>> {
  if (!userId || ids.length === 0) return new Set();
  const { data, error } = await db()
    .from("comment_likes")
    .select("comment_id")
    .eq("user_id", userId)
    .in("comment_id", ids);
  if (error) throw error;
  return new Set((data as { comment_id: Id }[]).map((r) => r.comment_id));
}

export const supabaseFeedApi: FeedApi = {
  async listPosts({ hashtag, search, topic, offset, limit }) {
    // Ask for one extra row to learn whether there's another page.
    let query = db()
      .from("posts")
      .select(POST_COLUMNS)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(offset, offset + limit);
    if (hashtag) query = query.contains("hashtags", [hashtag]);
    if (topic) query = query.eq("topic", topic);
    // search_text is lower-cased title + text (see the 2026-12-11 migration).
    if (search) query = query.ilike("search_text", `%${escapeLike(search.toLowerCase())}%`);

    const [{ data, error }, userId] = await Promise.all([query, currentUserId()]);
    if (error) throw error;

    const rows = (data as unknown as PostRow[]).slice(0, limit);
    const liked: Set<Id> =
      userId && rows.length > 0 ? await fetchLikedPostIds(userId, rows.map((r) => r.id)) : new Set();
    return {
      posts: rows.map((r) => rowToPost(r, liked.has(r.id))),
      hasMore: (data?.length ?? 0) > limit,
    };
  },

  async createPost({ text, topic, photos }) {
    const userId = await requireUserId();
    const uploaded: string[] = [];
    try {
      for (const photo of photos) uploaded.push(await uploadPostImage(photo.file, userId));
      const media = photos.map((p, i) => ({ url: uploaded[i], alt: p.alt.trim() }));

      // alias, hashtags, user_id and the counts are filled in by the database.
      const { data, error } = await db()
        .from("posts")
        .insert({ content: text.trim() || null, topic, media })
        .select(POST_COLUMNS)
        .single();
      if (error) throw error;
      return rowToPost(data as unknown as PostRow);
    } catch (err) {
      await Promise.all(uploaded.map((url) => removePostImage(url))); // don't leave orphaned files
      throw err;
    }
  },

  async setPostLike(postId, liked) {
    await setLike(postId, await requireUserId(), liked);
  },

  async listComments(postId, limit) {
    let query = db()
      .from("comments")
      .select(COMMENT_COLUMNS)
      .eq("post_id", postId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false });
    if (limit) query = query.limit(limit);

    const [{ data, error }, userId] = await Promise.all([query, currentUserId()]);
    if (error) throw error;

    const rows = (data as unknown as CommentRow[]).reverse();
    const liked = await likedCommentIds(userId, rows.map((r) => r.id));
    return rows.map((r) => rowToComment(r, liked.has(r.id)));
  },

  async addComment(postId, text) {
    await requireUserId();
    const { data, error } = await db()
      .from("comments")
      .insert({ post_id: postId, content: text.trim() })
      .select(COMMENT_COLUMNS)
      .single();
    if (error) throw error;
    return rowToComment(data as unknown as CommentRow);
  },

  async setCommentLike(commentId, liked) {
    const userId = await requireUserId();
    const { error } = liked
      ? await db().from("comment_likes").insert({ comment_id: commentId })
      : await db().from("comment_likes").delete().match({ comment_id: commentId, user_id: userId });
    if (error && !(liked && isDuplicate(error))) throw error;
  },

  async reportPost(postId, reason) {
    await requireUserId();
    const { error } = await db().from("post_reports").insert({ post_id: postId, reason });
    // Reporting the same post twice counts as success.
    if (error && !isDuplicate(error)) throw error;
  },

  async deletePost(post) {
    await requireUserId();
    // RLS only lets the author delete; zero rows back means "not yours".
    const { data, error } = await db().from("posts").delete().eq("id", post.id).select("id");
    if (error) throw error;
    if (!data || data.length === 0) throw new Error("Only the author can delete this post.");
    // Comments, likes and reports go with it (ON DELETE CASCADE).
    await Promise.all(post.media.map((m) => removePostImage(m.url)));
  },

  async getMyProfile() {
    const userId = await currentUserId();
    if (!userId) return { alias: null, bio: null, avatarUrl: null };
    const { data, error } = await db()
      .from("profiles")
      .select(PROFILE_COLUMNS)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw error;
    return rowToProfile(data as ProfileRow | null);
  },

  async saveMyProfile({ alias, bio, avatar }) {
    const userId = await requireUserId();
    const changes: Partial<ProfileRow> = { alias, bio };

    // New pictures go in the visitor's own folder. Old ones are kept:
    // earlier posts still show them.
    let uploaded: string | null = null;
    if (avatar) {
      const ext = avatar.type === "image/png" ? "png" : avatar.type === "image/jpeg" ? "jpg" : "webp";
      uploaded = `${userId}/avatar-${crypto.randomUUID()}.${ext}`;
      const { error } = await db()
        .storage.from(STORAGE_BUCKET)
        .upload(uploaded, avatar, { cacheControl: "31536000", upsert: false, contentType: avatar.type });
      if (error) throw error;
      changes.avatar_path = uploaded;
    } else if (avatar === null) {
      changes.avatar_path = null;
    }

    try {
      // Update the row if it exists, otherwise create it (user_id comes from the session).
      const updated = await db().from("profiles").update(changes).eq("user_id", userId).select(PROFILE_COLUMNS);
      let error = updated.error;
      let row = (updated.data?.[0] as ProfileRow | undefined) ?? null;
      if (!error && !row) {
        const inserted = await db().from("profiles").insert(changes).select(PROFILE_COLUMNS).single();
        error = inserted.error;
        row = inserted.data as ProfileRow | null;
      }
      if (isDuplicate(error)) throw new AliasTakenError();
      if (error) throw error;
      return rowToProfile(row);
    } catch (err) {
      if (uploaded) await db().storage.from(STORAGE_BUCKET).remove([uploaded]);
      throw err;
    }
  },

  subscribe(onChange) {
    const client = db();
    const channel = client
      .channel(`feed-${crypto.randomUUID()}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "posts" }, (payload) => {
        if (payload.eventType === "INSERT") onChange({ type: "insert", post: rowToPost(payload.new as PostRow) });
        else if (payload.eventType === "UPDATE") onChange({ type: "update", post: rowToPost(payload.new as PostRow) });
        else if (payload.eventType === "DELETE") onChange({ type: "delete", id: (payload.old as { id: Id }).id });
      })
      .subscribe();
    return () => {
      client.removeChannel(channel);
    };
  },
};
