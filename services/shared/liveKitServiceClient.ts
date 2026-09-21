// Service-discovery client for recording-service - originally just for
// recording control, renamed (from recordingService.ts) once live-class
// moderation calls (mute/kick a participant) started routing through here
// too, since recording-service is the only service with a LiveKit
// RoomServiceClient instance already wired up.

let cachedUrl: string | null = null;

export async function getRecordingServiceUrl(): Promise<string> {
  if (cachedUrl) return cachedUrl;

  if (process.env.RECORDING_SERVICE_URL) {
    cachedUrl = process.env.RECORDING_SERVICE_URL;
    return cachedUrl;
  }

  // Fallbacks:
  // In docker-compose: http://recording-service:3115
  // In local bun dev: http://127.0.0.1:3005
  // Default fallback: http://127.0.0.1:3115
  const candidates = [
    'http://recording-service:3115',
    'http://127.0.0.1:3005',
    'http://127.0.0.1:3115'
  ];

  for (const url of candidates) {
    try {
      // Send a quick head/get request to see if the server responds. Must be
      // an unauthenticated route - /api/active-recordings started requiring a
      // bearer token in the RBAC-hardening pass, which would make every
      // candidate here look unreachable (401, not 200) and break discovery.
      const controller = new AbortController();
      const id = setTimeout(() => controller.abort(), 800);
      const res = await fetch(`${url}/health`, {
        method: 'GET',
        signal: controller.signal
      });
      clearTimeout(id);
      if (res.ok) {
        console.log(`[Recording Service Discovery] Discovered active service at: ${url}`);
        cachedUrl = url;
        return url;
      }
    } catch (err) {
      // ignore and try next
    }
  }

  // Default fallback if none respond
  return 'http://127.0.0.1:3005';
}

// Shared secret proving a call actually came from another backend service, not
// a public client hitting an internal-only route directly. Reuses
// LIVEKIT_API_SECRET rather than introducing a new env var to provision -
// every service that needs to call recording-service already has it (LiveKit
// token minting/RoomServiceClient both require it), so this needed no new
// Render config to deploy.
export function internalServiceSecret(): string {
  return process.env.LIVEKIT_API_SECRET || '';
}

export async function fetchRecordingService(path: string, options: any = {}): Promise<Response> {
  const baseUrl = await getRecordingServiceUrl();
  const url = `${baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl}${path}`;
  const headers = { ...(options.headers || {}), 'X-Internal-Secret': internalServiceSecret() };
  return fetch(url, { ...options, headers });
}

// Live-class moderation helpers - thin wrappers over the internal (non-
// gateway-exposed) recording-service routes that actually call LiveKit's
// RoomServiceClient. Room is always the classId (LiveKit room name
// convention used everywhere else in this codebase).
export async function muteParticipantTracks(room: string, identity: string, opts: { muteMic?: boolean; muteCam?: boolean; muteScreen?: boolean }): Promise<Response> {
  return fetchRecordingService('/api/mute-participant', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ room, identity, ...opts }),
  });
}

export async function kickParticipant(room: string, identity: string): Promise<Response> {
  return fetchRecordingService('/api/kick-participant', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ room, identity }),
  });
}
