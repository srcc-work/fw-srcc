import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl as getS3SignedUrl } from '@aws-sdk/s3-request-presigner';
import { getSignedUrl as getCloudFrontSignedUrl } from '@aws-sdk/cloudfront-signer';

// Recordings live in a Supabase Storage bucket that's now private (was
// public — anyone with a URL, no auth, could stream a recorded classroom
// session). class_recordings.url / classes.recordingUrl still store the old
// raw public-style path (LiveKit's Egress worker writes there directly via
// S3-compatible upload, unaware of any of this); every read path signs a
// short-lived URL from that stored path instead of returning it verbatim.
const RECORDING_BUCKET = 'classroom-trackrec-bucket';
const SIGNED_URL_TTL_SECONDS = 3600; // 1 hour — plenty for a single viewing session

// Everything storageUrl.ts backs (avatars, class notes, homework, exam
// images, site-content) moved here off Supabase Storage — that project was
// on the Free plan, which hard-caps the *global* Storage upload size at
// 50MB regardless of any bucket-level setting. Deliberately separate env var
// names from recording-service's own S3_*/AWS_ACCESS_KEY_ID/
// AWS_SECRET_ACCESS_KEY (recording moved to the same AWS bucket too, under
// its own recordings/ prefix — kept as separate env vars/client rather than
// sharing this module's, since recording-service's egress write path goes
// directly through LiveKit's own S3Upload, not through generateUploadUrl).
// Existing already-uploaded files stay on Supabase forever (that bucket is
// being deleted, not migrated — old files are just gone); only new uploads
// after this shipped go to S3 — see the host-based dispatch in
// signRecordingUrl below.
const awsAccessKeyId = process.env.AWS_ASSETS_ACCESS_KEY_ID;
const awsSecretAccessKey = process.env.AWS_ASSETS_SECRET_ACCESS_KEY;
const awsBucket = process.env.AWS_ASSETS_BUCKET;
const awsRegion = process.env.AWS_ASSETS_REGION;
const awsConfigured = !!(awsAccessKeyId && awsSecretAccessKey && awsBucket && awsRegion);
const awsBucketHost = awsBucket && awsRegion ? `${awsBucket}.s3.${awsRegion}.amazonaws.com` : null;

const s3Client = awsConfigured
  ? new S3Client({ region: awsRegion, credentials: { accessKeyId: awsAccessKeyId!, secretAccessKey: awsSecretAccessKey! } })
  : null;

// Fronts the same S3 bucket for reads only (uploads still PUT straight to S3 —
// egress isn't a concern on the way in, only on the way out). CloudFront's
// S3->edge fetch is always $0 and edge->viewer egress is Always Free up to
// 1TB/month (permanent, not a 12-month trial), vs paying per-GB straight off
// S3 for every recording/avatar/note view. Private origin (OAC, bucket policy
// scoped to this one distribution's ARN) means every read must be a signed
// URL — CloudFront's own signing scheme (RSA keypair + trusted key group),
// not the S3 SigV4 presign used below, so this needs its own key material.
const cloudFrontDomain = process.env.CLOUDFRONT_DOMAIN; // e.g. d1ftlla2zeh1sb.cloudfront.net
const cloudFrontKeyPairId = process.env.CLOUDFRONT_KEY_PAIR_ID;
// Base64, not the raw PEM (even \n-escaped) — a raw multiline value broke
// docker --env-file parsing in prod (it read the key's own "-----END..."
// line as a second, malformed variable name once something went wrong
// escaping it). Base64 has zero whitespace, immune to that class of bug.
const cloudFrontPrivateKey = process.env.CLOUDFRONT_PRIVATE_KEY_B64
  ? Buffer.from(process.env.CLOUDFRONT_PRIVATE_KEY_B64, 'base64').toString('utf-8')
  : undefined;
const cloudFrontConfigured = !!(cloudFrontDomain && cloudFrontKeyPairId && cloudFrontPrivateKey);

function signViaCloudFront(s3Key: string): string {
  const encodedKey = s3Key.split('/').map(encodeURIComponent).join('/');
  return getCloudFrontSignedUrl({
    url: `https://${cloudFrontDomain}/${encodedKey}`,
    keyPairId: cloudFrontKeyPairId!,
    privateKey: cloudFrontPrivateKey!,
    dateLessThan: new Date(Date.now() + SIGNED_URL_TTL_SECONDS * 1000).toISOString(),
  });
}

// Old stored value is a full URL like `${s3PublicEndpoint}/${bucket}/${objectPath}`
// (see recording-service/src/index.ts) — pull just the object path back out.
function extractObjectPath(rawUrl: string): string | null {
  if (!rawUrl.startsWith('http')) {
    return decodeURIComponent(rawUrl);
  }
  const marker = `/${RECORDING_BUCKET}/`;
  const idx = rawUrl.indexOf(marker);
  if (idx === -1) return null;
  return decodeURIComponent(rawUrl.slice(idx + marker.length));
}

