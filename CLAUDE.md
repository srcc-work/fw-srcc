# CLAUDE.md

This project (working name `fw-srcc`, folder `D:\codes\fw-srcc`) is a fresh spin-off of `D:\codes\fw-flextudy` (a live-tutoring platform, "Flextudy"), created 2026-09-05 by copying that repo's services/frontends and stripping the mobile apps and the parent portal. **It is a separate, unrelated git repo with fresh history — do not assume shared git history, shared deploy infra, or a shared database with fw-flextudy.** Real branding (name, logos, domain, color scheme) has not been decided yet — the user will provide these later. Until then, keep placeholder copy generic ("the coaching center", "the platform") rather than inventing a name.

## What this project actually is

A simple coaching-center platform: teachers run live classes (LiveKit video + shared Excalidraw whiteboard/screenshare), classes get recorded, admin creates batches/schedules and manages students/teachers directly. **No parents, no mobile apps, no bundles/packages, no demo booking, no self-serve payment** — see "Known cruft to strip" below, all of that is still physically present in the copied code and needs to be removed once the user gives more detail.

## Read this before doing anything non-trivial

1. **Ask the user for missing decisions rather than guessing** — this repo was scaffolded ahead of a full spec. Branding, exact enrollment flow, and the "strip cruft" list below are all still open. If a task touches one of those areas, confirm scope first.
2. Everything below marked (inherited from fw-flextudy, unverified for this project) describes how the *copied* code currently works, not necessarily how this project should end up working.

## Known cruft to strip (present in the copied code, not yet removed)

Copied wholesale from fw-flextudy rather than surgically stripped, since the exact replacement flow wasn't decided yet at scaffold time. Don't silently delete these as drive-by cleanup — confirm with the user first, since deleting the wrong thing (e.g. a table another feature secretly depends on) is hard to undo. But treat all of it as **on the chopping block**, not as this project's real feature set:

