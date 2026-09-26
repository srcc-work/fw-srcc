// Single source of truth for what the health-check cron pings and what the
// admin Platform Status tab displays - shared between healthCheckJob.ts (does
// the actual checking) and platformControllers.ts (shapes the admin API
// response), so the two can never drift out of sync on names/order.

export type TargetType = 'backend' | 'frontend' | 'infra' | 'third-party';

export interface MonitorTarget {
  name: string;
  type: TargetType;
  description: string;
  // HTTP(S) URL for a plain fetch-and-check. Omitted for targets that need
  // special-cased logic (redis ping, third-party StatusPage.io lookups) -
  // healthCheckJob.ts branches on `name` for those instead.
  checkUrl?: string;
}

// Each backend is its own Render web service since the 2026-09-21
// multi-service restructure (was one shared container reachable via
// 127.0.0.1) - defaults point at the real deployed SRCC services, override
// per-service via env if that ever changes (e.g. moving off Render).
const authServiceUrl = process.env.AUTH_SERVICE_URL || 'http://127.0.0.1:3111';
const schedulingServiceUrl = process.env.SCHEDULING_SERVICE_URL || 'http://127.0.0.1:3112';
const chatServiceUrl = process.env.CHAT_SERVICE_URL || 'http://127.0.0.1:3113';
const examServiceUrl = process.env.EXAM_SERVICE_URL || 'http://127.0.0.1:3114';
const recordingServiceUrl = process.env.RECORDING_SERVICE_URL || 'http://127.0.0.1:3115';

function frontendTarget(name: string, description: string, url?: string): MonitorTarget[] {
  return url ? [{ name, type: 'frontend', description, checkUrl: url }] : [];
}

export const MONITOR_TARGETS: MonitorTarget[] = [
  { name: 'auth-service', type: 'backend', description: 'Auth & Identity microservice - Bun/Elysia, Render', checkUrl: `${authServiceUrl}/health` },
  { name: 'scheduling-service', type: 'backend', description: 'Scheduling & Session Host microservice - Bun/Elysia, Render', checkUrl: `${schedulingServiceUrl}/health` },
  { name: 'chat-webhook-service', type: 'backend', description: 'Chat/Whiteboard relay + Webhooks microservice - Bun/Elysia, Render', checkUrl: `${chatServiceUrl}/health` },
  { name: 'exam-service', type: 'backend', description: 'Exams microservice - Bun/Elysia, Render', checkUrl: `${examServiceUrl}/health` },
  { name: 'recording-service', type: 'backend', description: 'Recording orchestration microservice - Bun/Elysia, Render', checkUrl: `${recordingServiceUrl}/health` },
  // Frontend checks are env-driven (no default domain exists yet) - a target is
  // only monitored once its URL env var is set.
  ...frontendTarget('teach-frontend', 'Teacher portal - Next.js', process.env.TEACH_FRONTEND_URL),
  ...frontendTarget('class-frontend', 'Student portal - Next.js', process.env.CLASS_FRONTEND_URL),
  ...frontendTarget('admin-frontend', 'Admin portal - Next.js', process.env.ADMIN_FRONTEND_URL),
  ...frontendTarget('login-frontend', 'Centralized login - Next.js', process.env.LOGIN_FRONTEND_URL),
  ...frontendTarget('landing-frontend', 'Public marketing site - Next.js', process.env.LANDING_FRONTEND_URL),
  // Self-hosted, not a managed service - runs as its own container on the
  // same EC2 box/docker network as the backend (see deploy-ec2.sh's
  // `--network` docker network + `REDIS_URL=redis://redis:6379`), so there's
  // no separate "Redis platform" to check the status of - checkRedis()
  // (healthCheckJob.ts) pings it directly instead.
  { name: 'redis', type: 'infra', description: 'Redis cache/pub-sub - ioredis, self-hosted Docker container on the EC2 box' },
  // Replaces the old render-platform StatusPage check - prod moved off
  // Render (see CLAUDE.md's EC2 deploy section) and a raw EC2 instance has
  // no equivalent public status-page feed. This is the actually-useful
  // signal in its place: an EXTERNAL check through the real public gateway
  // (nginx on the box, the public API gateway), unlike the 5 backend checks above
  // which hit 127.0.0.1 loopback and only prove the individual service
  // process is alive - not that the box itself is reachable, nginx is
  // routing, DNS/TLS/Cloudflare in front of it are fine, etc.
  { name: 'ec2-backend', type: 'infra', description: 'EC2 host - nginx gateway + all 5 services in one Docker container, checked externally via the public API gateway', ...(process.env.PUBLIC_GATEWAY_URL ? { checkUrl: `${process.env.PUBLIC_GATEWAY_URL}/health` } : {}) },
  { name: 'cloudflare', type: 'third-party', description: 'Cloudflare (Turnstile captcha provider) platform status' },
  { name: 'livekit', type: 'third-party', description: 'LiveKit Cloud (audio/video/whiteboard realtime) platform status' },
];
