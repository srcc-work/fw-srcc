# Deferred feature plans

Found during the 2026-09-14 "canvas certificate editor" request — user asked to find similar deep-feature gaps in other modules and plan them, but explicitly deferred building Library/Staff features until greenlit. Certificate engine is being built now (see `docs/stitch-ui-checklist.md` for its build log once started); this file holds the rest as a reviewed plan, not yet started.

## Why one engine, not five one-offs

Certificates, ID cards, payslips, offer letters, and library cards are all the same shape: a background image + positioned text/image/QR fields bound to real data, rendered to a file, optionally verifiable by an outsider via a short public code. Building one **Document Template Engine** and pointing 5 features at it is far cheaper than 5 bespoke PDF generators, and matches the "component reusability mandatory" rule already locked in CLAUDE.md.

**Core pieces** (built as part of the certificate work, reusable after):
- `documentTemplates` table: `id`, `type` enum (`CERTIFICATE`/`ID_CARD`/`PAYSLIP`/`OFFER_LETTER`/`LIBRARY_CARD`), `name`, `backgroundImagePath`, `canvasJson` (field positions/fonts/bindings), `createdBy`.
- Admin canvas editor (Fabric.js-based): drag/drop text/image/QR objects onto the background, bind each to a field key (`{{studentName}}`, `{{batchName}}`, `{{issueDate}}`, `{{verificationCode}}`, `{{qrCode}}`), save as `canvasJson`.
- Server-side render pipeline: merge template + real field values → PNG/PDF via a headless canvas lib (`@napi-rs/canvas`), upload via the existing signed-URL pattern.
- Public verification: each issued document gets a short random `verificationCode` (nanoid, not sequential/guessable). `GET /verify/:code` (scheduling-service, no auth) returns minimal non-sensitive info (name, title, issue date, valid true/false) — new `frontends/landing/src/app/verify/[code]/page.tsx`.

## Certificates (building now)

- Admin: "Certificate Templates" screen (canvas editor) + existing issue flow (manual + rule-based auto-trigger, `certificateRules` already exists) picks a template, renders on issue.
- `certificates` table gains `templateId` FK + `verificationCode`.
- Student: Download button (signed URL) + Share button (copies the public `/verify/:code` link) on the existing Certificates page.
- Public: `landing`'s `/verify/[code]` page — anyone with the code/QR can confirm a cert is real without logging in.

## Library management — deferred, plan only

- **Per-book QR/barcode**: generate a QR per physical copy (reuses the template engine's QR field type) for a scan-to-issue/return terminal — admin scans instead of searching by title.
- **Reservation queue**: student reserves a currently-issued book, gets notified (existing notification pipeline) when it's returned and held for them. New `bookReservations` table, FIFO per book.
- **Automated overdue reminders**: a scheduled sweep (same pattern as the certificate auto-trigger rule evaluator) checks `bookIssues` past due date, fires an in-app+email notification daily until returned.
- **Library membership card**: per-student card via the template engine (name, photo, student ID, QR linking to their library record) — printable/downloadable from the student Library page.

## Employee/Staff management — deferred, plan only

Staff are locked as **directory-only, no login, HR records** (CLAUDE.md, "People" section) — this rules out anything requiring a staff portal (self-service leave requests, staff-facing dashboards). Scope stays admin-side only:

- **Document attachments**: upload ID proof/contracts/certifications per staff record via the existing signed-URL pattern (new `staffDocuments` table: `staffId`, `docType`, `filePath`, `uploadedAt`).
- **Printable staff ID card**: same template engine, `ID_CARD` type, admin generates/prints from the staff record.
- **Manual attendance/leave log**: lightweight, admin-entered only (not auto-derived, staff have no class/session concept to derive it from) — a simple `staffAttendanceLog` table (`staffId`, `date`, `status`, `note`) if the user wants this; genuinely optional, flag as OPEN rather than building without a clearer ask.

## Sequencing once greenlit

1. Document Template Engine core (schema + canvas editor + render pipeline + verify page) — shared foundation, needed by everything below.
2. Certificates (in progress now) — first real consumer, proves the engine.
3. ID cards (student + teacher + staff) — second consumer, mostly just a new template `type` + issue flow, low incremental cost once (1) exists.
4. Library QR/reservation/overdue-sweep/membership-card.
5. Staff documents + printable ID card.
6. Payslip/offer-letter template consumers (Payroll/Enrollment modules) — lowest priority, revisit after the above.
