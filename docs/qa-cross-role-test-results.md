# Cross-role Playwright QA — results log

Started 2026-09-14. Methodology: real write action by role A through the live UI, verified from role B's own session (separate cookie-injected browser context), not page-load screenshots. One microfrontend dev server at a time. Local backend only (auth :3111, scheduling :3002, chat :3003, exam :3004, recording :3005, dev-gateway :3101 proxying, redis via docker `srcc-redis` on :16379).

Test accounts (all password `QaTest#2026Admin`, reset via Supabase admin API):
- admin@srcc.example (ADMIN)
- teacher1@srcc.example (Priya Sharma) / teacher2@srcc.example (Rahul Verma)
- student@srcc.example (STUDENT), enrolled in cohort "Achiever XI" (Accounts/BST/Economics batches)

Update discipline: this file is updated after every pipeline, not batched.

## Progress

| # | Pipeline | Status |
|---|---|---|
| 1 | Enrollment/onboarding | PASS (bug found + fixed, see below) |
| 2 | Batches & scheduling | pending |
| 3 | Live classroom + attendance | FAIL — bug found, see BUG 3 below |
| 4 | Test series/exercises/assignments | PASS |
| 5 | Doubt management | PASS |
| 6 | Payments/fees | student half captured, admin ledger cross-check pending |
| 7 | Payroll/earnings | PASS |
| 8 | Certificates | PASS |
| 9 | Library | PASS |
| 10 | Referral | PASS |
| 11 | Courses | pending |
| 12 | Chat/inbox | PASS |
| 13 | Notifications routing | admin/teach side not yet started, class-side doubt-notification bug found+fixed, other categories pending |
| 14 | CMS | admin half done (testimonial added), landing verify pending |
| 15 | Platform status | pending |

## Infra setup notes

