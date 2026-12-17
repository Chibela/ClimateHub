import { useEffect, useId, useRef, useState, type FocusEvent, type FormEvent } from "react";
import { ImagePlus, Tag, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { MAX_IMAGE_BYTES } from "@/lib/storage";
import { MAX_PHOTOS, MAX_POST_LENGTH, TOPICS, type NewPostInput, type Topic } from "../types";
import Avatar from "./Avatar";
import { useProfile } from "../hooks/useProfile";
import { useToast } from "./Toast";

const ACCEPTED = ["image/jpeg", "image/png", "image/gif", "image/webp"];

interface DraftPhoto {
  key: string;
  file: File;
  preview: string;
  alt: string;
}

interface ComposerProps {
  /** Resolves when the post is saved; throws on failure. */
  onSubmit: (input: NewPostInput) => Promise<void>;
  /** Changes when the Create tab asks for the composer: open and focus it. */
  focusSignal?: number;
}

export default function Composer({ onSubmit, focusSignal }: ComposerProps) {
  const { profile, ready: profileReady, startEditing } = useProfile();
  const toast = useToast();
  const uid = useId();
  const [expanded, setExpanded] = useState(false);
  const [text, setText] = useState("");
  const [topic, setTopic] = useState<Topic | null>(null);
  const [topicsOpen, setTopicsOpen] = useState(false);
  const [photos, setPhotos] = useState<DraftPhoto[]>([]);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const photosRef = useRef(photos);

  // Free the preview URLs when the composer goes away.
  useEffect(() => {
    photosRef.current = photos;
  });
  useEffect(() => () => photosRef.current.forEach((p) => URL.revokeObjectURL(p.preview)), []);

  // Create tab: bring the composer into view and start typing.
  useEffect(() => {
    if (!focusSignal) return;
    const el = textRef.current;
    el?.focus({ preventScroll: true });
    el?.closest("form")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [focusSignal]);

  const length = text.length;
  const hasContent = text.trim().length > 0 || photos.length > 0;
  const canPost = hasContent && !busy;

  function addFiles(files: FileList | null) {
    if (!files) return;
    const room = MAX_PHOTOS - photos.length;
    const picked = [...files];
    const valid = picked.filter((f) => ACCEPTED.includes(f.type) && f.size <= MAX_IMAGE_BYTES).slice(0, room);
    if (valid.length < picked.length) {
      toast(`Up to ${MAX_PHOTOS} photos: JPEG, PNG, GIF or WebP, 5 MB each`);
    }
    setPhotos((ps) => [
      ...ps,
      ...valid.map((file) => ({ key: crypto.randomUUID(), file, preview: URL.createObjectURL(file), alt: "" })),
    ]);
    setExpanded(true);
  }

  function removePhoto(key: string) {
    setPhotos((ps) => {
      const gone = ps.find((p) => p.key === key);
      if (gone) URL.revokeObjectURL(gone.preview);
      return ps.filter((p) => p.key !== key);
    });
  }

  function reset() {
    photos.forEach((p) => URL.revokeObjectURL(p.preview));
    setText("");
    setTopic(null);
    setTopicsOpen(false);
    setPhotos([]);
    setExpanded(false);
  }

  async function submit(e?: FormEvent) {
    e?.preventDefault();
    if (!canPost) return;
    setBusy(true);
    try {
      await onSubmit({ text, topic, photos: photos.map(({ file, alt }) => ({ file, alt })) });
      reset();
      textRef.current?.blur();
    } catch (err) {
      console.error(err);
      toast("Couldn't publish your post. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  // Collapse again when focus leaves an empty composer.
  function onBlur(e: FocusEvent<HTMLFormElement>) {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null) && !hasContent && !topic) {
      setExpanded(false);
      setTopicsOpen(false);
    }
  }

  return (
    <form className={cn("feed-card feed-composer", expanded && "is-expanded")} onSubmit={submit} onBlur={onBlur}>
      {/* Shown when the composer sits in its own column (desktop). */}
      <h2 className="feed-composer__title">Create a post</h2>
      <div className="feed-composer__row">
        <Avatar src={profile.avatarUrl} />
        <label htmlFor={`${uid}-text`} className="feed-sr-only">
          Share something with the community
        </label>
        <textarea
          id={`${uid}-text`}
          ref={textRef}
          className="feed-composer__input"
          rows={expanded ? 4 : 1}
          value={text}
          maxLength={MAX_POST_LENGTH}
          placeholder="Share something with the community…"
          aria-describedby={`${uid}-count`}
          onFocus={() => setExpanded(true)}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) submit();
            if (e.key === "Escape" && !hasContent) e.currentTarget.blur();
          }}
        />
      </div>

      {expanded && profileReady && (
        <p className="feed-alias">
          Posting as <strong>{profile.alias ?? "a random anonymous name"}</strong>
          <button type="button" className="feed-link-btn feed-alias__toggle" onClick={startEditing}>
            {profile.alias ? "Edit profile" : "Choose an alias"}
          </button>
        </p>
      )}

      {photos.length > 0 && (
        <ul className="feed-composer__photos">
          {photos.map((p, i) => (
            <li key={p.key} className="feed-composer__photo">
              <img src={p.preview} alt="" />
              <button
                type="button"
                className="feed-composer__photo-remove"
                aria-label={`Remove photo ${i + 1}`}
                onClick={() => removePhoto(p.key)}
              >
                <X size={16} aria-hidden="true" />
              </button>
              <input
                type="text"
                className="feed-composer__alt"
                value={p.alt}
                maxLength={300}
                placeholder="Describe this photo"
                aria-label={`Description of photo ${i + 1} (for screen readers)`}
                onChange={(e) =>
                  setPhotos((ps) => ps.map((x) => (x.key === p.key ? { ...x, alt: e.target.value } : x)))
                }
              />
            </li>
          ))}
        </ul>
      )}

      {topicsOpen && (
        <div className="feed-composer__topics" role="group" aria-label="Choose a topic">
          {TOPICS.map((t) => (
            <button
              key={t}
              type="button"
              className="feed-chip feed-chip--button"
              aria-pressed={topic === t}
              onClick={() => setTopic(topic === t ? null : t)}
            >
              {t}
            </button>
          ))}
        </div>
      )}

      <div className="feed-composer__toolbar">
        <div className="feed-composer__tools">
          <input
            ref={fileRef}
            type="file"
            accept={ACCEPTED.join(",")}
            multiple
            hidden
            onChange={(e) => {
              addFiles(e.target.files);
              e.target.value = ""; // allow picking the same file again
            }}
          />
          <button
            type="button"
            className="feed-tool-btn"
            onClick={() => fileRef.current?.click()}
            disabled={photos.length >= MAX_PHOTOS}
          >
            <ImagePlus size={20} aria-hidden="true" />
            Photo
          </button>
          <button
            type="button"
            className={cn("feed-tool-btn", topic && "is-active")}
            aria-expanded={topicsOpen}
            onClick={() => {
              setTopicsOpen((o) => !o);
              setExpanded(true);
            }}
          >
            <Tag size={20} aria-hidden="true" />
            {topic ?? "Topic"}
          </button>
        </div>

        <div className="feed-composer__submit">
          <span
            id={`${uid}-count`}
            className={cn("feed-composer__count", length > MAX_POST_LENGTH * 0.9 && "is-near-limit")}
            hidden={!expanded}
          >
            {length}/{MAX_POST_LENGTH}
            <span className="feed-sr-only"> characters</span>
          </span>
          <button type="submit" className="feed-btn feed-btn--primary" disabled={!canPost}>
            {busy ? "Posting…" : "Post"}
          </button>
        </div>
      </div>
    </form>
  );
}
