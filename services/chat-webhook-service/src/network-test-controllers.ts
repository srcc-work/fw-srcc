import { verifyToken } from '../../shared/authMiddleware';

function getOrigin(headers: any) {
  return headers['origin'] || headers['referer'] || '';
}

// Fixed-size opaque payload for the client-side download-throughput
// measurement (NetworkDiagnosis.tsx on host/learn) - generated once and
// reused across requests rather than allocated per-request, since its
// content is irrelevant (only byte count and transfer time matter).
const DOWNLOAD_TEST_BYTES = 2 * 1024 * 1024; // 2MB
let downloadTestBuffer: Buffer | null = null;
function getDownloadTestBuffer(): Buffer {
  if (!downloadTestBuffer) downloadTestBuffer = Buffer.alloc(DOWNLOAD_TEST_BYTES);
  return downloadTestBuffer;
}

export const networkTestDownload = async ({ headers, set }: any) => {
  try {
    await verifyToken(headers['authorization'], getOrigin(headers));
  } catch {
    set.status = 401;
    return { success: false, error: 'Unauthorized' };
  }
  set.headers['Cache-Control'] = 'no-store';
  set.headers['Content-Type'] = 'application/octet-stream';
  return getDownloadTestBuffer();
};

// Reads and discards the body - only the byte count and elapsed time (both
// measured client-side) matter for the upload-throughput measurement.
export const networkTestUpload = async ({ headers, request, set }: any) => {
  try {
    await verifyToken(headers['authorization'], getOrigin(headers));
  } catch {
    set.status = 401;
    return { success: false, error: 'Unauthorized' };
  }
  const buf = await request.arrayBuffer();
  return { success: true, bytesReceived: buf.byteLength };
};
