import React, { useEffect, useState, useMemo } from "react";
import { supabase } from "../lib/supabaseClient";
import { setLike, fetchLikedPostIds } from "../lib/likes";
import { useAuth } from "../auth/context";
import LoadingSpinner from "../components/LoadingSpinner";
import PostCard from "../components/PostCard";

// Apply a Realtime change to the local list instead of refetching everything.
function applyChange(posts, { eventType, new: row, old }) {
  if (eventType === "INSERT") return [row, ...posts.filter((p) => p.id !== row.id)];
  if (eventType === "UPDATE") return posts.map((p) => (p.id === row.id ? row : p));
  if (eventType === "DELETE") return posts.filter((p) => p.id !== old.id);
  return posts;
}

function withToggled(set, id, on) {
  const next = new Set(set);
  if (on) next.add(id);
  else next.delete(id);
  return next;
}

export default function Community() {
  const { user } = useAuth();
  const [posts, setPosts] = useState([]);
  const [likedIds, setLikedIds] = useState(() => new Set());
  const [loading, setLoading] = useState(Boolean(supabase));
  const [sortBy, setSortBy] = useState("created_at");
  const [query, setQuery] = useState("");
  const [flagFilter, setFlagFilter] = useState("All");
  const [showContent, setShowContent] = useState(false);

  // Posts (like_count is a column, kept in sync by a database trigger).
  useEffect(() => {
    if (!supabase) return;
    let active = true;

    supabase
      .from("posts")
      .select("*")
      .order("created_at", { ascending: false })
      .then(({ data, error }) => {
        if (!active) return;
        if (error) console.error(error);
        setPosts(data ?? []);
        setLoading(false);
      });

    const channel = supabase
      .channel("community-posts")
      .on("postgres_changes", { event: "*", schema: "public", table: "posts" }, (payload) =>
        setPosts((prev) => applyChange(prev, payload))
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, []);

  // Which posts the current user has liked: one query, not one per card.
  useEffect(() => {
    if (!supabase || !user) return;
    let active = true;
    fetchLikedPostIds(user.id)
      .then((ids) => active && setLikedIds(ids))
      .catch((err) => console.error(err));
    return () => {
      active = false;
    };
  }, [user]);

  async function toggleLike(post) {
    if (!user) return;
    const like = !likedIds.has(post.id);
    const delta = like ? 1 : -1;
    const bump = (d) =>
      setPosts((ps) => ps.map((p) => (p.id === post.id ? { ...p, like_count: (p.like_count ?? 0) + d } : p)));

    // Optimistic update; Realtime then delivers the authoritative count.
    setLikedIds((s) => withToggled(s, post.id, like));
    bump(delta);
    try {
      await setLike(post.id, user.id, like);
    } catch (err) {
      console.error(err);
      setLikedIds((s) => withToggled(s, post.id, !like));
      bump(-delta);
      alert("Couldn't update your like. Please try again.");
    }
  }

  const filtered = useMemo(() => {
    let arr = posts.slice();
    if (query.trim()) {
      arr = arr.filter(p => p.title.toLowerCase().includes(query.trim().toLowerCase()));
    }
    if (flagFilter !== "All") {
      arr = arr.filter(p => Array.isArray(p.flags) && p.flags.includes(flagFilter));
    }
    if (sortBy === "like_count") {
      arr.sort((a, b) => (b.like_count || 0) - (a.like_count || 0));
    } else {
      arr.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    }
    return arr;
  }, [posts, query, sortBy, flagFilter]);

  return (
    <div className="community-container">
      <header className="community-header">
        <div className="community-header-info">
          <h1>Community Feed</h1>
          <p>See actions, tips, and stories.</p>
        </div>

        <div className="community-filters">
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search posts by title..."
            className="input"
          />

          <select className="input" value={sortBy} onChange={e => setSortBy(e.target.value)}>
            <option value="created_at">Newest</option>
            <option value="like_count">Most Loved</option>
          </select>

          <select className="input" value={flagFilter} onChange={e => setFlagFilter(e.target.value)}>
            <option>All</option>
            <option>Question</option>
            <option>Opinion</option>
            <option>Achievement</option>
            <option>Tip</option>
          </select>

          <label className="community-filter-checkbox-label">
            <input type="checkbox" checked={showContent} onChange={e => setShowContent(e.target.checked)} />
            Show content & image
          </label>
        </div>
      </header>

      <section>
        {loading ? (
          <LoadingSpinner size={48} />
        ) : filtered.length === 0 ? (
          <div className="community-empty">No posts yet, be the first to create one!</div>
        ) : (
          <div className="posts-grid">
            {filtered.map(p => (
              <PostCard
                key={p.id}
                post={p}
                liked={likedIds.has(p.id)}
                onToggleLike={user ? toggleLike : undefined}
                showContent={showContent}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
