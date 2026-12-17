/** Placeholder card shown while posts load. */
export default function PostSkeleton({ withMedia = false }: { withMedia?: boolean }) {
  return (
    <div className="feed-card feed-skeleton-card" aria-hidden="true">
      <div className="feed-post-header">
        <span className="feed-skeleton feed-skeleton--avatar" />
        <div className="feed-post-header__meta">
          <span className="feed-skeleton feed-skeleton--line feed-skeleton--name" />
          <span className="feed-skeleton feed-skeleton--line feed-skeleton--chip" />
        </div>
      </div>
      <div className="feed-post-text">
        <span className="feed-skeleton feed-skeleton--line" />
        <span className="feed-skeleton feed-skeleton--line" />
        <span className="feed-skeleton feed-skeleton--line feed-skeleton--short" />
      </div>
      {withMedia && <div className="feed-skeleton feed-skeleton--media" />}
      <div className="feed-actions">
        <span className="feed-skeleton feed-skeleton--icon" />
        <span className="feed-skeleton feed-skeleton--icon" />
        <span className="feed-skeleton feed-skeleton--icon" />
      </div>
    </div>
  );
}