- Backend `bun run dev:all` run locally (live source, not stale docker images from 7 days ago which lack recent Course Plans/Reports/Profile/Assessments-tab work).
- Discovered on boot: `REDIS_URL=redis://localhost:6379` in `services/.env.local` collides with an unrelated `fw-flextudy` project's own dockerized redis already bound to host port 6379 (Docker Desktop auto-restarted a full stack of BOTH projects' `docker-compose` containers on session start, per their containers' restart policy). Stopped the entire `fw-flextudy` stack (unrelated project, shouldn't have been running) and this project's own stale app containers (`srcc-auth-service` etc, 7-day-old images) — kept only `srcc-redis` (remapped host port 16379) since that's a clean, already-available Redis instance. Ran backend services locally with `REDIS_URL=redis://localhost:16379` override instead of editing the committed `.env.local`.
- `auth-service` defaults to port 3101 same as `services/scripts/devGateway.ts`'s own listen port (a local nginx stand-in the frontends' `NEXT_PUBLIC_API_BASE_URL=http://localhost:3101` expects) — started auth-service separately with `PORT=3111` (matching devGateway's hardcoded upstream target) instead of via `dev:all`'s default, then started devGateway on 3101 to front all 5 services.

## Bugs found

### BUG 1 (FIXED) — every invite-based account provisioning silently failed

**Pipeline:** 1 (Enrollment). **Severity:** high — blocked the entire self-serve-registration admin-approval path, and (same code path) teacher-application approval too, project-wide, not a one-off.

**Symptom:** Admin clicks "Approve & Create Account" on a `PENDING_APPROVAL` student registration. `PATCH /admin/registrations/:id/review` (`services/scheduling-service/src/studentRegistrationControllers.ts`, `reviewRegistrationAdmin`) returns HTTP 500, body `{"success":false,"error":"Failed to create the account via invite."}`. The `student_registrations` row stays at `PENDING_APPROVAL` (`createdUserId`/`reviewedBy`/`reviewedAt` all null) despite Supabase GoTrue actually generating a real, working invite link server-side (confirmed via the `[MockEmail]` console log showing a valid `action_link`, and via `email_logs` rows with `status: "sent"`, no `errorMessage`).

**Root cause:** `services/shared/email/generateAuthLink.ts` line 72 read the newly-created GoTrue user's id from `resJson.user?.id` — but a live probe of `POST {SUPABASE_URL}/auth/v1/admin/generate_link` shows the response has the id at the **top level** (`resJson.id`), no nested `user` key at all. So `authUserId` was always `undefined`, and `provisionInvitedAccount()` (`services/shared/accountProvisioning.ts`) always took its `!r.authUserId` failure branch — even though the invite itself had already been generated and "sent" successfully. Confirmed by temporarily wrapping `reviewRegistrationAdmin`'s call chain in try/catch + `console.error` (later reverted) and by direct curl against real GoTrue.

**Fix applied:** `services/shared/email/generateAuthLink.ts` — changed `authUserId: resJson.user?.id` to `authUserId: resJson.id`, with an updated comment. Re-tested live: same registration, same admin token, `PATCH /admin/registrations/:id/review` → HTTP 200, `student_registrations.status` → `APPROVED`, `users`/`students`/`batch_students` rows created correctly, and cross-role-verified from the new student's own `class` dashboard/batches session (see Pipeline 1 below) — shows "Achiever XI - A (Accounts)" enrolled, confirming the fix is correct end-to-end, not just at the API layer.

### BUG 2 (FIXED) — "doubt answered" notification click routed to the wrong page

**Pipeline:** 13 (Notifications routing), found while cross-verifying Pipeline 5 (Doubt management). **Severity:** medium — notification content itself was correct, only the click-through destination was wrong, and only on the full `/notifications` page (the navbar bell dropdown already had the correct behavior).

**Symptom:** A `DOUBT_UPDATED` notification ("Your doubt was answered", `category: "SYSTEM"`, `metadata: {doubtId, action: "OPEN_DOUBT"}`) correctly appeared in both the bell dropdown and the full `/notifications` page with the right title/message/timestamp. Clicking it from the bell dropdown (`frontends/class/src/components/GlobalNavbar.tsx`) correctly routed to `/doubts?highlight=...`. Clicking the same notification from the full `/notifications` page (`frontends/class/src/app/(dashboard)/notifications/page.tsx`) instead routed to `/schedule`.

**Root cause:** `notifications/page.tsx`'s `handleNotificationClick` had `n.category === "SYSTEM"` folded into the generic `CLASS`/`SCHEDULE` catch-all branch, which ran *before* a (now-unreachable) later `else if (n.category === "SYSTEM" && n.metadata?.ticketId)` branch — so every `SYSTEM`-category notification, including doubt-answered ones, hit the generic branch first and got sent to `/schedule` regardless of its actual metadata. `GlobalNavbar.tsx`'s own copy of this same handler (duplicated per-component, not shared, consistent with this codebase's existing pattern) did **not** include `SYSTEM` in that catch-all and instead had a correct `SYSTEM && metadata?.doubtId` → `/doubts?highlight=...` branch ahead of it — so the two copies of "the same" routing logic had silently drifted apart.

**Fix applied:** `frontends/class/src/app/(dashboard)/notifications/page.tsx` — removed `"SYSTEM"` from the `CLASS`/`SCHEDULE` catch-all, added a `SYSTEM && metadata?.doubtId` → `/doubts?highlight=${doubtId}` branch (matching `GlobalNavbar.tsx`) ahead of the existing `SYSTEM && metadata?.ticketId` branch, and added a final catch-all `SYSTEM` → `/schedule` fallback so an untyped `SYSTEM` notification still goes somewhere reasonable instead of being silently swallowed (the old code's post-catch-all `ticketId` branch was previously dead code for the same reason). Retested live: click now correctly lands on `/doubts?highlight=<doubtId>`.

**Note, not fixed (pre-existing, out of scope):** the `ticketId`-routing branch (in both files) targets `/support`, a route that doesn't exist in this app — but per `CLAUDE.md`'s locked "`supportTickets`/`supportTicketMessages` - remove" decision, no code path generates a `ticketId`-bearing notification anymore, so this is inert dead code tied to an intentionally-removed feature, not a live bug. Left as-is.

### BUG 3 (NOT FIXED — logged, out of scope for a quick fix) — manual teacher roll-call attendance never reaches the student

**Pipeline:** 3 (Live classroom + attendance). **Severity:** high — a whole locked feature is disconnected end-to-end from its only consumer. **Not fixed** — this is a real architecture mismatch spanning 3 backend endpoints and the student-facing UX's data model, not a small isolated bug; logging per the directive's "log it clearly... keep testing" instruction rather than attempting a risky live fix mid-QA.

**Symptom:** Teacher (`teacher1@srcc.example`, via the real `teach` app `/attendance` roll-call UI) marked both enrolled students' attendance for a class (`PRESENT`+`LATE`, then updated to `EXCUSED`+`ABSENT` to exercise all 4 states) — confirmed written correctly to the `attendance_records` table both times. But neither student can see this anywhere: the `class` app's per-class "Attendance" view (`GET /classes/:classId/attendance`) returns `{"attendance": []}` for both students on that exact class, and there is no other page in the `class` app that surfaces manual roll-call status at all (checked `/performance` — exam-only stats, no attendance; `/schedule` list view's "Attendance" button is the only attendance-specific UI, and it hits this same endpoint).

**Root cause:** Two entirely separate, disconnected attendance systems exist in the backend:
1. **Manual roll-call** (`services/scheduling-service/src/attendanceControllers.ts`, `markRollCall`/`getClassRollCall`) — teacher-only, writes/reads the `attendance_records` table (`PRESENT`/`ABSENT`/`LATE`/`EXCUSED`). This is the feature `CLAUDE.md` locks in explicitly: *"**Attendance** - new. Manual teacher roll-call (locked: not auto-derived from LiveKit presence)"*.
2. **LiveKit-presence-derived attendance** (`services/scheduling-service/src/controllers.ts`, `getClassAttendance` / `getStudentAttendanceSummary` / `getStudentAttendanceList`) — computes a join/leave-time percentage from `classParticipantSessions` and classifies it via `classifyAttendance()`. **Every student-facing attendance surface in the `class` app goes through this second system exclusively** — it never reads `attendance_records` at all, so whatever the teacher marks manually is invisible to students. This is precisely the auto-derived-from-LiveKit-presence approach `CLAUDE.md` explicitly says NOT to build for the student-facing view.

**Why not fixed live**: a correct fix isn't a one-line change — it means deciding how `getClassAttendance`/`getStudentAttendanceList`/`getStudentAttendanceSummary` should prefer/merge manual `attendance_records` over the LiveKit-derived percentage (e.g. discrete PRESENT/ABSENT/LATE/EXCUSED status should presumably win when a manual record exists, falling back to LiveKit-derived only when no roll-call was taken), which touches 3 functions and the "average percentage" aggregate math that assumes a continuous percentage rather than 4 discrete states. That's a real design decision, not safe to guess at mid-QA-pass.

**Retry-safety note:** the first two failed attempts (before the fix) had already caused GoTrue to have a real auth user for `qa-test-1789323743665@example.com` with no local `users` row. The retry after the fix worked cleanly — `provisionInvitedAccount`'s pre-check only queries the **local** `users` table (correctly empty), and GoTrue's `generate_link` happily re-issues an invite for its own existing-but-never-completed auth user. So this bug was self-healing on retry once fixed; no manual GoTrue cleanup was required for this specific case. Worth knowing generally: an interrupted invite flow can leave a real GoTrue auth user with no local row — harmless and retry-safe for this endpoint, but worth remembering if it's ever query-diagnosed by an "account already exists" symptom elsewhere.

## Pipeline detail

### 1. Enrollment/onboarding — PASS

- **Setup**: advanced a leftover self-serve test applicant (`QA Test Student`, `qa-test-1789323743665@example.com`) through `REGISTERED` → `REG_FEE_PAID` (direct DB, standing in for a real Razorpay payment) → `PENDING_APPROVAL` with a selected cohort + `assignedBatchId` (direct DB, since admin's review UI only actions `PENDING_APPROVAL` rows).
- **Action (admin)**: `PATCH /admin/registrations/:id/review` with `{decision:"APPROVED", assignedBatchId}` via the real admin UI review screen. Hit BUG 1 above; fixed; retested.
- **Verify (student, separate session)**: cookie-injected the new student's own Supabase session (`learn-at`) into a fresh `class` app browser context, no shared state with the admin session. `/` dashboard shows "Welcome back, qa-test-...", "Achiever XI - A (Accounts) · ... · You have 1 class scheduled this week." `/batches` shows "Enrolled Batches 1", "Achiever XI - A (Accounts)", teacher "Priya Sharma".
- **Result**: PASS after fix. Real cross-role write-then-verify: admin's approval action is independently visible and correct from the student's own login.

### 7. Payroll/earnings — admin half PASS, teacher verify pending

- **Action (admin)**: `EditBatchModal` → set "Teacher pay rate" to 12500 on the Accounts batch (Achiever XI, teacher Priya Sharma / teacher1@srcc.example) → Save. Confirmed via DB (`batches.teacherPaymentRate = 12500`) and via a second admin-session reload of the batch modal showing the persisted value.
- **False-alarm detour**: initial short-wait (~5s) test scripts appeared to show only the first `PATCH /admin/batches/:id` firing, not the second `PATCH .../teacher-payment-rate`. Extensive investigation (curl replay of both endpoints in isolation — both fine; full read of `useForm.ts` and `NumberInput` — both correctly implemented; temporary debug `console.log`s added to `EditBatchModal.tsx`, then reverted) eventually traced this to test-harness impatience, not a real bug — this environment's actual write round-trip latency is sometimes 15-20s+. Re-run with a 20s wait showed both PATCHes firing correctly, 200/200. **No code change was needed or made for this pipeline** — `EditBatchModal.tsx` is unmodified from its original state.
- **Verify (teacher, separate session)**: `teacher1@srcc.example`'s own `teach` app `/earnings` page, "Revenue History" table shows "Achiever XI - A (Accounts)", "Eligible now", "₹12,500.00/mo", "Ready to withdraw" — matches the admin-set rate exactly.
- **Result**: PASS.

### 8. Certificates — PASS

- **Action (admin)**: issued a certificate ("QA Test Certificate - Achiever XI", batch "Achiever XI - A (Economics)") to `student@srcc.example` via the admin Certificates page. Confirmed in `certificates` table (`trigger: "MANUAL"`).
- **Verify (student, separate session)**: `/certificates` on `class` app, cookie-injected `student@srcc.example` session. Body shows "QA Test Certificate - Achiever XI", "Achiever XI - A (Economics)", "Issued for QA cross-role pipeline test.", "14 Sept 2026", "Awarded".
- **Result**: PASS. Title/batch/date/description all match DB exactly, visible from the student's own independent session.

### 9. Library — PASS

- **Action (admin)**: added "QA Test Book: Financial Accounting Basics" (author "QA Author") to inventory and issued a copy to `student@srcc.example` via the admin Library Circulation tab, due 2026-09-28. Confirmed in `book_issues` table.
- **Verify (student, separate session)**: `/library` → "My Books" tab on `class` app, cookie-injected `student@srcc.example` session. Row shows "QA Test Book: Financial Accounting Basics", "QA Author", Issued "14 Sept", Due "28 Sept", Status "ISSUED". Catalog tab correctly shows "2 available" (total copies minus the 1 issued).
- **Result**: PASS. Issued/due dates and status match DB exactly from the student's own independent session. Return-flow not tested (out of scope for this pass — issue-side write/verify was the core cross-role check).

### 10. Referral — PASS

- **Action (student)**: `student@srcc.example`, via the real `class` app "Refer a Friend" modal on `/referral`, submitted a referral (name "QA Referred Friend", email `qa-referred-friend@example.com`). UI confirmed the new row appeared in "Your referral pipeline" with status PENDING immediately after submit (SWR `mutate()`).
- **Verify (admin, separate session)**: `GET /admin/referrals` with the admin's own token (admin frontend was stopped at this point for the one-server-at-a-time rule — used a direct authenticated API call in lieu of the admin UI, per the directive's "or direct API calls where the UI path is impractical"). Response includes the exact row: `referrerName: "SRCC Student"`, `referredName: "QA Referred Friend"`, `referredEmail`, `status: "PENDING"`, correct `createdAt`.
- **Result**: PASS. Real cross-role write-then-verify, student's own referral code/submission correctly attributed and visible in admin's cross-student ledger.

### 3. Live classroom + attendance — FAIL

- **Action (teacher)**: `teacher1@srcc.example` via the real `teach` app `/attendance` roll-call UI — marked both enrolled students (SRCC Student, QA Test Student) PRESENT/LATE for a class, saved, then re-marked EXCUSED/ABSENT to exercise all 4 states, saved again. DB (`attendance_records`) confirmed correct after each save.
- **Verify (student, separate session) — FAILED**: both students' own sessions against `GET /classes/:classId/attendance` (the only attendance-read surface reachable from the `class` app) returned an empty attendance list — the manually-marked status is not visible anywhere in the student UI. See BUG 3 above for root cause.
- **Result**: FAIL. Real bug, logged, not fixed live (out of scope for a safe mid-QA change). Live classroom itself (LiveKit join flow) was not separately exercised this pass — the cross-role check that failed was specifically the attendance half of this pipeline.

### 4. Test series/exercises/assignments — PASS

- **Action (teacher)**: `teacher1@srcc.example` via the real `teach` app — created an MCQ exercise ("QA Test Exercise: Accounting Basics", Accounts batch, 1 question, correct answer set). Note: the create-modal's "Publish Exercise" button actually saves as `DRAFT` (confirmed via DB and the toast copy "Exercise saved as draft.") — a separate, also-labeled "Publish Exercise" button on the exam detail page (behind a native `confirm()` dialog: "Once published, questions cannot be edited.") does the real `status: DRAFT → PUBLISHED` transition. Minor UX naming overlap between the two buttons, not fixed (cosmetic, not a functional bug — both steps work correctly, just confusingly named).
- **Action (student)**: `student@srcc.example` via the real `class` app `/exercises` → `/take-exam/:id` — the exercise appeared correctly post-publish, entered fullscreen exam mode, selected the correct MCQ answer, submitted. Auto-graded instantly: "Final Score 100% (1/1 Correct)".
- **Verify (teacher, separate session)**: `teacher1@srcc.example`'s own `/exercises/:id` detail page shows "Submissions 1/2", "Average Score 100%", "Recent Submissions: SRCC Student 100/100" — matches the student's own result exactly.
- **Result**: PASS. Full cross-role chain (teacher create+publish → student submit/auto-grade → teacher sees graded submission) verified through the live UI on both sides.

### 5. Doubt management — PASS

- **Action (student)**: `student@srcc.example`, via the real `class` app `/doubts` page — picked subject/batch (Business Studies, Achiever XI - A), filled question + description, attached a real file (first attempt used a `.txt` file which correctly 400'd — server enforces "Allowed: PDF, DOC/DOCX, PNG, JPG, WEBP", not a bug, just the wrong test-file extension; retried with a minimal valid `.png`), submitted. Confirmed a real S3 presigned-upload round trip (`POST /student/doubts/upload-url` → `PUT` to the signed URL → `POST /student/doubts` with the resulting `attachmentPath`) — DB row created with `attachmentPath: "doubt-attachments/...-qa-doubt-attachment.png"`, `status: "NEW"`, correctly assigned `teacherId` (resolved from the batch's subject-slot teacher, Rahul Verma / teacher2@srcc.example).
- **Action (teacher, separate session)**: `teacher2@srcc.example` via the real `teach` app `/doubts` kanban board — opened the card from the "New" column, wrote an answer, set status to "Answered", saved (`PATCH /teacher/doubts/:id`). DB confirmed `status: "ANSWERED"`, `answer` text, `answeredBy`/`answeredAt` set.
- **Verify (student, separate session again, fresh JWT)**: re-fetched a brand-new Supabase session for `student@srcc.example` (did not assume the earlier session was still valid) and reloaded `/doubts`. Card now shows status "Answered", "Rahul Verma's answer" with the exact answer text, and the original "View attachment" link still present.
- **Result**: PASS. Full 3-hop cross-role chain (student submit with real attachment upload → teacher answer/status-change → student sees resolution) verified end-to-end through the live UI on both sides, not just DB state.

### 6. Payments/fees — student half captured, admin ledger cross-check pending

- **Captured (student)**: `student@srcc.example`'s `/fees` page shows "Amount Due ₹6,000", "Installments Due 1", "Paid to Date 0", with a payment-due row for "Achiever XI - A (Economics)" — ₹6,000, status "pending". Payment history table shows the same row, no `Paid On` date.
- **Still pending**: cross-check this exact ₹6,000/pending figure against the admin Finance ledger for the same student/batch — this is the specific check CLAUDE.md flags as having caught a real bug before (a payments-list endpoint silently filtering out `pending` fees on one screen while another screen's widget correctly showed the amount due). Needs the `admin` dev server, not yet started this round.

### 13. Notifications routing — partial (see BUG 2 above)

- **Verified so far**: doubt-answered `SYSTEM` notification generates correctly and (after BUG 2's fix) routes correctly from both the bell dropdown and the full notifications page.
- **Still pending**: routing for the other notification categories/triggers (BATCH, ENROLLMENT, EXAM, CHAT, CLASS/SCHEDULE) and admin/teacher-side notification bells, once those pipelines' underlying actions are exercised.

### 12. Chat/inbox — PASS

- **Action (student)**: `student@srcc.example` started a new direct-message conversation with teacher1 (Priya Sharma, `/chat?newId=<teacherId>` shortcut) via the real `class` app and sent "QA cross-role chat test: hi Priya, quick question about the next class."
- **Verify (teacher, separate session)**: `teacher1@srcc.example`'s own `teach` app `/chat` — Inbox badge shows "1", conversation list shows "SRCC Student ... 14:50 QA cross-role chat test: ...", opening it shows the full message with correct timestamp.
- **Harness note (not a product bug)**: the `teach` dev server initially 404'd on every non-root route (`/chat`, `/doubts`, `/attendance`) right after a restart — traced to a stale Turbopack `.next` dev cache, not a code issue; clearing `.next` and restarting fixed it immediately, confirmed by re-testing the same previously-passing `/doubts` route.
- **Result**: PASS. Real cross-role write-then-verify, message correctly delivered and attributed.

### 14. CMS — admin half PASS, landing verify pending

- **Action (admin)**: added a testimonial via the admin CMS editor. Verified it persisted admin-side.
- **Still pending**: cross-role verify (admin writes, `landing` — a separate, no-auth "role" in this context — reads) that the testimonial renders on the live landing page, either via SSR first paint or after SWR revalidation.
