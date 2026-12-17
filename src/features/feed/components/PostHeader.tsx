import { Ellipsis, Flag, Link2, Trash2 } from "lucide-react";
import type { Post } from "../types";
import { fullDate, timeAgo } from "../lib/format";
import Avatar from "./Avatar";
import Menu, { type MenuItem } from "./Menu";

interface PostHeaderProps {
  post: Post;
  headingId: string;
  onCopyLink: () => void;
  onReport: () => void;
  onDelete: () => void;
}

export default function PostHeader({ post, headingId, onCopyLink, onReport, onDelete }: PostHeaderProps) {
  // Your own posts can be deleted; everyone else's can be reported.
  const items: MenuItem[] = [
    { label: "Copy link", icon: Link2, onSelect: onCopyLink },
    post.isMine
      ? { label: "Delete", icon: Trash2, onSelect: onDelete, danger: true }
      : { label: "Report", icon: Flag, onSelect: onReport, danger: true },
  ];

  return (
    <header className="feed-post-header">
      <Avatar src={post.avatarUrl} />
      <div className="feed-post-header__meta">
        <div className="feed-post-header__line">
          <h2 id={headingId} className="feed-post-header__alias">
            {post.alias}
          </h2>
          {post.isMine && <span className="feed-you">You</span>}
          <span aria-hidden="true">•</span>
          <time dateTime={post.createdAt} title={fullDate(post.createdAt)}>
            {timeAgo(post.createdAt)}
          </time>
        </div>
        {post.topic && <span className="feed-chip">{post.topic}</span>}
      </div>
      <Menu label="More options for this post" trigger={<Ellipsis size={22} aria-hidden="true" />} items={items} />
    </header>
  );
}
