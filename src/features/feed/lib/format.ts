/** "now", "5m", "2h", "3d", "8w", "2y" */
export function timeAgo(iso: string, now = Date.now()): string {
  const seconds = Math.max(0, (now - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return "now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  const weeks = Math.floor(days / 7);
  if (weeks < 52) return `${weeks}w`;
  return `${Math.floor(days / 365)}y`;
}

export function fullDate(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

/** 156000 -> "156K" */
export function compactCount(n: number): string {
  return compact.format(n);
}

// Same rule as the database's extract_hashtags(): "#" followed by letters,
// digits or underscores.
const HASHTAG = /#([\p{L}\p{N}_]+)/gu;

export type TextPart = { kind: "text"; value: string } | { kind: "tag"; value: string; tag: string };

/** Split text into plain runs and hashtags. */
export function splitHashtags(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let last = 0;
  for (const match of text.matchAll(HASHTAG)) {
    const start = match.index ?? 0;
    if (start > last) parts.push({ kind: "text", value: text.slice(last, start) });
    parts.push({ kind: "tag", value: match[0], tag: match[1].toLowerCase() });
    last = start + match[0].length;
  }
  if (last < text.length) parts.push({ kind: "text", value: text.slice(last) });
  return parts;
}

export function extractHashtags(text: string): string[] {
  return [...new Set(splitHashtags(text).flatMap((p) => (p.kind === "tag" ? [p.tag] : [])))];
}

export function postUrl(id: string | number): string {
  return `${window.location.origin}/post/${encodeURIComponent(String(id))}`;
}

/** Clipboard with a fallback for older browsers and non-secure origins. */
export async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    return;
  } catch {
    // fall through
  }
  const el = document.createElement("textarea");
  el.value = text;
  el.setAttribute("readonly", "");
  el.style.position = "fixed";
  el.style.opacity = "0";
  document.body.appendChild(el);
  el.select();
  const ok = document.execCommand("copy");
  el.remove();
  if (!ok) throw new Error("Copy failed");
}
