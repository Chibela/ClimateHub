import { supabase } from "./supabaseClient";

/**
 * Like or unlike a post as the signed-in user. The database fills in
 * user_id from the session and keeps posts.like_count in sync.
 */
export async function setLike(postId, userId, like) {
  const { error } = like
    ? await supabase.from("post_likes").insert({ post_id: postId })
    : await supabase.from("post_likes").delete().match({ post_id: postId, user_id: userId });

  // 23505 = unique violation: already liked (e.g. in another tab).
  if (error && !(like && error.code === "23505")) throw error;
}

/** Set of post ids the user has liked (optionally limited to some posts). */
export async function fetchLikedPostIds(userId, postIds) {
  let query = supabase.from("post_likes").select("post_id").eq("user_id", userId);
  if (postIds) query = query.in("post_id", postIds);
  const { data, error } = await query;
  if (error) throw error;
  return new Set(data.map((r) => r.post_id));
}
