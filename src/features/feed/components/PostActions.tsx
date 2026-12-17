import { Link2, MessageCircle, Send, Share } from "lucide-react";
import type { Post } from "../types";
import { compactCount } from "../lib/format";
import LikeButton from "./LikeButton";
import Menu, { type MenuItem } from "./Menu";

interface PostActionsProps {
  post: Post;
  commentsOpen: boolean;
  commentsId: string;
  onLike: () => void;
  onToggleComments: () => void;
  onCopyLink: () => void;
  /** Present only where the browser has a native share sheet. */
  onNativeShare?: () => void;
}

/** Icons only: like, comment, share, each with its count beside it. */
export default function PostActions({
  post,
  commentsOpen,
  commentsId,
  onLike,
  onToggleComments,
  onCopyLink,
  onNativeShare,
}: PostActionsProps) {
  const shareItems: MenuItem[] = [{ label: "Copy link", icon: Link2, onSelect: onCopyLink }];
  if (onNativeShare) shareItems.push({ label: "Share via…", icon: Share, onSelect: onNativeShare });

  return (
    <div className="feed-actions">
      <LikeButton liked={post.likedByMe} count={post.likeCount} onToggle={onLike} label="Like" />

      <span className="feed-action">
        <button
          type="button"
          className="feed-icon-btn"
          aria-label="Comment"
          aria-expanded={commentsOpen}
          aria-controls={commentsId}
          onClick={onToggleComments}
        >
          <MessageCircle size={24} strokeWidth={2} aria-hidden="true" />
        </button>
        {post.commentCount > 0 && (
          <span className="feed-count">
            {compactCount(post.commentCount)}
            <span className="feed-sr-only"> {post.commentCount === 1 ? "comment" : "comments"}</span>
          </span>
        )}
      </span>

      <span className="feed-action">
        <Menu
          label="Share"
          trigger={<Send size={22} strokeWidth={2} aria-hidden="true" />}
          items={shareItems}
          align="start"
        />
      </span>
    </div>
  );
}
