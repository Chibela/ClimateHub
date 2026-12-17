import { useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { splitHashtags } from "../lib/format";

interface PostTextProps {
  text: string;
  onHashtag: (tag: string) => void;
}

/** Clamped to 3 lines with "…see more"; hashtags filter the feed. */
export default function PostText({ text, onHashtag }: PostTextProps) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);

  // Re-measure when the card is resized (e.g. rotating a phone).
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || expanded) return;
    const measure = () => setOverflows(el.scrollHeight > el.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [text, expanded]);

  if (!text) return null;

  return (
    <div className="feed-post-text">
      <p ref={ref} className={cn("feed-post-text__body", !expanded && "is-clamped")}>
        {splitHashtags(text).map((part, i) =>
          part.kind === "tag" ? (
            <button
              key={i}
              type="button"
              className="feed-hashtag"
              onClick={() => onHashtag(part.tag)}
              aria-label={`Show posts tagged ${part.value}`}
            >
              {part.value}
            </button>
          ) : (
            <span key={i}>{part.value}</span>
          )
        )}
      </p>
      {!expanded && overflows && (
        <button type="button" className="feed-post-text__more" onClick={() => setExpanded(true)}>
          …see more
        </button>
      )}
    </div>
  );
}