- **Parent role/portal** — `services/shared/schema.ts` still has `parents` table, `PARENT` in role/enum unions (e.g. `broadcastTargetRoleEnum`), `parentControllers.ts`/`parentJoinRoom` in scheduling-service, parent-link-relationship migration, etc. `frontends/parents` and `frontends/prelaunch` were **not copied** (dropped at scaffold time), but backend PARENT-role plumbing is still fully present and referenced from shared code paths (auth middleware role resolution, notifications, chat). Removing it cleanly needs an audit, not a find-replace.
- **Bundles** (`bundleControllers.ts`, `bundles` table, `batchPurchaseDetailsControllers.ts`) — the "sell a package of batches" commerce concept. Not needed ("we won't be selling anything").
- **Payments** (`paymentControllers.ts`, `teacherPaymentControllers.ts`, `razorpay.ts`, `payments`/`checkoutSessions` tables, `razorpayOrderId`/`razorpayPaymentId` columns) — Razorpay integration tied to bundle purchases. Not needed unless the coaching center wants online fee collection later (separate decision from bundles).
- **Demo booking / self-serve signup** — `frontends/landing`'s `BookDemoModal.tsx` → `POST /auth/register` flow that creates a STUDENT account + seeds `studentPreferences`/`studentSubjectSlots`/`studentRequests` (the admin preference-matching pipeline). Decided replacement: **admin creates students manually** instead — no public signup, no demo slot, no batch-size preference capture. The preference-matching tables (`studentPreferences`, `studentSubjectSlots`, `studentRequests`, `requestAssignments`) may still be worth keeping in some reduced form for "admin manually assigns a student to a batch," but the demo-specific fields (`demoTimeSlot`, `batchSizePreference`, parent contact capture) are demo-flow-specific and probably go.
- **`teacher_applications`** — the "Teach With Us" landing lead-capture table. No self-serve teacher signup was requested either; admin presumably creates teacher accounts directly, same as students. Confirm with user.
- **`frontends/landing`** — was kept at scaffold time as a placeholder ("keep, strip demo/signup later" per user's explicit choice), but currently still contains the full demo-booking UI. Needs reworking into a plain marketing/info site, or dropping entirely if the coaching center doesn't need a public marketing site.
- **Renewal/subscription cron logic** tied to bundles (`renewalControllers.ts`) — batch auto-renewal exists today because bundles have expiry/renewal cycles; check whether a subscription-less coaching center still wants auto-renewing batches at all, or whether batches should just run indefinitely until admin ends them.

## What's confirmed to keep, as-is in shape (exact UI/branding TBD)

- **Classroom + recording, in full** — LiveKit live video, Excalidraw whiteboard (both `'whiteboard'` live-sync mode and `'screenshare'` teacher-screenshare mode, see `whiteboardMode` enum), LiveKit Egress recording pipeline, recording replay viewer. This is the core product; nothing here should be cut without the user saying so explicitly.
- **Scheduling / batches** — creating batches, timetables, generating classes from a recurring schedule, admin batch create/edit UI. Just without the bundle-purchase angle.
- **Exam service** — exams/submissions/progress tracking, kept per explicit instruction ("all microservices same except parents").
- **Admin, auth, host (teacher), learn (student) frontends** — kept. `frontends/parents` and `frontends/prelaunch` were dropped.
- **Mantine + Tabler icons as the only UI/icon library**, Tailwind as a utility layer on top — same design-system convention as fw-flextudy, carried over deliberately. Do not introduce another component library. New color scheme/theme tokens pending from the user.
- **Responsive** requirement was explicit — don't regress the existing mobile-web breakpoints when touching shared components.

## What was intentionally NOT copied

- **No mobile apps.** fw-flextudy has a separate sibling repo (`fw-flextudy-app`, Expo/React Native student/teacher/parent apps) — this project has no mobile equivalent and none is planned. Don't create one unless explicitly asked.
- `frontends/parents`, `frontends/prelaunch` — dropped, see above.
- Secrets and machine-specific state: no `.env*` files, no `.pem` keys, no lockfiles (`bun.lock`/`package-lock.json`), no `node_modules`, no `qa/`/`scratch/` scratch dirs, no prod SQL dumps/logs. **Every service and frontend needs its own fresh env file and its own credentials for whatever DB/Supabase-or-equivalent/LiveKit project this platform ends up using** — none of fw-flextudy's prod credentials were carried over, and they must never be reused for this project (separate product, separate data).
- Root-level scratch/one-off files from fw-flextudy (SQL dumps, EC2 logs, `.docx` cost reports, personal `todo-*.txt`) — none of that was relevant here.
- `.github/workflows/` (CI/deploy automation) — not copied, since it's wired to fw-flextudy's specific EC2 host/secrets. See "Infra — nothing is deployed yet" below.

## Infra — nothing is deployed yet

This repo has no EC2 box, no Vercel projects, no domain, no database of its own yet — all of that needs to be provisioned fresh when the user is ready (do not reuse fw-flextudy's EC2 instance, RDS/Supabase project, or Vercel projects; this is meant to be a fully separate deployment, not a second tenant on shared infra, unless the user says otherwise). `drizzle.config.ts` reads `DATABASE_URL` from env (already fixed relative to fw-flextudy's version, which has a hardcoded prod connection string — this project's copy does not) — create `services/.env.local` with a real (new, project-specific) `DATABASE_URL` before running any Drizzle command.

fw-flextudy's deploy pattern (documented here as a reference template, not yet wired up for this project): backend on EC2 via a GitHub Actions workflow that SSHes in and does a full Docker rebuild+recreate (never `docker restart`, since that silently keeps a stale `--env-file` snapshot); frontends on Vercel, one project per Next.js app, each with a path-filtered ignore-build-step so unrelated frontends don't redeploy. Reapply this pattern (or a different one, if the user prefers) once real infra exists.

## Project overview (inherited from fw-flextudy, structurally unchanged)

Monorepo of independently deployable microservices (`/services`) and micro-frontends (`/frontends`). No root `package.json`/workspace tool tying them together — each service and each frontend has its own lockfile and is run/built independently.

- **Backend (`/services`)**: Bun + Elysia microservices sharing one Postgres database via a common `shared/` module.
- **Frontend (`/frontends`)**: Next.js apps (`landing`, `auth`, `host`, `learn`, `admin` — `parents`/`prelaunch` dropped), same stack/theme, composed behind Nginx.
- **Realtime**: LiveKit for audio/video classrooms + Excalidraw for the shared whiteboard, relayed/persisted through the `chat-webhook-service` WebSocket.

## Commands

### Backend services (`/services`, Bun workspace, run from `services/`)

```
bun install
bun run dev:auth         # auth-service        → :3011
bun run dev:scheduling   # scheduling-service   → :3012
bun run dev:chat         # chat-webhook-service → :3013 (WS + REST)
bun run dev:exam         # exam-service         → :3014
bun run dev:recording    # recording-service    → :3015
bun run dev:all          # all five concurrently
```

No lint/test/build script for `/services`, no automated tests (backend or frontend) — same as fw-flextudy. Bun transpiles TS directly (no `tsc` at runtime); still run `npx tsc --noEmit -p .` by hand to typecheck after edits.

Drizzle (schema in `services/shared/schema.ts`, migrations in `services/drizzle/`), run from `services/`:
```
bunx drizzle-kit generate   # create a new migration from schema.ts changes
bunx drizzle-kit push       # push schema directly (dev only)
```
The copied migration history (`0000_premium_wolfpack.sql` through the latest) encodes fw-flextudy's schema evolution, including bundles/payments/parent tables that are slated for removal here (see "Known cruft to strip"). Once the schema is actually trimmed down, consider squashing into a fresh initial migration against this project's own (currently nonexistent) database rather than carrying fw-flextudy's migration history forward forever.

Docker (local full-stack incl. Redis + Nginx gateway): `docker-compose up` from repo root — copied from fw-flextudy as-is, references service names/ports that still match, but has no working `DATABASE_URL` until you set one up (see Infra section). Rebuild+recreate a single service after editing it: `docker compose build <service-name> && docker compose up -d <service-name>`.

### Frontends (`/frontends/{landing,auth,host,learn,admin}`, each independent)

```
bun install       # or npm/yarn — each has its own lockfile
bun run dev        # same default ports as fw-flextudy: landing :3010, auth :3006, host :3007, learn :3008, admin :3009
bun run build
bun run lint        # eslint (flat config, eslint-config-next)
```
No test runner configured. Check `next.config.ts` per app for `ignoreBuildErrors` before trusting `next build` to catch type errors.

## Architecture

### Service boundaries and routing

Nginx is the single entry point and path-routes by prefix (config copied to `nginx/` — review before relying on it, since it references fw-flextudy's exact route list including parent-only routes that may need trimming):

| Path prefix | Service |
|---|---|
| `/auth/*` | auth-service (:3011) |
| `/exams`, `/exam`, `/student/exams`, `/teacher/exams`, `/teacher/submissions`, `/submissions`, `/student/progress` | exam-service (:3014) |
| `/api/start-recording`, `/api/stop-recording`, `/api/*-track-recording`, `/api/active-recordings`, `/recordings/metadata`, `/recordings/session/*` | recording-service (:3015) |
| `/chat/*`, `/whiteboard/*`, `/webhooks/*`, `/notifications`, `/inbox/*`, `/classroom/*` (incl. WS upgrade) | chat-webhook-service (:3013) |
| `/participants` | scheduling-service (:3012) |
| everything else (default) | scheduling-service (:3012) |

(`/parent/progress`, `/parent/chat/*` existed in fw-flextudy's table for the parent portal — drop from the routing table once parent backend code is actually removed.)

When adding a new backend route, add it to the matching service **and** the Nginx location block.

### Shared backend code (`services/shared/`)

All five services import from here directly (relative paths, no published package):
- `schema.ts` — single Drizzle schema (users/roles, classes, recordings, exams, whiteboard events, chat/inbox, notifications, audit logs, preference/batching system, bundles/payments — the latter two are cruft, see above).
- `db.ts` — Drizzle + `postgres` client, requires `DATABASE_URL`.
- `redis.ts` — ioredis client + cache helpers, pub/sub for cross-instance chat broadcast.
- `authMiddleware.ts` — verifies auth JWTs (Redis-cached), resolves DB roles (ADMIN/TEACHER/STUDENT, and currently still PARENT — see cruft list), derives `activeRole` per frontend origin.
- `recordingService.ts` — service-discovery fetch wrapper for the recording-service.
- `notificationHelper.ts` — creates in-app notifications.

Users have one row in `users` plus an optional row in one or more of `students`/`teachers`/`admins` (and currently still `parents`) — role is determined by which table has a matching row.

### File uploads — never store or return a raw storage URL

Same pattern as fw-flextudy: uploads go through a signed-URL helper (`services/shared/storageUrl.ts` — copied as-is), never a raw storage-provider URL returned to the client. `generateUploadUrl` for uploads, `signRecordingUrl`/batch variants for reads, sign immediately before the response goes out. Follow `class_notes`/`homework_assignments`/avatar handling as the reference pattern if adding new upload features.

### LiveKit + Excalidraw classroom architecture

`host` (teacher) and `learn` (student) render a classroom at `/classroom/[classId]`, connecting to LiveKit directly from the browser, token minted by that frontend's own `/api/get-token` route (room = classId).

Alongside LiveKit, the same component opens a WebSocket to `chat-webhook-service` (`/classroom/stream?...`) for:
1. **Chat** — persisted to `messages`, broadcast via Redis pub/sub.
2. **Whiteboard** — per-class `whiteboardMode` (`'whiteboard' | 'screenshare'`, on `classes`/`batches`/`bundles`, default `'screenshare'`):
   - `'whiteboard'`: Excalidraw `onChange` mirrored via LiveKit `publishData` (low-latency peer sync) *and* the WS relay (persists to `whiteboard_events`, lets late joiners fetch history via `/whiteboard/history/:classId`).
   - `'screenshare'`: teacher's whiteboard only reaches students via a real LiveKit screenshare track — no data-channel sync, no `whiteboard_events` persistence for that class. Students see a "waiting for teacher's screen" placeholder until the share starts.

Recording is orchestrated via recording-service driving LiveKit Egress, writing to S3 (or LocalStack locally), URLs landing in `class_recordings`. `admin`, `host`, `learn` all have `/recordings/[classId]` viewer pages. **Fullscreen on the classroom/whiteboard/recording surfaces uses the real browser Fullscreen API** (`document.documentElement.requestFullscreen()`/`exitFullscreen()`, synced via a `fullscreenchange` listener), not just a CSS overlay — this was fixed on fw-flextudy 2026-09-05 and the same fixed version was copied here.

If you touch classroom/recording/whiteboard code, changes typically span: the frontend classroom component (`TeacherClassroom.tsx`/`StudentClassroom.tsx`), `chat-webhook-service/src/ws-handler.ts` + `classroom-controllers.ts`, and possibly `recording-service`.

### Frontend structure (identical across `auth`/`host`/`learn`/`admin`)

Next.js App Router, same skeleton: `src/app`, `src/components`, `src/components/ui` (Mantine wrappers), `src/hooks`, `src/lib`, `src/theme` (`mantineTheme.ts` + `tokens.ts` — near-identical per app, new color scheme pending from user, will need to be applied to all four once given). `host` has `modules/` for teacher views, `learn` has `modules/student`, `admin` has `modules/admin`.

API calls go through the Nginx gateway (`NEXT_PUBLIC_API_BASE_URL`) and WS relay (`NEXT_PUBLIC_WS_BASE_URL`) — never hardcode service ports in frontend code.

**Auth/enrollment flow is one of the open decisions** — fw-flextudy's version (centralized login in `auth` frontend, portal-specific role-claim stamping via `/auth/activate-portal`, student signup via `landing`'s demo-booking modal) was copied as-is, but the demo-booking half is going away in favor of admin-created accounts (see "Known cruft to strip"). Confirm with the user exactly how admin-created student/teacher accounts should work (e.g. does auth-service need a new `POST /auth/admin/create-student` endpoint, or does admin just get given raw Supabase-or-equivalent access) before building it.

## Design system — Mantine only

Same convention as fw-flextudy: Mantine (core/form/hooks/notifications/charts) + Tabler icons (`@tabler/icons-react`) as the only component/icon library, Tailwind as a utility layer on top. Do not introduce Moon Design, MUI, Chakra, Ant Design, shadcn/ui, or any other component/icon library. Reuse `src/components/ui/*` instead of raw `@mantine/core` where an equivalent exists. LiveKit UI and Excalidraw keep their own internal styling — expected, not a violation.

## Git workflow

**Do not commit or push unless the user explicitly asks.** Leave changes in the working tree; the user decides when to commit.

**Never add a `Co-Authored-By: Claude` (or any AI) trailer to commit messages.**

This repo was `git init`'d fresh at scaffold time (2026-09-05) with one initial commit importing the copied files — it does **not** share history with fw-flextudy.
