import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Comment, FeedApi, Id, Post } from "../types";
import { MAX_COMMENT_LENGTH } from "../types";
import { fullDate, timeAgo } from "../lib/format";
import Avatar from "./Avatar";
import { useProfile } from "../hooks/useProfile";
import LikeButton from "./LikeButton";
import { useToast } from "./Toast";

const RECENT = 2;

interface CommentListProps {
  id: string;
  post: Post;
  api: FeedApi;
  onCommentAdded: () => void;
}

export default function CommentList({ id, post, api, onCommentAdded }: CommentListProps) {
  const toast = useToast();
  const { profile } = useProfile();
  const [comments, setComments] = useState<Comment[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [showingAll, setShowingAll] = useState(false);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const pendingLikes = useRef(new Set<Id>());
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // The 2 most recent comments when the section first opens.
  useEffect(() => {
    let active = true;
    inputRef.current?.focus();
    api.listComments(post.id, RECENT).then(
      (list) => {
        if (!active) return;
        // Keep anything the visitor posted while this was loading.
        setComments((cs) => [...list, ...cs.filter((c) => !list.some((l) => l.id === c.id))]);
        setStatus("ready");
      },
      (err) => {
        console.error(err);
        if (active) setStatus("error");
      }
    );
    return () => {
      active = false;
    };
  }, [api, post.id]);

  async function showAll() {
    setStatus("loading");
    try {
      setComments(await api.listComments(post.id));
      setShowingAll(true);
      setStatus("ready");
    } catch (err) {
      console.error(err);
      setStatus("error");
    }
  }

  async function toggleLike(comment: Comment) {
    if (pendingLikes.current.has(comment.id)) return;
    pendingLikes.current.add(comment.id);
    const next = !comment.likedByMe;
    const apply = (liked: boolean) =>
      setComments((cs) =>
        cs.map((c) =>
          c.id === comment.id && c.likedByMe !== liked
            ? { ...c, likedByMe: liked, likeCount: Math.max(0, c.likeCount + (liked ? 1 : -1)) }
            : c
        )
      );
    apply(next);
    try {
      await api.setCommentLike(comment.id, next);
    } catch (err) {
      console.error(err);
      apply(!next);
      toast("Couldn't update your like. Please try again.");
    } finally {
      pendingLikes.current.delete(comment.id);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      const comment = await api.addComment(post.id, body);
      setComments((cs) => [...cs, comment]);
      setText("");
      onCommentAdded();
    } catch (err) {
      console.error(err);
      toast("Couldn't post your comment. Please try again.");
    } finally {
      setSending(false);
    }
  }

  const hidden = Math.max(0, post.commentCount - comments.length);

  return (
    <section id={id} className="feed-comments" aria-label="Comments">
      {status === "ready" && !showingAll && hidden > 0 && (
        <button type="button" className="feed-link-btn" onClick={showAll}>
          View all {post.commentCount} comments
        </button>
      )}

      {status === "loading" && comments.length === 0 && (
        <div className="feed-comments__loading" aria-hidden="true">
          <span className="feed-skeleton feed-skeleton--line" />
          <span className="feed-skeleton feed-skeleton--line feed-skeleton--short" />
        </div>
      )}
      {status === "loading" && <span className="feed-sr-only">Loading comments</span>}

      {status === "error" && (
        <p className="feed-comments__note">
          Couldn't load comments.{" "}
          <button type="button" className="feed-link-btn" onClick={showAll}>
            Try again
          </button>
        </p>
      )}

      {comments.length > 0 && (
        <ul className="feed-comments__list">
          {comments.map((c) => (
            <li key={c.id} className="feed-comment">
              <Avatar src={c.avatarUrl} size="sm" />
              <div className="feed-comment__bubble">
                <div className="feed-comment__meta">
                  <span className="feed-comment__alias">{c.alias}</span>
                  <time dateTime={c.createdAt} title={fullDate(c.createdAt)}>
                    {timeAgo(c.createdAt)}
                  </time>
                </div>
                <p className="feed-comment__text">{c.text}</p>
              </div>
              <LikeButton
                size="sm"
                liked={c.likedByMe}
                count={c.likeCount}
                onToggle={() => toggleLike(c)}
                label={`Like comment by ${c.alias}`}
              />
            </li>
          ))}
        </ul>
      )}

      {status === "ready" && comments.length === 0 && (
        <p className="feed-comments__note">No comments yet. Start the conversation.</p>
      )}

      <form className="feed-comment-form" onSubmit={submit}>
        <Avatar src={profile.avatarUrl} size="sm" />
        <label className="feed-sr-only" htmlFor={`${id}-input`}>
          Add a comment
        </label>
        <textarea
          id={`${id}-input`}
          ref={inputRef}
          rows={1}
          value={text}
          maxLength={MAX_COMMENT_LENGTH}
          placeholder={profile.alias ? `Comment as ${profile.alias}…` : "Add a comment…"}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
        />
        <button type="submit" className="feed-btn feed-btn--primary feed-btn--sm" disabled={!text.trim() || sending}>
          {sending ? "Posting…" : "Post"}
        </button>
      </form>
    </section>
  );
}
