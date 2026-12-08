import React, { useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { uploadPostImage, removePostImage } from "../lib/storage";
import { useAuth } from "../auth/context";
import { useNavigate } from "react-router-dom";
import LoadingSpinner from "../components/LoadingSpinner";

export default function CreatePost() {
  const { user, ready, error: authError } = useAuth();
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [flags, setFlags] = useState("");
  const [imageFile, setImageFile] = useState(null);
  const [imageUrlInput, setImageUrlInput] = useState("");
  const [referencedId, setReferencedId] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  function toggleFlag(flag) {
    setFlags(flags === flag ? "" : flag);
  }

  async function handleSubmit(e) {
    e.preventDefault();

    if (!title.trim()) return alert("Title required");
    if (!user) return alert("You're not signed in yet. Please refresh and try again.");

    setLoading(true);
    let uploadedUrl = null;

    try {
      let image_url = imageUrlInput.trim() || null;
      if (imageFile) {
        uploadedUrl = await uploadPostImage(imageFile, user.id);
        image_url = uploadedUrl;
      }

      // user_id is filled in by the database from the signed-in session.
      const { error } = await supabase.from("posts").insert({
        title: title.trim(),
        content: content.trim() || null,
        image_url,
        flags: flags ? [flags] : [],
        referenced_post: referencedId.trim() || null,
      });
      if (error) throw error;

      navigate("/community");
    } catch (err) {
      console.error(err);
      if (uploadedUrl) await removePostImage(uploadedUrl); // don't leave an orphaned file
      alert("Error creating post: " + (err.message || err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="create-post-container">
      <h2 className="create-post-title">Create Post</h2>
      <form onSubmit={handleSubmit} className="create-post-form">
        <div className="form-group">
          <label>Title *</label>
          <input value={title} onChange={e => setTitle(e.target.value)} placeholder="I recycled 10 plastic bottles today..." maxLength={200} required />
        </div>

        <div className="form-group">
          <label>Content</label>
          <textarea value={content} onChange={e => setContent(e.target.value)} rows="4" maxLength={5000} placeholder="Add details..."></textarea>
        </div>

        <div className="form-group">
          <label>Image (external URL)</label>
          <input value={imageUrlInput} onChange={e => setImageUrlInput(e.target.value)} placeholder="https://..." />
          <div className="form-group-small-text">Or upload an image file below</div>
        </div>

        <div className="form-group">
          <label>Upload image file</label>
          <input type="file" accept="image/jpeg,image/png,image/gif,image/webp" onChange={(e) => setImageFile(e.target.files?.[0] || null)} />
          <div className="form-group-small-text">JPEG, PNG, GIF or WebP, up to 5 MB</div>
        </div>

        <div className="form-group">
          <label>Flags</label>
          <div className="form-group-flags">
            {["Question", "Opinion", "Achievement", "Tip"].map(f => (
              <button type="button" key={f} onClick={() => toggleFlag(f)} className={`form-flag-btn ${flags === f ? "selected" : ""}`}>{f}</button>
            ))}
          </div>
        </div>

        <div className="form-group">
          <label>Reference post ID (repost)</label>
          <input value={referencedId} onChange={e => setReferencedId(e.target.value)} placeholder="Optional: id of the post you want to reference" />
        </div>

        {authError && <div className="form-group-small-text">Sign-in failed: {authError}</div>}

        <div className="form-actions">
          <button type="submit" className="btn-submit" disabled={loading || !user}>
            {loading ? "Posting..." : !ready ? "Connecting..." : "Create Post"}
          </button>
          <button type="button" onClick={() => { setTitle(""); setContent(""); setImageFile(null); setImageUrlInput(""); setFlags(""); setReferencedId(""); }} className="btn-reset">Reset</button>
        </div>

        {loading && <LoadingSpinner size={36} />}
      </form>
    </div>
  );
}
