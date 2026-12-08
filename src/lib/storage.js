import { supabase, STORAGE_BUCKET } from "./supabaseClient";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // keep in sync with the bucket limit

/** Uploads into "<userId>/<random>.<ext>" (the only folder RLS lets the user write). */
export async function uploadPostImage(file, userId) {
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error("Image is larger than 5 MB");
  }
  const ext = (file.name.split(".").pop() || "img").toLowerCase();
  const path = `${userId}/${crypto.randomUUID()}.${ext}`;

  const { error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(path, file, { cacheControl: "3600", upsert: false, contentType: file.type });
  if (error) throw error;

  return supabase.storage.from(STORAGE_BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Deletes an image we host. External URLs and other users' files are ignored. */
export async function removePostImage(publicUrl) {
  const marker = `/storage/v1/object/public/${STORAGE_BUCKET}/`;
  const i = publicUrl ? publicUrl.indexOf(marker) : -1;
  if (i === -1) return;

  const path = decodeURIComponent(publicUrl.slice(i + marker.length));
  const { error } = await supabase.storage.from(STORAGE_BUCKET).remove([path]);
  if (error) console.error("Could not remove image", error);
}
