import { memo, useId, useState } from "react";
import type { FeedApi, Post } from "../types";
import { copyText, postUrl } from "../lib/format";
import PostHeader from "./PostHeader";
import PostText from "./PostText";
import PostMedia from "./PostMedia";
import PostActions from "./PostActions";
import CommentList from "./CommentList";
import { useToast } from "./Toast";

const canNativeShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

interface PostCardProps {
  post: Post;
  api: FeedApi;
  /** `force` = like regardless (double-tap); otherwise toggle. */
  onLike: (post: Post, force?: boolean) => void;
  onHashtag: (tag: string) => void;
  onReport: (post: Post) => void;
  onDelete: (post: Post) => void;
  onCommentAdded: (post: Post) => void;
}

function PostCard({ post, api, onLike, onHashtag, onReport, onDelete, onCommentAdded }: PostCardProps) {
  const toast = useToast();
  const [commentsOpen, setCommentsOpen] = useState(false);
  const uid = useId();
  const headingId = `${uid}-author`;
  const commentsId = `${uid}-comments`;

  async function copyLink() {
    try {
      await copyText(postUrl(post.id));
      toast("Link copied");
    } catch {
      toast("Couldn't copy the link");
    }
  }

  async function nativeShare() {
    try {
      await navigator.share({
        title: "Climate Hub",
        text: post.text.slice(0, 140) || `A post by ${post.alias}`,
        url: postUrl(post.id),
      });
    } catch (err) {
      if ((err as Error).name !== "AbortError") toast("Couldn't open sharing");
    }
  }

  return (
    <article className="feed-card" aria-labelledby={headingId}>
      <PostHeader
        post={post}
        headingId={headingId}
        onCopyLink={copyLink}
        onReport={() => onReport(post)}
        onDelete={() => onDelete(post)}
      />
      <PostText text={post.text} onHashtag={onHashtag} />
      {post.media.length > 0 && (
        <PostMedia media={post.media} alias={post.alias} onDoubleLike={() => onLike(post, true)} />
      )}
      <PostActions
        post={post}
        commentsOpen={commentsOpen}
        commentsId={commentsId}
        onLike={() => onLike(post)}
        onToggleComments={() => setCommentsOpen((o) => !o)}
        onCopyLink={copyLink}
        onNativeShare={canNativeShare ? nativeShare : undefined}
      />
      {commentsOpen && (
        <CommentList id={commentsId} post={post} api={api} onCommentAdded={() => onCommentAdded(post)} />
      )}
    </article>
  );
}

export default memo(PostCard);
