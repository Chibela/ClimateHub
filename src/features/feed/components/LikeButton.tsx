import { useState } from "react";
import { Heart } from "lucide-react";
import { cn } from "@/lib/utils";
import { compactCount } from "../lib/format";

interface LikeButtonProps {
  liked: boolean;
  count: number;
  onToggle: () => void;
  label?: string;
  size?: "md" | "sm";
}

/**
 * Outline heart when not liked, solid red heart when liked. Pops whenever
 * it turns red, including after a double-tap on a photo.
 */
export default function LikeButton({ liked, count, onToggle, label = "Like", size = "md" }: LikeButtonProps) {
  const [popping, setPopping] = useState(false);
  const [prevLiked, setPrevLiked] = useState(liked);
  if (liked !== prevLiked) {
    setPrevLiked(liked);
    if (liked) setPopping(true);
  }

  return (
    <span className={cn("feed-action", size === "sm" && "feed-action--sm")}>
      <button
        type="button"
        className={cn("feed-icon-btn feed-like", liked && "is-liked", popping && "is-popping")}
        aria-label={label}
        aria-pressed={liked}
        onClick={onToggle}
        onAnimationEnd={() => setPopping(false)}
      >
        <Heart
          size={size === "sm" ? 16 : 24}
          strokeWidth={2}
          fill={liked ? "currentColor" : "none"}
          aria-hidden="true"
        />
      </button>
      {count > 0 && (
        <span className="feed-count">
          {compactCount(count)}
          <span className="feed-sr-only"> {count === 1 ? "like" : "likes"}</span>
        </span>
      )}
    </span>
  );
}
