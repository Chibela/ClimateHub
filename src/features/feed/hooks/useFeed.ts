import { useCallback, useEffect, useRef, useState } from "react";
import { matchesFilters, PAGE_SIZE, type FeedApi, type FeedFilters, type Id, type Post } from "../types";

interface FeedData {
  /** Which request these posts belong to (see `key` below). */
  key: string | null;
  posts: Post[];
  hasMore: boolean;
  error: boolean;
}

/**
 * Pages of posts for one set of filters (hashtag, search, topic), plus optimistic local edits and
 * live changes from other visitors. `enabled` waits for the anonymous
 * session so "liked by me" is right on the first load.
 */
export function useFeed(api: FeedApi, filters: FeedFilters, viewerKey: string, enabled: boolean) {
  const { hashtag, search, topic } = filters;
  const [attempt, setAttempt] = useState(0);
  const [data, setData] = useState<FeedData>({ key: null, posts: [], hasMore: false, error: false });
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState(false);
  const key = JSON.stringify([hashtag, search, topic, viewerKey, attempt]);
  const keyRef = useRef(key);
  const postsRef = useRef<Post[]>([]);

  useEffect(() => {
    keyRef.current = key;
    postsRef.current = data.posts;
  });

  // First page whenever the filter or viewer changes.
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    api.listPosts({ hashtag, search, topic, offset: 0, limit: PAGE_SIZE }).then(
      (page) => active && setData({ key, posts: page.posts, hasMore: page.hasMore, error: false }),
      (err) => {
        console.error(err);
        if (active) setData({ key, posts: [], hasMore: false, error: true });
      }
    );
    return () => {
      active = false;
    };
  }, [api, hashtag, search, topic, key, enabled]);

  // Live inserts / edits / deletes (Supabase only).
  useEffect(() => {
    if (!enabled || !api.subscribe) return;
    return api.subscribe((change) => {
      setData((d) => {
        if (change.type === "insert") {
          const fits = matchesFilters(change.post, { hashtag, search, topic });
          if (!fits || d.posts.some((p) => p.id === change.post.id)) return d;
          return { ...d, posts: [change.post, ...d.posts] };
        }
        if (change.type === "update") {
          return {
            ...d,
            posts: d.posts.map((p) =>
              p.id === change.post.id ? { ...change.post, likedByMe: p.likedByMe, isMine: p.isMine } : p
            ),
          };
        }
        return { ...d, posts: d.posts.filter((p) => p.id !== change.id) };
      });
    });
  }, [api, hashtag, search, topic, enabled]);

  const status: "loading" | "ready" | "error" =
    !enabled || data.key !== key ? "loading" : data.error ? "error" : "ready";

  const loadMore = useCallback(async () => {
    if (loadingMore) return;
    const requestKey = keyRef.current;
    setLoadingMore(true);
    setLoadMoreError(false);
    try {
      const page = await api.listPosts({ hashtag, search, topic, offset: postsRef.current.length, limit: PAGE_SIZE });
      if (keyRef.current !== requestKey) return; // filter changed meanwhile
      setData((d) => {
        const seen = new Set(d.posts.map((p) => p.id));
        return { ...d, posts: [...d.posts, ...page.posts.filter((p) => !seen.has(p.id))], hasMore: page.hasMore };
      });
    } catch (err) {
      console.error(err);
      setLoadMoreError(true);
    } finally {
      setLoadingMore(false);
    }
  }, [api, hashtag, search, topic, loadingMore]);

  const updatePost = useCallback((id: Id, change: (p: Post) => Post) => {
    setData((d) => ({ ...d, posts: d.posts.map((p) => (p.id === id ? change(p) : p)) }));
  }, []);

  const prependPost = useCallback((post: Post) => {
    setData((d) => (d.posts.some((p) => p.id === post.id) ? d : { ...d, posts: [post, ...d.posts] }));
  }, []);

  const removePost = useCallback((id: Id) => {
    setData((d) => ({ ...d, posts: d.posts.filter((p) => p.id !== id) }));
  }, []);

  const getPost = useCallback((id: Id) => postsRef.current.find((p) => p.id === id), []);

  return {
    posts: data.key === key ? data.posts : [],
    status,
    hasMore: data.hasMore,
    loadingMore,
    loadMoreError,
    loadMore,
    retry: () => setAttempt((a) => a + 1),
    updatePost,
    prependPost,
    removePost,
    getPost,
  };
}
