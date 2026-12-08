// Adapted for Vite: the Next.js-only "use client" directive was dropped and
// next/image was replaced with plain <img> elements. YouTube support was
// extended to loop a segment (start/end), fill the frame like object-cover,
// and embed via youtube-nocookie.com.
import {
  useEffect,
  useRef,
  useState,
  ReactNode,
  RefObject,
  TouchEvent,
  WheelEvent,
} from "react";
import { motion } from "framer-motion";

/* ----------------------------- YouTube helpers ---------------------------- */

interface YouTubeSource {
  id: string;
  start?: number;
  end?: number;
}

interface YTPlayer {
  getCurrentTime(): number;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  mute(): void;
  playVideo(): void;
}

interface YTNamespace {
  Player: new (
    el: HTMLIFrameElement,
    options: {
      events?: {
        onReady?: (e: { target: YTPlayer }) => void;
        onStateChange?: (e: { data: number }) => void;
      };
    },
  ) => YTPlayer;
}

// YT.PlayerState values
const YT_PLAYING = 1;
const YT_BUFFERING = 3;

/**
 * How far the player overflows its box on each edge, so YouTube's own chrome
 * (title bar at the top, logo / "Watch on YouTube" at the bottom) is cropped
 * away by the wrapper's overflow-hidden.
 */
const YT_CHROME_CROP = "80px";

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const YOUTUBE_URL =
  /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/;

/** Reads the video id plus optional `start`/`t` and `end` (in seconds) from a YouTube URL. */
function parseYouTube(src: string): YouTubeSource | null {
  const match = src.match(YOUTUBE_URL);
  if (!match) return null;
  const params = new URL(src, "https://www.youtube.com").searchParams;
  const seconds = (value: string | null) => {
    const n = parseInt(value ?? "", 10);
    return Number.isFinite(n) && n > 0 ? n : undefined;
  };
  return {
    id: match[1],
    start: seconds(params.get("start") ?? params.get("t")),
    end: seconds(params.get("end")),
  };
}

function youTubeEmbedUrl({ id, start, end }: YouTubeSource): string {
  const params = new URLSearchParams({
    autoplay: "1",
    mute: "1",
    controls: "0",
    rel: "0",
    disablekb: "1",
    playsinline: "1",
    iv_load_policy: "3",
    enablejsapi: "1",
    origin: window.location.origin,
  });
  if (start) params.set("start", String(start));
  // Without an end time, let YouTube loop the whole video natively.
  // With one, useYouTubePlayer() handles looping instead, because
  // YouTube's own loop always restarts from 0:00.
  if (end === undefined) {
    params.set("loop", "1");
    params.set("playlist", id);
  }
  return `https://www.youtube-nocookie.com/embed/${id}?${params}`;
}

let youTubeApi: Promise<YTNamespace> | null = null;

function loadYouTubeApi(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!youTubeApi) {
    youTubeApi = new Promise((resolve, reject) => {
      const previous = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        previous?.();
        resolve(window.YT as YTNamespace);
      };
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.onerror = () => {
        youTubeApi = null; // allow a retry on the next mount
        reject(new Error("YouTube IFrame API failed to load"));
      };
      document.head.appendChild(script);
    });
  }
  return youTubeApi;
}

/**
 * Hooks into an embedded YouTube player: loops it between `start` and `end`
 * (when an end is given) and reports whether it is actually playing, so a
 * cover image can hide the player's loading / paused UI until then.
 */
