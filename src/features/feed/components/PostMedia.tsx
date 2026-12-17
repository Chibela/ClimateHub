import { useRef, useState, type MouseEvent, type PointerEvent } from "react";
import { ChevronLeft, ChevronRight, Heart } from "lucide-react";
import type { Media } from "../types";

interface PostMediaProps {
  media: Media[];
  alias: string;
  /** Double-click / double-tap: like (never un-like). */
  onDoubleLike: () => void;
}

/** One photo or a swipeable carousel, always 4:3. */
export default function PostMedia({ media, alias, onDoubleLike }: PostMediaProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [burst, setBurst] = useState(0); // remounts the big heart to replay it
  const [showBurst, setShowBurst] = useState(false);
  const lastTap = useRef(0);
  const lastLike = useRef(0);
  const many = media.length > 1;

  function likeFromImage() {
    // Touch can produce both our double-tap and a dblclick; count once.
    const now = Date.now();
    if (now - lastLike.current < 500) return;
    lastLike.current = now;
    onDoubleLike();
    setBurst((b) => b + 1);
    setShowBurst(true);
  }

  const onControl = (target: EventTarget) => (target as HTMLElement).closest("button") !== null;

  function onDoubleClick(e: MouseEvent) {
    if (!onControl(e.target)) likeFromImage();
  }

  function onPointerUp(e: PointerEvent) {
    if (e.pointerType === "mouse" || onControl(e.target)) return; // mouse uses onDoubleClick
    if (e.timeStamp - lastTap.current < 300) {
      lastTap.current = 0;
      likeFromImage();
    } else {
      lastTap.current = e.timeStamp;
    }
  }

  function goTo(i: number) {
    const track = trackRef.current;
    if (track) track.scrollTo({ left: i * track.clientWidth, behavior: "smooth" });
  }

  const altFor = (m: Media, i: number) =>
    m.alt || (many ? `Photo ${i + 1} of ${media.length} shared by ${alias}` : `Photo shared by ${alias}`);

  return (
    <div
      className="feed-media"
      aria-roledescription={many ? "carousel" : undefined}
      aria-label={many ? `${media.length} photos` : undefined}
      onDoubleClick={onDoubleClick}
      onPointerUp={onPointerUp}
    >
      <div
        ref={trackRef}
        className="feed-media__track"
        onScroll={(e) => {
          const el = e.currentTarget;
          setIndex(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
        }}
      >
        {media.map((m, i) => (
          <div
            key={i}
            className="feed-media__slide"
            role={many ? "group" : undefined}
            aria-roledescription={many ? "slide" : undefined}
            aria-label={many ? `${i + 1} of ${media.length}` : undefined}
          >
            <img src={m.url} alt={altFor(m, i)} loading="lazy" decoding="async" draggable={false} />
          </div>
        ))}
      </div>

      {many && (
        <>
          <span className="feed-media__counter" aria-hidden="true">
            {index + 1}/{media.length}
          </span>
          {index > 0 && (
            <button
              type="button"
              className="feed-media__nav feed-media__nav--prev"
              aria-label="Previous photo"
              onClick={() => goTo(index - 1)}
            >
              <ChevronLeft size={20} aria-hidden="true" />
            </button>
          )}
          {index < media.length - 1 && (
            <button
              type="button"
              className="feed-media__nav feed-media__nav--next"
              aria-label="Next photo"
              onClick={() => goTo(index + 1)}
            >
              <ChevronRight size={20} aria-hidden="true" />
            </button>
          )}
          <div className="feed-media__dots" aria-hidden="true">
            {media.map((_, i) => (
              <span key={i} className={i === index ? "is-active" : undefined} />
            ))}
          </div>
        </>
      )}

      {showBurst && (
        <Heart
          key={burst}
          className="feed-media__burst"
          size={96}
          fill="currentColor"
          strokeWidth={1.5}
          aria-hidden="true"
          onAnimationEnd={() => setShowBurst(false)}
        />
      )}
    </div>
  );
}