// New uploads store an opaque `s3-asset:<key>` marker (see generateUploadUrl)
// instead of a real https URL, so the bucket name/region/account never shows
// up in an API request or response body — same reasoning CLAUDE.md documents
// for never returning a raw Supabase Storage URL. Also accepts the old full
// https shape (virtual-hosted style: https://<bucket>.s3.<region>.amazonaws.com/<key>)
// for backward compat with the handful of records written in the brief window
// before this marker existed. Returns null for anything else — including a
// Supabase-shaped URL, which extractObjectPath/the branch below already owns.
const S3_ASSET_MARKER = 's3-asset:';
function extractS3Key(rawUrl: string): string | null {
  if (!awsConfigured) return null;
  if (rawUrl.startsWith(S3_ASSET_MARKER)) {
    return decodeURIComponent(rawUrl.slice(S3_ASSET_MARKER.length));
  }
  if (!awsBucketHost || !rawUrl.startsWith('http')) return null;
  const marker = `${awsBucketHost}/`;
  const idx = rawUrl.indexOf(marker);
  if (idx === -1) return null;
  return decodeURIComponent(rawUrl.slice(idx + marker.length));
}

export async function signRecordingUrl(rawUrl: string | null | undefined): Promise<string | null> {
  if (!rawUrl) return null;

  // New (post-migration) uploads: full URL to our own AWS assets bucket.
  // Checked first since it's a cheap, unambiguous host match — everything
  // else falls through to the legacy Supabase path untouched.
  if (s3Client) {
    const s3Key = extractS3Key(rawUrl);
    if (s3Key) {
      if (cloudFrontConfigured) {
        try {
          return signViaCloudFront(s3Key);
        } catch {
          // fall through to a direct S3 presign below rather than fail the read
        }
      }
      try {
        return await getS3SignedUrl(s3Client, new GetObjectCommand({ Bucket: awsBucket!, Key: s3Key }), { expiresIn: SIGNED_URL_TTL_SECONDS });
      } catch {
        return rawUrl;
      }
    }
  }

  return rawUrl; // fallback
}

// Batch helper — signs every url field across a list of records in parallel,
// for the common "map over recordings" shape used everywhere this is called.
export async function signRecordingUrls<T extends { url?: string | null }>(rows: T[]): Promise<T[]> {
  return Promise.all(
    rows.map(async (row) => ({ ...row, url: await signRecordingUrl(row.url) })),
  );
}

// Same idea as signRecordingUrls but for the `avatarUrl` field shape used
// everywhere a list of users is returned (chat search/conversations,
// admin directories, etc.) — profile pictures live in the same private
// bucket as recordings, so the same signing logic applies.
export async function signAvatarUrls<T extends { avatarUrl?: string | null }>(rows: T[]): Promise<T[]> {
  return Promise.all(
    rows.map(async (row) => ({ ...row, avatarUrl: await signRecordingUrl(row.avatarUrl) })),
  );
}

// Deletes the underlying S3 object for a stored recording/asset URL — the
// counterpart to signRecordingUrl's read-side dispatch, using the same
// extractS3Key parsing so it handles both the s3-asset: marker and the raw
// https URL shape recording-service's egress worker writes directly (see
// buildS3PublicUrl there). No-op (not an error) for a legacy Supabase URL or
// when S3 isn't configured, since there's nothing this client can delete.
export async function deleteS3Object(rawUrl: string | null | undefined): Promise<void> {
  if (!rawUrl || !s3Client) return;
  const s3Key = extractS3Key(rawUrl);
  if (!s3Key) return;
  await s3Client.send(new DeleteObjectCommand({ Bucket: awsBucket!, Key: s3Key }));
}

export async function generateUploadUrl(fileName: string, folder: string = 'class-notes'): Promise<{ signedUrl: string, path: string, publicUrl: string } | null> {
  const key = `${folder}/${Date.now()}-${fileName}`;

  // New uploads go to the AWS assets bucket when configured — `path` is an
  // opaque `s3-asset:<key>` marker (not a real URL) so the bucket name/region
  // never leaves the backend in an API request/response body, while still
  // letting signRecordingUrl's dispatch tell it apart from a legacy
  // Supabase-stored path with zero schema change (see extractS3Key). No
  // ContentType bound into the signature, so the plain
  // `fetch(signedUrl, { method: 'PUT', body: file })` every frontend already
  // does keeps working unchanged.
  if (s3Client) {
    try {
      const signedUrl = await getS3SignedUrl(s3Client, new PutObjectCommand({ Bucket: awsBucket!, Key: key }), { expiresIn: 300 });
      const path = `${S3_ASSET_MARKER}${key}`;
      return { signedUrl, path, publicUrl: path };
    } catch (err) {
      console.error('Error generating S3 upload url', err);
      return null;
    }
  }

  return null;
}