function useYouTubePlayer(
  iframeRef: RefObject<HTMLIFrameElement | null>,
  source: YouTubeSource | null,
): boolean {
  const [playing, setPlaying] = useState(false);
  const id = source?.id;
  const start = source?.start ?? 0;
  const end = source?.end;

  useEffect(() => {
    setPlaying(false);
    if (!id) return;
    let cancelled = false;
    let timer: number | undefined;

    loadYouTubeApi()
      .then((YT) => {
        if (cancelled || !iframeRef.current) return;
        new YT.Player(iframeRef.current, {
          events: {
            onReady: ({ target }) => {
              if (cancelled) return;
              target.mute();
              target.playVideo();
              if (end !== undefined) {
                timer = window.setInterval(() => {
                  if (target.getCurrentTime() >= end - 0.25) {
                    target.seekTo(start, true);
                  }
                }, 250);
              }
            },
            onStateChange: ({ data }) => {
              if (cancelled) return;
              // Stay "playing" through the brief buffering after each loop seek.
              setPlaying((wasPlaying) =>
                data === YT_PLAYING
                  ? true
                  : data === YT_BUFFERING
                    ? wasPlaying
                    : false,
              );
            },
          },
        });
      })
      .catch(() => {
        // API blocked (e.g. by a content blocker): reveal the player as-is.
        if (!cancelled) setPlaying(true);
      });

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [iframeRef, id, start, end]);

  return playing;
}

/* -------------------------------- Component ------------------------------- */

interface ScrollExpandMediaProps {
  mediaType?: "video" | "image";
  mediaSrc: string;
  posterSrc?: string;
  bgImageSrc: string;
  title?: string;
  date?: string;
  scrollToExpand?: string;
  textBlend?: boolean;
  children?: ReactNode;
}

const ScrollExpandMedia = ({
  mediaType = "video",
  mediaSrc,
  posterSrc,
  bgImageSrc,
  title,
  date,
  scrollToExpand,
  textBlend,
  children,
}: ScrollExpandMediaProps) => {
  const [scrollProgress, setScrollProgress] = useState<number>(0);
  const [showContent, setShowContent] = useState<boolean>(false);
  const [mediaFullyExpanded, setMediaFullyExpanded] = useState<boolean>(false);
  const [touchStartY, setTouchStartY] = useState<number>(0);
  const [isMobileState, setIsMobileState] = useState<boolean>(false);

  const sectionRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const youTube = mediaType === "video" ? parseYouTube(mediaSrc) : null;
  const youTubePlaying = useYouTubePlayer(iframeRef, youTube);

  // For native <video>: hidden until it is actually playing.
  const [videoPlaying, setVideoPlaying] = useState<boolean>(false);
  useEffect(() => setVideoPlaying(false), [mediaSrc]);

  useEffect(() => {
    setScrollProgress(0);
    setShowContent(false);
    setMediaFullyExpanded(false);
  }, [mediaType]);

  useEffect(() => {
    const handleWheel = (e: WheelEvent) => {
      if (mediaFullyExpanded && e.deltaY < 0 && window.scrollY <= 5) {
        setMediaFullyExpanded(false);
        e.preventDefault();
      } else if (!mediaFullyExpanded) {
        e.preventDefault();
        const scrollDelta = e.deltaY * 0.0009;
        const newProgress = Math.min(
          Math.max(scrollProgress + scrollDelta, 0),
          1,
        );
        setScrollProgress(newProgress);

        if (newProgress >= 1) {
          setMediaFullyExpanded(true);
          setShowContent(true);
        } else if (newProgress < 0.75) {
          setShowContent(false);
        }
      }
    };

    const handleTouchStart = (e: TouchEvent) => {
      setTouchStartY(e.touches[0].clientY);
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!touchStartY) return;

      const touchY = e.touches[0].clientY;
      const deltaY = touchStartY - touchY;

      if (mediaFullyExpanded && deltaY < -20 && window.scrollY <= 5) {
        setMediaFullyExpanded(false);
        e.preventDefault();
      } else if (!mediaFullyExpanded) {
        e.preventDefault();
        // Increase sensitivity for mobile, especially when scrolling back
        // About two thumb swipes to fully expand; slightly faster when scrolling back.
        const scrollFactor = deltaY < 0 ? 0.004 : 0.0025;
        const scrollDelta = deltaY * scrollFactor;
        const newProgress = Math.min(
          Math.max(scrollProgress + scrollDelta, 0),
          1,
        );
        setScrollProgress(newProgress);

        if (newProgress >= 1) {
          setMediaFullyExpanded(true);
          setShowContent(true);
        } else if (newProgress < 0.75) {
          setShowContent(false);
        }

        setTouchStartY(touchY);
      }
    };

    const handleTouchEnd = (): void => {
      setTouchStartY(0);
    };

    const handleScroll = (): void => {
      if (!mediaFullyExpanded) {
        window.scrollTo(0, 0);
      }
    };

    window.addEventListener("wheel", handleWheel as unknown as EventListener, {
      passive: false,
    });
    window.addEventListener("scroll", handleScroll as EventListener);
    window.addEventListener(
      "touchstart",
      handleTouchStart as unknown as EventListener,
      { passive: false },
    );
    window.addEventListener(
      "touchmove",
      handleTouchMove as unknown as EventListener,
      { passive: false },
    );
    window.addEventListener("touchend", handleTouchEnd as EventListener);

    return () => {
      window.removeEventListener(
        "wheel",
        handleWheel as unknown as EventListener,
      );
      window.removeEventListener("scroll", handleScroll as EventListener);
      window.removeEventListener(
        "touchstart",
        handleTouchStart as unknown as EventListener,
      );
      window.removeEventListener(
        "touchmove",
        handleTouchMove as unknown as EventListener,
      );
      window.removeEventListener("touchend", handleTouchEnd as EventListener);
    };
  }, [scrollProgress, mediaFullyExpanded, touchStartY]);

  // Distance from the top of the page to the hero (e.g. a sticky navbar), so
  // the hero fills exactly the rest of the screen instead of 100dvh, which
  // would push its bottom (and the "scroll" hint) below the fold.
  const [topOffset, setTopOffset] = useState<number>(0);

  useEffect(() => {
    const measure = (): void => {
      setIsMobileState(window.innerWidth < 768);
      if (sectionRef.current) {
        setTopOffset(
          Math.max(
            0,
            Math.round(
              sectionRef.current.getBoundingClientRect().top + window.scrollY,
            ),
          ),
        );
      }
    };

    measure();
    window.addEventListener("resize", measure);

    return () => window.removeEventListener("resize", measure);
  }, []);

  const heroHeight = `calc(100dvh - ${topOffset}px)`;
  const mediaWidth = 300 + scrollProgress * (isMobileState ? 650 : 1250);
  const mediaHeight = 400 + scrollProgress * (isMobileState ? 400 : 400);
  const textTranslateX = scrollProgress * (isMobileState ? 180 : 150);

  const firstWord = title ? title.split(" ")[0] : "";
  const restOfTitle = title ? title.split(" ").slice(1).join(" ") : "";

  return (
    <div
      ref={sectionRef}
      className="transition-colors duration-700 ease-in-out overflow-x-hidden"
    >
      <section
        className="relative flex flex-col items-center justify-start"
        style={{ minHeight: heroHeight }}
      >
        <div
          className="relative w-full flex flex-col items-center"
          style={{ minHeight: heroHeight }}
        >
          <motion.div
            className="absolute inset-0 z-0 h-full"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 - scrollProgress }}
            transition={{ duration: 0.1 }}
          >
            <img
              src={bgImageSrc}
              alt=""
              aria-hidden="true"
              width={1920}
              height={1080}
              className="w-full h-full"
              style={{
                objectFit: "cover",
                objectPosition: "center",
              }}
              fetchPriority="high"
            />
            <div className="absolute inset-0 bg-black/10" />
          </motion.div>

          <div className="container mx-auto flex flex-col items-center justify-start relative z-10">
            <div
              className="flex flex-col items-center justify-center w-full relative"
              style={{ height: heroHeight }}
            >
              <div
                className="absolute z-0 top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 transition-none rounded-2xl"
                style={{
                  width: `${mediaWidth}px`,
                  height: `${mediaHeight}px`,
                  maxWidth: "95vw",
                  maxHeight: `calc(${heroHeight} * 0.9)`,
                  boxShadow: "0px 0px 50px rgba(0, 0, 0, 0.3)",
                }}
              >
                {mediaType === "video" ? (
                  youTube ? (
                    <div
                      className="relative w-full h-full pointer-events-none overflow-hidden rounded-xl"
                      style={{ containerType: "size" }}
                    >
                      {/*
                        Sized like object-cover (a 16:9 frame that always fills
                        the box), then enlarged by YT_CHROME_CROP on the top and
                        bottom so YouTube's title bar and logo are cropped off.
                      */}
                      <iframe
                        key={youTube.id}
                        ref={iframeRef}
                        src={youTubeEmbedUrl(youTube)}
                        title={title || "Background video"}
                        tabIndex={-1}
                        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 border-0"
                        style={{
                          height: `calc(max(100cqh, 56.25cqw) + 2 * ${YT_CHROME_CROP})`,
                          width: `calc((max(100cqh, 56.25cqw) + 2 * ${YT_CHROME_CROP}) * 16 / 9)`,
                        }}
                        allow="autoplay; encrypted-media; picture-in-picture"
                      />
                      {/* Covers the player's loading spinner / play button until it is really playing. */}
                      <img
                        src={posterSrc || bgImageSrc}
                        alt=""
                        aria-hidden="true"
                        className="absolute inset-0 w-full h-full object-cover transition-opacity duration-700"
                        style={{ opacity: youTubePlaying ? 0 : 1 }}
                      />
                      <div
                        className="absolute inset-0 z-10"
                        style={{ pointerEvents: "none" }}
                      ></div>

                      <motion.div
                        className="absolute inset-0 bg-black/30 rounded-xl"
                        initial={{ opacity: 0.7 }}
                        animate={{ opacity: 0.5 - scrollProgress * 0.3 }}
                        transition={{ duration: 0.2 }}
                      />
                    </div>
                  ) : (
                    <div className="relative w-full h-full pointer-events-none overflow-hidden rounded-xl">
                      {/* Poster underneath, so nothing (not even iOS Low Power
                          Mode's play glyph) shows until the video really plays. */}
                      {posterSrc && (
                        <img
                          src={posterSrc}
                          alt=""
                          aria-hidden="true"
                          className="absolute inset-0 w-full h-full object-cover"
                        />
                      )}
                      <video
                        key={mediaSrc}
                        src={mediaSrc}
                        autoPlay
                        muted
                        loop
                        playsInline
                        preload="auto"
                        className="absolute inset-0 w-full h-full object-cover transition-opacity duration-700"
                        style={{ opacity: videoPlaying ? 1 : 0 }}
                        onPlaying={() => setVideoPlaying(true)}
                        controls={false}
                        disablePictureInPicture
                        disableRemotePlayback
                      />
                      <div
                        className="absolute inset-0 z-10"
                        style={{ pointerEvents: "none" }}
                      ></div>

                      <motion.div
                        className="absolute inset-0 bg-black/30 rounded-xl"
                        initial={{ opacity: 0.7 }}
                        animate={{ opacity: 0.5 - scrollProgress * 0.3 }}
                        transition={{ duration: 0.2 }}
                      />
                    </div>
                  )
                ) : (
                  <div className="relative w-full h-full">
                    <img
                      src={mediaSrc}
                      alt={title || "Media content"}
                      width={1280}
                      height={720}
                      className="w-full h-full object-cover rounded-xl"
                    />

                    <motion.div
                      className="absolute inset-0 bg-black/50 rounded-xl"
                      initial={{ opacity: 0.7 }}
                      animate={{ opacity: 0.7 - scrollProgress * 0.3 }}
                      transition={{ duration: 0.2 }}
                    />
                  </div>
                )}

                <div className="flex flex-col items-center text-center relative z-10 mt-4 transition-none">
                  {date && (
                    <p
                      className="text-2xl text-(color:--color-green-light) [text-shadow:0_2px_12px_rgb(26_46_42/0.55)]"
                      style={{ transform: `translateX(-${textTranslateX}vw)` }}
                    >
                      {date}
                    </p>
                  )}
                  {scrollToExpand && (
                    <p
                      className="text-(color:--color-green-light) [text-shadow:0_2px_12px_rgb(26_46_42/0.55)] font-medium text-center"
                      style={{ transform: `translateX(${textTranslateX}vw)` }}
                    >
                      {scrollToExpand}
                    </p>
                  )}
                </div>
              </div>

              <div
                className={`flex items-center justify-center text-center gap-4 w-full relative z-10 transition-none flex-col ${
                  textBlend ? "mix-blend-difference" : "mix-blend-normal"
                }`}
              >
                <motion.h2
                  className="text-4xl md:text-5xl lg:text-6xl font-bold text-(color:--color-green-light) [-webkit-text-stroke:2px_var(--color-primary)] [paint-order:stroke_fill] [text-shadow:0_2px_3px_rgb(26_46_42/0.45)] transition-none"
                  style={{ transform: `translateX(-${textTranslateX}vw)` }}
                >
                  {firstWord}
                </motion.h2>
                <motion.h2
                  className="text-4xl md:text-5xl lg:text-6xl font-bold text-center text-(color:--color-green-light) [-webkit-text-stroke:2px_var(--color-primary)] [paint-order:stroke_fill] [text-shadow:0_2px_3px_rgb(26_46_42/0.45)] transition-none"
                  style={{ transform: `translateX(${textTranslateX}vw)` }}
                >
                  {restOfTitle}
                </motion.h2>
              </div>
            </div>

            <motion.section
              className="flex flex-col w-full px-8 py-10 md:px-16 lg:py-20"
              initial={{ opacity: 0 }}
              animate={{ opacity: showContent ? 1 : 0 }}
              transition={{ duration: 0.7 }}
            >
              {children}
            </motion.section>
          </div>
        </div>
      </section>
    </div>
  );
};

export default ScrollExpandMedia;
