import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Camera, Pencil, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { MAX_IMAGE_BYTES } from "@/lib/storage";
import { ALIAS_MAX, AliasTakenError, BIO_MAX, normalizeAlias, validateAlias } from "../lib/alias";
import { makeAvatar } from "../lib/image";
import { useProfile } from "../hooks/useProfile";
import Avatar from "./Avatar";
import { useToast } from "./Toast";

const ACCEPTED = ["image/jpeg", "image/png", "image/gif", "image/webp"];

/**
 * The visitor's own anonymous profile: alias, picture and bio. Whatever
 * is set here goes on their new posts and comments automatically.
 */
export default function ProfileCard() {
  const { profile, ready, editRequest } = useProfile();
  const [editing, setEditing] = useState(false);
  const [lastRequest, setLastRequest] = useState(editRequest);
  const cardRef = useRef<HTMLElement>(null);
  const editButtonRef = useRef<HTMLButtonElement>(null);

  // "Edit profile" from the composer opens the editor here.
  if (editRequest !== lastRequest) {
    setLastRequest(editRequest);
    setEditing(true);
  }
  useEffect(() => {
    if (editRequest > 0) cardRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [editRequest]);

  function finishEditing() {
    setEditing(false);
    requestAnimationFrame(() => editButtonRef.current?.focus());
  }

  return (
    <section ref={cardRef} className="feed-card profile-card" aria-labelledby="profile-card-title">
      <div className="profile-card__banner" aria-hidden="true" />
      <h2 id="profile-card-title" className="feed-sr-only">
        Your profile
      </h2>

      {editing ? (
        <ProfileEditor onDone={finishEditing} />
      ) : (
        <div className="profile-card__view">
          <div className="profile-card__avatar">
            <Avatar src={profile.avatarUrl} size="lg" />
          </div>
          <div className="profile-card__text">
            <p className={cn("profile-card__alias", !profile.alias && "is-placeholder")}>
              {ready ? (profile.alias ?? "Anonymous") : " "}
            </p>
            {ready && (
              <p className={cn("profile-card__bio", !profile.bio && "is-placeholder")}>
                {profile.bio ?? (profile.alias ? "No bio yet." : "Choose an alias so people recognise your posts.")}
              </p>
            )}
          </div>
          <button
            ref={editButtonRef}
            type="button"
            className="feed-btn feed-btn--secondary feed-btn--sm profile-card__edit"
            onClick={() => setEditing(true)}
            disabled={!ready}
          >
            <Pencil size={16} aria-hidden="true" />
            Edit profile
          </button>
          <p className="profile-card__note">No account needed. Your profile is saved in this browser.</p>
        </div>
      )}
    </section>
  );
}

function ProfileEditor({ onDone }: { onDone: () => void }) {
  const { profile, save } = useProfile();
  const toast = useToast();
  const uid = useId();
  const [alias, setAlias] = useState(profile.alias ?? "");
  const [bio, setBio] = useState(profile.bio ?? "");
  // undefined = keep the current picture, null = remove, Blob = new picture
  const [avatar, setAvatar] = useState<Blob | null | undefined>(undefined);
  const [preview, setPreview] = useState<string | null>(profile.avatarUrl);
  const [aliasError, setAliasError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const aliasRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    aliasRef.current?.focus();
  }, []);

  // Free the preview URL of a picked file.
  useEffect(() => {
    if (!preview?.startsWith("blob:")) return;
    return () => URL.revokeObjectURL(preview);
  }, [preview]);

  async function pickPicture(file: File | undefined) {
    if (!file) return;
    if (!ACCEPTED.includes(file.type) || file.size > MAX_IMAGE_BYTES) {
      toast("Pick a JPEG, PNG, GIF or WebP picture up to 5 MB");
      return;
    }
    try {
      const small = await makeAvatar(file);
      setAvatar(small);
      setPreview(URL.createObjectURL(small));
    } catch (err) {
      console.error(err);
      toast("Couldn't read that picture. Try another one.");
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const cleanAlias = normalizeAlias(alias);
    const problem = cleanAlias ? validateAlias(cleanAlias) : null;
    if (problem) {
      setAliasError(problem);
      aliasRef.current?.focus();
      return;
    }
    setBusy(true);
    try {
      await save({ alias: cleanAlias || null, bio: bio.trim() || null, avatar });
      toast("Profile saved. New posts will use it.");
      onDone();
    } catch (err) {
      if (err instanceof AliasTakenError) {
        setAliasError(err.message);
        aliasRef.current?.focus();
      } else {
        console.error(err);
        toast("Couldn't save your profile. Please try again.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="profile-editor" onSubmit={submit} noValidate>
      <div className="profile-editor__picture">
        <Avatar src={preview} size="lg" />
        <div className="profile-editor__picture-actions">
          <input
            ref={fileRef}
            type="file"
            accept={ACCEPTED.join(",")}
            hidden
            onChange={(e) => {
              pickPicture(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <button type="button" className="feed-tool-btn" onClick={() => fileRef.current?.click()}>
            <Camera size={18} aria-hidden="true" />
            {preview ? "Change photo" : "Add photo"}
          </button>
          {preview && (
            <button
              type="button"
              className="feed-tool-btn"
              onClick={() => {
                setAvatar(null);
                setPreview(null);
              }}
            >
              <Trash2 size={18} aria-hidden="true" />
              Remove
            </button>
          )}
        </div>
      </div>

      <div className="profile-editor__field">
        <label htmlFor={`${uid}-alias`}>Alias</label>
        <input
          id={`${uid}-alias`}
          ref={aliasRef}
          type="text"
          value={alias}
          maxLength={ALIAS_MAX}
          placeholder="e.g. River Keeper"
          autoComplete="off"
          aria-invalid={aliasError ? true : undefined}
          aria-describedby={`${uid}-alias-hint${aliasError ? ` ${uid}-alias-error` : ""}`}
          onChange={(e) => {
            setAlias(e.target.value);
            setAliasError(null);
          }}
        />
        {aliasError && (
          <p id={`${uid}-alias-error`} className="profile-editor__error" role="alert">
            {aliasError}
          </p>
        )}
        <p id={`${uid}-alias-hint`} className="profile-editor__hint">
          Leave empty for a random “Anonymous …” name on each post.
        </p>
      </div>

      <div className="profile-editor__field">
        <label htmlFor={`${uid}-bio`}>Bio</label>
        <textarea
          id={`${uid}-bio`}
          rows={3}
          value={bio}
          maxLength={BIO_MAX}
          placeholder="What's your climate thing?"
          aria-describedby={`${uid}-bio-count`}
          onChange={(e) => setBio(e.target.value)}
        />
        <p id={`${uid}-bio-count`} className="profile-editor__hint profile-editor__count">
          {bio.length}/{BIO_MAX}
        </p>
      </div>

      <p className="profile-editor__hint">
        Used on your new posts and comments. Earlier ones keep the name and photo they were posted with.
      </p>

      <div className="profile-editor__actions">
        <button type="button" className="feed-btn feed-btn--ghost feed-btn--sm" onClick={onDone} disabled={busy}>
          Cancel
        </button>
        <button type="submit" className="feed-btn feed-btn--primary feed-btn--sm" disabled={busy}>
          {busy ? "Saving…" : "Save"}
        </button>
      </div>
    </form>
  );
}
