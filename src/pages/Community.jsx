import React, { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { setLike, fetchLikedPostIds } from "../lib/likes";
import { useAuth } from "../auth/context";
import LoadingSpinner from "../components/LoadingSpinner";
import PostCard from "../components/PostCard";

const PAGE_SIZE = 20;
const FLAGS = ["Question", "Opinion", "Achievement", "Tip"];

function useDebouncedValue(value, delay) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

// Treat % and _ in the search box as literal characters, not wildcards.
const escapeLike = (s) => s.replace(/[\\%_]/g, (c) => "\\" + c);

/** One page of posts, filtered and sorted by the database. */
function fetchPage({ search, flag, sortBy }, offset) {
  let q = supabase.from("posts").select("*", { count: "exact" });
  if (search) q = q.ilike("title", `%${escapeLike(search)}%`);
  if (flag !== "All") q = q.contains("flags", [flag]);
  if (sortBy === "like_count") q = q.order("like_count", { ascending: false });
  // Tie-breakers keep page boundaries stable.
  q = q.order("created_at", { ascending: false }).order("id", { ascending: false });
  return q.range(offset, offset + PAGE_SIZE - 1);
}

export default function Community() {
  const { user } = useAuth();
  const [sortBy, setSortBy] = useState("created_at");
  const [query, setQuery] = useState("");
  const [flagFilter, setFlagFilter] = useState("All");
  const [showContent, setShowContent] = useState(false);
  const [likedIds, setLikedIds] = useState(() => new Set());
  const search = useDebouncedValue(query.trim(), 300);

  // Which posts the current user has liked: one query for the whole feed.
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

  const setLiked = useCallback((id, on) => {
    setLikedIds((s) => {
      const next = new Set(s);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  return (
    <div className="community-container">
      <header className="community-header">
        <div className="community-header-info">
          <h1>Community Feed</h1>
          <p>See actions, tips, and stories.</p>
        </div>

        <div className="community-filters">
          <input
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search posts by title..."
            aria-label="Search posts by title"
            className="input"
          />

          <select className="input" value={sortBy} onChange={e => setSortBy(e.target.value)} aria-label="Sort posts">
            <option value="created_at">Newest</option>
            <option value="like_count">Most Loved</option>
          </select>

          <select className="input" value={flagFilter} onChange={e => setFlagFilter(e.target.value)} aria-label="Filter by flag">
            <option>All</option>
            {FLAGS.map((f) => <option key={f}>{f}</option>)}
          </select>

          <label className="community-filter-checkbox-label">
            <input type="checkbox" checked={showContent} onChange={e => setShowContent(e.target.checked)} />
            Show content & image
          </label>
        </div>
      </header>

      {/* Keyed by the filters so changing them starts a fresh first page. */}
      <PostFeed
        key={`${sortBy}|${flagFilter}|${search}`}
        filters={{ search, flag: flagFilter, sortBy }}
        showContent={showContent}
        likedIds={likedIds}
        setLiked={setLiked}
      />
    </div>
  );
}

function PostFeed({ filters, showContent, likedIds, setLiked }) {
  const { user } = useAuth();
  const [posts, setPosts] = useState([]);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState(supabase ? "loading" : "error"); // loading | ready | error
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState(false);
  const postsRef = useRef(posts);
  const { search, flag, sortBy } = filters;
  const isFiltered = Boolean(search) || flag !== "All";

  useEffect(() => {
    postsRef.current = posts;
  });

  // First page + realtime updates for the current filters.
  useEffect(() => {
    if (!supabase) return;
    let active = true;
    const matches = (p) =>
      (!search || p.title.toLowerCase().includes(search.toLowerCase())) &&
      (flag === "All" || (p.flags ?? []).includes(flag));
    const isLoaded = (id) => postsRef.current.some((p) => p.id === id);

    fetchPage({ search, flag, sortBy }, 0).then(({ data, count, error }) => {
      if (!active) return;
      if (error) {
        console.error(error);
        setStatus("error");
        return;
      }
      setPosts(data);
      setTotal(count ?? data.length);
      setStatus("ready");
    });

    const channel = supabase
      .channel(`community-${crypto.randomUUID()}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "posts" }, ({ eventType, new: row, old }) => {
        if (eventType === "INSERT") {
          // New posts belong at the top only when sorting by newest.
          if (sortBy !== "created_at" || !matches(row) || isLoaded(row.id)) return;
          setPosts((ps) => [row, ...ps]);
          setTotal((t) => t + 1);
        } else if (eventType === "UPDATE") {
          if (!isLoaded(row.id)) return;
          if (matches(row)) {
            setPosts((ps) => ps.map((p) => (p.id === row.id ? row : p)));
          } else {
            setPosts((ps) => ps.filter((p) => p.id !== row.id));
            setTotal((t) => Math.max(0, t - 1));
          }
        } else if (eventType === "DELETE") {
          if (!isLoaded(old.id)) return;
          setPosts((ps) => ps.filter((p) => p.id !== old.id));
          setTotal((t) => Math.max(0, t - 1));
        }
      })
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [search, flag, sortBy]);

  async function loadMore() {
    setLoadingMore(true);
    setLoadMoreError(false);
    // Offset = what we're showing, so realtime inserts/deletes don't skip rows.
    const { data, count, error } = await fetchPage(filters, posts.length);
    setLoadingMore(false);
    if (error) {
      console.error(error);
      setLoadMoreError(true);
      return;
    }
    setPosts((ps) => {
      const seen = new Set(ps.map((p) => p.id));
      return [...ps, ...data.filter((p) => !seen.has(p.id))];
    });
    setTotal(count ?? total);
  }

  async function toggleLike(post) {
    if (!user) return;
    const like = !likedIds.has(post.id);
    const delta = like ? 1 : -1;
    const bump = (d) =>
      setPosts((ps) => ps.map((p) => (p.id === post.id ? { ...p, like_count: (p.like_count ?? 0) + d } : p)));

    // Optimistic update; Realtime then delivers the authoritative count.
    setLiked(post.id, like);
    bump(delta);
    try {
      await setLike(post.id, user.id, like);
    } catch (err) {
      console.error(err);
      setLiked(post.id, !like);
      bump(-delta);
      alert("Couldn't update your like. Please try again.");
    }
  }

  if (status === "loading") return <LoadingSpinner size={48} />;
  if (status === "error") {
    return <div className="community-empty">Couldn't load posts. Please check your connection and refresh.</div>;
  }
  if (posts.length === 0) {
    return (
      <div className="community-empty">
        {isFiltered ? "No posts match your search." : "No posts yet, be the first to create one!"}
      </div>
    );
  }

  const hasMore = posts.length < total;

  return (
    <section>
      <div className="posts-grid">
        {posts.map((p) => (
          <PostCard
            key={p.id}
            post={p}
            liked={likedIds.has(p.id)}
            onToggleLike={user ? toggleLike : undefined}
            showContent={showContent}
          />
        ))}
      </div>

      <div className="community-load-more">
        <div className="community-count">
          Showing {posts.length} of {total} {total === 1 ? "post" : "posts"}
        </div>
        {hasMore && (
          <button type="button" className="btn btn-secondary" onClick={loadMore} disabled={loadingMore}>
            {loadingMore ? "Loading..." : "Load more"}
          </button>
        )}
        {loadMoreError && <div className="community-count">Couldn't load more posts. Please try again.</div>}
      </div>
    </section>
  );
}
