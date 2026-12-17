import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { Leaf, RefreshCw, X } from "lucide-react";
import { useAuth } from "@/auth/context";
import { feedApi, feedSource } from "../data";
import { useFeed } from "../hooks/useFeed";
import { TOPICS, type Id, type NewPostInput, type Post, type ReportReason, type Topic } from "../types";
import Composer from "./Composer";
import ConfirmDialog from "./ConfirmDialog";
import FeedSearch from "./FeedSearch";
import PostCard from "./PostCard";
import PostSkeleton from "./PostSkeleton";
import ReportDialog from "./ReportDialog";
import { useToast } from "./Toast";

const isTopic = (t: string | null): t is Topic => TOPICS.includes(t as Topic);

/**
 * The composer and the post list. Rendered straight into the page grid
 * (see CommunityPage): the composer is its own column on desktop and
 * sits above the posts on smaller screens.
 * Needs ToastProvider and ProfileProvider above it.
 */
export default function Feed() {
  const toast = useToast();
  const { user, ready } = useAuth() as { user: { id: string } | null; ready: boolean };
  const [params, setParams] = useSearchParams();
  // Filters live in the URL (?q=&topic=&tag=) so they survive a refresh and can be shared.
  const hashtag = params.get("tag")?.toLowerCase() || null;
  const search = params.get("q")?.trim() || null;
  const topicParam = params.get("topic");
  const topic = isTopic(topicParam) ? topicParam : null;
  const filtered = Boolean(hashtag || search || topic);
  const [reporting, setReporting] = useState<Post | null>(null);
  const [deleting, setDeleting] = useState<Post | null>(null);
  const pendingLikes = useRef(new Set<Id>());
  const sentinelRef = useRef<HTMLDivElement>(null);
  // Set by the landing page's "Create Post" button.
  const composeSignal = (useLocation().state as { compose?: number } | null)?.compose;

  // With Supabase, wait for the anonymous session so likes load correctly.
  const enabled = feedSource === "mock" || ready;
  const viewerKey = feedSource === "supabase" ? (user?.id ?? "") : "device";
  const feed = useFeed(feedApi, { hashtag, search, topic }, viewerKey, enabled);
  const { updatePost, getPost, prependPost, removePost, loadMore } = feed;

  async function deletePost() {
    if (!deleting) return;
    try {
      await feedApi.deletePost(deleting);
      removePost(deleting.id);
      toast("Post deleted");
    } catch (err) {
      console.error(err);
      toast("Couldn't delete the post. Please try again.");
      throw err;
    }
  }

  /** Change one filter, keeping the others. */
  const setFilter = useCallback(
    (key: "tag" | "q" | "topic", value: string | null, { replace = false } = {}) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (value) next.set(key, value);
          else next.delete(key);
          return next;
        },
        { replace }
      );
    },
    [setParams]
  );

  const setHashtag = useCallback(
    (tag: string | null) => {
      setFilter("tag", tag);
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [setFilter]
  );
  // Typing replaces the history entry instead of adding one per pause.
  const setSearch = useCallback((q: string) => setFilter("q", q || null, { replace: true }), [setFilter]);
  const setTopic = useCallback((t: Topic | null) => setFilter("topic", t), [setFilter]);
  const clearFilters = useCallback(() => setParams({}), [setParams]);

  const like = useCallback(
    async (post: Post, force?: boolean) => {
      const current = getPost(post.id) ?? post;
      const next = force ?? !current.likedByMe;
      if (next === current.likedByMe || pendingLikes.current.has(post.id)) return;

      const apply = (liked: boolean) =>
        updatePost(post.id, (p) =>
          p.likedByMe === liked ? p : { ...p, likedByMe: liked, likeCount: Math.max(0, p.likeCount + (liked ? 1 : -1)) }
        );

      pendingLikes.current.add(post.id);
      apply(next); // instant; the server catches up
      try {
        await feedApi.setPostLike(post.id, next);
      } catch (err) {
        console.error(err);
        apply(!next);
        toast("Couldn't update your like. Please try again.");
      } finally {
        pendingLikes.current.delete(post.id);
      }
    },
    [getPost, updatePost, toast]
  );

  const commentAdded = useCallback(
    (post: Post) => updatePost(post.id, (p) => ({ ...p, commentCount: p.commentCount + 1 })),
    [updatePost]
  );

  const createPost = useCallback(
    async (input: NewPostInput) => {
      const post = await feedApi.createPost(input);
      prependPost(post);
      toast("Posted");
    },
    [prependPost, toast]
  );

  async function report(reason: ReportReason) {
    if (!reporting) return;
    try {
      await feedApi.reportPost(reporting.id, reason);
      toast("Thanks, we'll review it.");
    } catch (err) {
      console.error(err);
      toast("Couldn't send your report. Please try again.");
      throw err;
    }
  }

  // Infinite scroll, with the "Load more" button as a fallback.
  const canAutoLoad = feed.status === "ready" && feed.hasMore && !feed.loadMoreError;
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !canAutoLoad) return;
    const observer = new IntersectionObserver((entries) => entries[0]?.isIntersecting && loadMore(), {
      rootMargin: "600px 0px",
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [canAutoLoad, loadMore]);

  return (
    <>
      <aside className="community-layout__compose" aria-label="Create a post">
        <Composer onSubmit={createPost} focusSignal={composeSignal} />
      </aside>

      <div className="community-layout__feed">
        <div className="feed">
          <FeedSearch search={search ?? ""} topic={topic} onSearch={setSearch} onTopic={setTopic} />

          {feedSource === "mock" && (
            <p className="feed-notice">Showing sample posts. Likes are saved in this browser; new posts last until you refresh.</p>
          )}

          {hashtag && (
            <div className="feed-filter">
              <span>
                Showing posts tagged <strong>#{hashtag}</strong>
              </span>
              <button type="button" className="feed-icon-btn feed-icon-btn--sm" aria-label="Show all posts" onClick={() => setHashtag(null)}>
                <X size={18} aria-hidden="true" />
              </button>
            </div>
          )}

          {feed.status === "loading" && (
            <div className="feed-list" aria-busy="true">
              <span className="feed-sr-only" role="status">
                Loading posts
              </span>
              <PostSkeleton withMedia />
              <PostSkeleton />
              <PostSkeleton withMedia />
            </div>
          )}

          {feed.status === "error" && (
            <div className="feed-card feed-state" role="alert">
              <p className="feed-state__title">Couldn't load posts</p>
              <p>Please check your connection and try again.</p>
              <button type="button" className="feed-btn feed-btn--secondary" onClick={feed.retry}>
                <RefreshCw size={18} aria-hidden="true" />
                Try again
              </button>
            </div>
          )}

          {feed.status === "ready" && feed.posts.length === 0 && (
            <div className="feed-card feed-state">
              <span className="feed-state__icon" aria-hidden="true">
                <Leaf size={28} />
              </span>
              <p className="feed-state__title">
                {search ? `No posts match “${search}”` : hashtag ? `No posts tagged #${hashtag} yet` : topic ? `No ${topic} posts yet` : "No posts yet"}
              </p>
              <p>{filtered ? "Try different words or another topic." : "Be the first to share something with the community."}</p>
              {filtered && (
                <button type="button" className="feed-btn feed-btn--secondary" onClick={clearFilters}>
                  Clear filters
                </button>
              )}
            </div>
          )}

          {feed.status === "ready" && feed.posts.length > 0 && (
            <>
              <div className="feed-list" role="feed" aria-busy={feed.loadingMore} aria-label="Community posts">
                {feed.posts.map((post) => (
                  <PostCard
                    key={post.id}
                    post={post}
                    api={feedApi}
                    onLike={like}
                    onHashtag={setHashtag}
                    onReport={setReporting}
                    onDelete={setDeleting}
                    onCommentAdded={commentAdded}
                  />
                ))}
              </div>

              <div className="feed-more" ref={sentinelRef}>
                {feed.loadMoreError ? (
                  <>
                    <p>Couldn't load more posts.</p>
                    <button type="button" className="feed-btn feed-btn--secondary" onClick={loadMore}>
                      Try again
                    </button>
                  </>
                ) : feed.hasMore ? (
                  <button type="button" className="feed-btn feed-btn--secondary" onClick={loadMore} disabled={feed.loadingMore}>
                    {feed.loadingMore ? "Loading…" : "Load more"}
                  </button>
                ) : (
                  <p>You're all caught up 🌱</p>
                )}
              </div>
            </>
          )}

          <ReportDialog open={reporting !== null} onClose={() => setReporting(null)} onSubmit={report} />
          <ConfirmDialog
            open={deleting !== null}
            title="Delete this post?"
            message="It will be removed for everyone, along with its comments and likes. This can't be undone."
            confirmLabel="Delete"
            busyLabel="Deleting…"
            onClose={() => setDeleting(null)}
            onConfirm={deletePost}
          />
        </div>
      </div>
    </>
  );
}
