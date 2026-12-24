import { createClient } from '@supabase/supabase-js';

// Every upload/download in the app (avatars, recordings, chat/inbox
// attachments, class notes, homework, exam images, site-content) goes
// through this one file. The bucket is private - every read gets a fresh
// short-lived signed URL, callers never see a raw Supabase Storage URL or
// the project ref. Nothing is deployed yet, so unlike the codebase this was
// forked from, there's no legacy S3/CloudFront/public-bucket data to stay
// backward-compatible with - kept deliberately simple.
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const STORAGE_BUCKET = 'srcc-assets';
const SIGNED_URL_TTL_SECONDS = 3600; // 1 hour - plenty for a single viewing session

const storageConfigured = !!(supabaseUrl && supabaseServiceRoleKey);
const storage = storageConfigured
  ? createClient(supabaseUrl!, supabaseServiceRoleKey!, { auth: { persistSession: false } }).storage.from(STORAGE_BUCKET)
  : null;

// Files in somebody's private Almira. Several older endpoints sign a path the browser
// sent them, so the general helpers refuse these: only the functions at the bottom of
// this file, called after Almira's own access check, can open one.
const PRIVATE_FOLDER = 'almira/';
const isPrivate = (path: string) => decodeURIComponent(path.replace(/%(?![0-9a-f]{2})/gi, '%25')).replace(/^[./]+/, '').toLowerCase().startsWith(PRIVATE_FOLDER) || path.includes('..');

export async function signRecordingUrl(path: string | null | undefined): Promise<string | null> {
  if (!path || isPrivate(path)) return null;
  if (!storage) return path;
  const { data, error } = await storage.createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
  if (error || !data) return null;
  return data.signedUrl;
}

// Batch helper - signs every url field across a list of records in parallel,
// for the common "map over recordings" shape used everywhere this is called.
export async function signRecordingUrls<T extends { url?: string | null }>(rows: T[]): Promise<T[]> {
  return Promise.all(
    rows.map(async (row) => ({ ...row, url: await signRecordingUrl(row.url) })),
  );
}

// Same idea as signRecordingUrls but for the `avatarUrl` field shape used
// everywhere a list of users is returned (chat search/conversations,
// admin directories, etc.) - profile pictures live in the same private
// bucket as recordings, so the same signing logic applies.
export async function signAvatarUrls<T extends { avatarUrl?: string | null }>(rows: T[]): Promise<T[]> {
  return Promise.all(
    rows.map(async (row) => ({ ...row, avatarUrl: await signRecordingUrl(row.avatarUrl) })),
  );
}

// Deletes the underlying Storage object for a stored recording/asset path -
// the counterpart to signRecordingUrl's read side. No-op when Storage isn't
// configured.
export async function deleteS3Object(path: string | null | undefined): Promise<void> {
  if (!path || !storage || isPrivate(path)) return;
  await storage.remove([path]);
}

// For server-generated files (no browser client involved) - e.g. rasterized
// certificate/document-template renders - upload the bytes directly with the
// service-role key rather than round-tripping through a presigned URL, since
// there's no browser on the other end to PUT to one. Same private bucket,
// same folder-prefixed path convention as generateUploadUrl.
export async function uploadGeneratedFile(buffer: Buffer, folder: string, fileName: string, contentType: string): Promise<string | null> {
  if (!storage) return null;
  const path = `${folder}/${Date.now()}-${fileName}`;
  const { error } = await storage.upload(path, buffer, { contentType, upsert: false });
  if (error) {
    console.error('Error uploading server-generated file to Supabase Storage', error);
    return null;
  }
  return path;
}

// Server-side read counterpart to uploadGeneratedFile - fetches raw bytes
// directly (service-role key, no signed URL needed) for cases like the
// document-template render pipeline loading a background image to compose
// into a new generated file.
export async function downloadStorageObject(path: string): Promise<Buffer | null> {
  if (!storage || isPrivate(path)) return null;
  const { data, error } = await storage.download(path);
  if (error || !data) {
    console.error('Error downloading Supabase Storage object', error);
    return null;
  }
  return Buffer.from(await data.arrayBuffer());
}

export async function generateUploadUrl(fileName: string, folder: string = 'class-notes'): Promise<{ signedUrl: string, path: string, publicUrl: string } | null> {
  if (!storage) return null;
  const path = `${folder}/${Date.now()}-${fileName}`;

  // createSignedUploadUrl's URL accepts a plain PUT with the file as body -
  // same `fetch(signedUrl, { method: 'PUT', body: file })` every frontend
  // already does keeps working unchanged. `path` is returned verbatim (not a
  // real URL) so the project ref never leaves the backend in an API
  // request/response body - same reasoning as never returning a raw
  // Supabase Storage URL directly.
  const { data, error } = await storage.createSignedUploadUrl(path);
  if (error || !data) {
    console.error('Error generating Supabase Storage upload url', error);
    return null;
  }
  return { signedUrl: data.signedUrl, path, publicUrl: path };
}

// --- Almira only. Call these after checking that the person may see the item. ---
/** `download`: the name to save it under. Without it the browser shows the file. */
export async function signAlmiraFile(path: string, download?: string): Promise<string | null> {
  if (!storage) return null;
  const { data, error } = await storage.createSignedUrl(path, SIGNED_URL_TTL_SECONDS, download ? { download } : undefined);
  return error || !data ? null : data.signedUrl;
}

/** What storage says about an uploaded file, or null when nothing arrived. */
export async function storedFile(path: string): Promise<{ size: number; mime: string | null } | null> {
  if (!storage) return null;
  const { data, error } = await storage.info(path);
  if (error || !data) return null;
  return { size: Number(data.size ?? 0), mime: data.contentType ?? null };
}

/** Copies a file, so homework keeps its attachment when the original is deleted. */
export async function copyAlmiraFile(from: string, to: string): Promise<boolean> {
  if (!storage) return false;
  const { error } = await storage.copy(from, to);
  if (error) console.error('[Almira] Copy failed:', error.message);
  return !error;
}

export async function removeAlmiraFiles(paths: string[]): Promise<void> {
  if (!storage) return;
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await storage.remove(paths.slice(i, i + 100));
    if (error) console.error('[Almira] Files left in storage:', error.message);
  }
}
