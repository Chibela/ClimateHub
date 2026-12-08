import React, { useState } from "react";
import { Link } from "react-router-dom";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";

dayjs.extend(relativeTime);

/**
 * Presentational card. Like state lives in the parent so the feed can load
 * "which posts have I liked" in a single query.
 */
export default function PostCard({ post, liked, onToggleLike, showContent = false }) {
  const [busy, setBusy] = useState(false);
  const likeCount = post.like_count ?? 0;

  async function handleLike() {
    if (!onToggleLike || busy) return;
    setBusy(true);
    try {
      await onToggleLike(post);
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="post-card">
      <div className="post-card-header">
        <div className="post-card-content">
          <Link to={`/post/${post.id}`} className="post-card-title">
            {post.title}
          </Link>
          <div className="post-card-meta">{dayjs(post.created_at).fromNow()} • {likeCount} ❤️</div>
          {post.flags && post.flags.length > 0 && <div className="post-card-flags">{post.flags.join(" • ")}</div>}
          {showContent && post.content && <p className="post-card-text">{post.content}</p>}
        </div>

        {post.image_url && showContent && (
          <img src={post.image_url} alt={post.title} className="post-card-image" />
        )}
      </div>

      <div className="post-card-footer">
        <button
          onClick={handleLike}
          disabled={!onToggleLike || busy}
          className="btn"
          style={{ background: liked ? "#fecaca" : "#e5e7eb", color: "#1a2e2a" }}
        >
          {liked ? "❤️ Liked" : "🤍 Like"} ({likeCount})
        </button>
        <Link to={`/post/${post.id}`} className="post-card-footer-link">View</Link>
      </div>
    </article>
  );
}
