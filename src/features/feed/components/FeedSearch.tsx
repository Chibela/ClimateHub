import { useEffect, useId, useState, type FormEvent } from "react";
import { Search, X } from "lucide-react";
import { TOPICS, type Topic } from "../types";

interface FeedSearchProps {
  /** The search currently applied to the feed (from the URL). */
  search: string;
  topic: Topic | null;
  onSearch: (search: string) => void;
  onTopic: (topic: Topic | null) => void;
}

const DEBOUNCE_MS = 350;

/** Search box plus topic chips at the top of the feed. */
export default function FeedSearch({ search, topic, onSearch, onTopic }: FeedSearchProps) {
  const uid = useId();
  const [text, setText] = useState(search);
  const [applied, setApplied] = useState(search);

  // Follow outside changes (e.g. "Clear filters", back button).
  if (search !== applied) {
    setApplied(search);
    setText(search);
  }

  // Search as you type, once typing pauses.
  useEffect(() => {
    const next = text.trim();
    if (next === search) return;
    const t = setTimeout(() => onSearch(next), DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [text, search, onSearch]);

  function submit(e: FormEvent) {
    e.preventDefault();
    onSearch(text.trim());
  }

  return (
    <div className="feed-card feed-search">
      <form role="search" className="feed-search__box" onSubmit={submit}>
        <Search size={18} className="feed-search__icon" aria-hidden="true" />
        <label htmlFor={`${uid}-q`} className="feed-sr-only">
          Search posts
        </label>
        <input
          id={`${uid}-q`}
          type="search"
          value={text}
          maxLength={100}
          placeholder="Search posts…"
          enterKeyHint="search"
          autoComplete="off"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && text) {
              e.preventDefault();
              setText("");
              onSearch("");
            }
          }}
        />
        {text && (
          <button
            type="button"
            className="feed-icon-btn feed-icon-btn--sm"
            aria-label="Clear search"
            onClick={() => {
              setText("");
              onSearch("");
            }}
          >
            <X size={18} aria-hidden="true" />
          </button>
        )}
      </form>

      <div className="feed-search__topics" role="group" aria-label="Filter by topic">
        <button type="button" className="feed-chip feed-chip--button" aria-pressed={topic === null} onClick={() => onTopic(null)}>
          All
        </button>
        {TOPICS.map((t) => (
          <button
            key={t}
            type="button"
            className="feed-chip feed-chip--button"
            aria-pressed={topic === t}
            onClick={() => onTopic(topic === t ? null : t)}
          >
            {t}
          </button>
        ))}
      </div>
    </div>
  );
}
