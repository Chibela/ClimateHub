import React, { useCallback, useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabaseClient";
import { setLike, fetchLikedPostIds } from "../lib/likes";
import { removePostImage } from "../lib/storage";
import { useAuth } from "../auth/context";
import LoadingSpinner from "../components/LoadingSpinner";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";

dayjs.extend(relativeTime);

// Keyed by id so all state resets when navigating between posts.
export default function PostPageRoute() {
  const { id } = useParams();
  return <PostPage key={id} id={id} />;
}

function authorLabel(row, user) {
  if (user && row.user_id === user.id) return "You";
  if (row.alias) return row.alias;
  if (row.user_id) return `Member ${row.user_id.slice(0, 6)}`;
  return row.legacy_user_id || "Anonymous";
}

/** Photos from the feed (media) or the older single image_url. */
function postImages(post) {
  if (Array.isArray(post.media) && post.media.length > 0) return post.media;
  return post.image_url ? [{ url: post.image_url, alt: post.title || "" }] : [];
}

function PostPage({ id }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [post, setPost] = useState(null);
  const [status, setStatus] = useState(supabase ? "loading" : "error"); // loading | ready | notfound | error
  const [comments, setComments] = useState([]);
  const [liked, setLiked] = useState(false);
  const [likeBusy, setLikeBusy] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editContent, setEditContent] = useState("");
  const [saving, setSaving] = useState(false);

  const isOwner = Boolean(user && post && post.user_id === user.id);

  const loadComments = useCallback(async () => {
    const { data, error } = await supabase
      .from("comments")
      .select("*")
      .eq("post_id", id)
      .order("created_at", { ascending: true });
    if (error) console.error(error);
    else setComments(data);
  }, [id]);

  // Post + comments + realtime updates for this post only.
  useEffect(() => {
    if (!supabase) return;
    let active = true;

    supabase
      .from("posts")
      .select("*")
      .eq("id", id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          console.error(error);
          // 22P02 = malformed id in the URL
          setStatus(error.code === "22P02" ? "notfound" : "error");
        } else if (!data) {
          setStatus("notfound");
        } else {
          setPost(data);
          setStatus("ready");
        }
      });
    loadComments();

    // Note: Supabase can't filter DELETE events, so those are matched by id.
    const channel = supabase
      .channel(`post-${id}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "posts", filter: `id=eq.${id}` }, ({ new: row }) =>
        setPost(row)
      )
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "posts" }, ({ old }) => {
        if (String(old.id) === String(id)) {
          setPost(null);
          setStatus("notfound");
        }
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "comments", filter: `post_id=eq.${id}` }, () =>
        loadComments()
      )
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "comments" }, ({ old }) =>
        setComments((cs) => cs.filter((c) => c.id !== old.id))
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [id, loadComments]);

  // Has the current user liked this post?
  useEffect(() => {
    if (!supabase || !user || !post) return;
    let active = true;
    fetchLikedPostIds(user.id, [post.id])
      .then((ids) => active && setLiked(ids.has(post.id)))
      .catch((err) => console.error(err));
    return () => {
      active = false;
    };
  }, [user, post?.id]); // eslint-disable-line react-hooks/exhaustive-deps -- only refetch when the post changes, not on every like_count update

  async function toggleLike() {
    if (!user || !post || likeBusy) return;
    const like = !liked;
    const bump = (d) => setPost((p) => p && { ...p, like_count: (p.like_count ?? 0) + d });

    setLikeBusy(true);
    setLiked(like);
    bump(like ? 1 : -1);
    try {
      await setLike(post.id, user.id, like);
    } catch (err) {
      console.error(err);
      setLiked(!like);
      bump(like ? -1 : 1);
      alert("Couldn't update your like. Please try again.");
    } finally {
      setLikeBusy(false);
    }
  }

  function startEditing() {
    setEditTitle(post.title || "");
    setEditContent(post.content || "");
    setEditing(true);
  }

  async function handleSaveEdit() {
    if (!editTitle.trim() && !editContent.trim() && postImages(post).length === 0) {
      return alert("A post needs some text or a photo");
    }
    setSaving(true);
    const { data, error } = await supabase
      .from("posts")
      .update({ title: editTitle.trim() || null, content: editContent.trim() || null })
      .eq("id", post.id)
      .select();
    setSaving(false);

    if (error) return alert("Couldn't save: " + error.message);
    if (!data.length) return alert("Only the author can edit this post.");
    setPost(data[0]);
    setEditing(false);
  }

  async function handleDeletePost() {
    if (!confirm("Delete this post? This can't be undone.")) return;
    const { data, error } = await supabase.from("posts").delete().eq("id", post.id).select("id");
    if (error) return alert("Couldn't delete: " + error.message);
    if (!data.length) return alert("Only the author can delete this post.");

    await removePostImage(post.image_url);
    navigate("/community");
  }

  async function handleAddComment(e) {
    e.preventDefault();
    if (!commentText.trim()) return;
    if (!user) return alert("You're not signed in yet. Please refresh and try again.");

    const { error } = await supabase.from("comments").insert({ post_id: post.id, content: commentText.trim() });
    if (error) return alert("Error adding comment: " + error.message);
    setCommentText("");
    loadComments();
  }

  async function handleDeleteComment(c) {
    if (!confirm("Delete your comment?")) return;
    const { error } = await supabase.from("comments").delete().eq("id", c.id);
    if (error) return alert("Couldn't delete comment: " + error.message);
    setComments((cs) => cs.filter((x) => x.id !== c.id));
  }

  if (status === "loading") return <LoadingSpinner size={40} />;
  if (status !== "ready" || !post) {
    return (
      <div className="post-page-container">
        <h2 className="post-page-title">{status === "notfound" ? "Post not found" : "Couldn't load this post"}</h2>
        <p className="post-page-content">
          {status === "notfound" ? "It may have been deleted." : "Please check your connection and try again."}{" "}
          <Link to="/community">Back to the community feed</Link>
        </p>
      </div>
    );
  }

  return (
    <div className="post-page-container">
      {post.referenced_post && (
        <div className="post-page-referenced">Repost of: <Link to={`/post/${post.referenced_post}`}>{post.referenced_post}</Link></div>
      )}

      <div className="post-page-header">
        <div>
          <h2 className="post-page-title">{post.title || `Post by ${authorLabel(post, user)}`}</h2>
          <div className="post-page-meta">
            {authorLabel(post, user)} • {dayjs(post.created_at).format("MMM D, YYYY h:mm A")}
            {post.updated_at && " (edited)"} • {post.like_count ?? 0} ❤️
          </div>
          {post.flags && post.flags.length > 0 && (<div className="post-page-flags">{post.flags.join(" • ")}</div>)}
        </div>

        <div className="post-page-actions">
          <button
            onClick={toggleLike}
            disabled={!user || likeBusy}
            className="btn"
            style={{ background: liked ? "#fecaca" : "#e5e7eb", color: "#1a2e2a" }}
          >
            {liked ? "❤️ Liked" : "🤍 Like"}
          </button>
          {isOwner && (
            <button onClick={() => (editing ? setEditing(false) : startEditing())} className="btn-edit">
              {editing ? "Cancel" : "Edit"}
            </button>
          )}
        </div>
      </div>

      {postImages(post).map((m, i) => (
        <img key={i} src={m.url} alt={m.alt || "Photo shared with this post"} className="post-page-image" />
      ))}

      {!editing ? <p className="post-page-content">{post.content}</p> : (
        <div className="post-page-edit-form">
          <input value={editTitle} onChange={e => setEditTitle(e.target.value)} maxLength={200} placeholder="Title (optional)" />
          <textarea value={editContent} onChange={e => setEditContent(e.target.value)} rows={4} maxLength={5000} />
          <div className="post-page-edit-actions">
            <button onClick={handleSaveEdit} disabled={saving} className="btn-save">{saving ? "Saving..." : "Save"}</button>
          </div>
        </div>
      )}

      <div className="post-page-comments">
        <h3>Comments</h3>
        <div className="post-page-comments-list">
          {comments.length === 0 && <div className="post-page-comments-empty">No comments yet.</div>}
          {comments.map(c => (
            <div key={c.id} className="comment-item">
              <div className="comment-item-meta">
                <div>{authorLabel(c, user)}</div>
                <div>{dayjs(c.created_at).format("MMM D, YYYY h:mm A")}</div>
              </div>
              <div className="comment-item-text">{c.content}</div>
              {user && c.user_id === user.id && (
                <div className="post-page-add-comment-actions">
                  <button onClick={() => handleDeleteComment(c)} className="comment-item-delete">Delete</button>
                </div>
              )}
            </div>
          ))}
        </div>

        <form onSubmit={handleAddComment} className="post-page-add-comment">
          <textarea value={commentText} onChange={e => setCommentText(e.target.value)} rows={3} maxLength={2000} placeholder="Add a supportive comment..."></textarea>
          <div className="post-page-add-comment-actions">
            <button className="btn-submit" disabled={!user || !commentText.trim()}>Post Comment</button>
          </div>
        </form>
      </div>

      {isOwner && (
        <div className="post-page-delete-actions">
          <button onClick={handleDeletePost} className="btn-delete">Delete Post</button>
        </div>
      )}
    </div>
  );
}
