# OneStop architecture

## Stack and why

| Layer | Choice | Reason |
| --- | --- | --- |
| Web + API | Next.js 16 (App Router, route handlers), React 19, TypeScript strict | One deployable, server components for data pages, typed end to end |
| Styling | Tailwind CSS v4 | Navy / white / teal design tokens in `src/app/globals.css` |
| Database | PostgreSQL + Drizzle ORM | Relational integrity for applications and payments, JSONB for form definitions and answers, plain SQL migrations that can carry triggers |
| Validation | zod v4 | Every API body and every form definition is schema-checked |
| Passwords | Argon2id (`@node-rs/argon2`, 19 MiB, t=2, p=1) | OWASP recommended parameters |
| Files | Local disk (dev) or S3-compatible bucket with SSE (prod) | Never public; served only through an authorised route |
| Payments | Razorpay Orders + Checkout, behind a `PaymentProvider` interface | Cashfree can be added as a second provider |
| Tests | Vitest (unit + API), Playwright (desktop + mobile) | |

A modular monolith is the right shape for an MVP with one team: modules live under `src/lib/<domain>` and talk through functions, not HTTP, so they can be split later if load demands it.

```
src/
  app/                 pages (public, auth, dashboard, admin) and /api route handlers
  components/          UI (forms renderer, workspace, studio, vault, checkout)
  lib/
    form-engine/       pure TypeScript: types, schema, conditions, validation, mapping, transforms, diff
    applications/      lifecycle, status state machine, snapshots, submission records
    payments/          provider adapters, checkout, verification, webhooks, refunds, receipts
    forms/             Form Studio service (drafts, publish, archive)
    auth/              sessions, passwords, tokens/OTP, MFA, RBAC, guards
    storage/           drivers, file rules, malware scanning, signed links
    profile/ universities/ notifications/ security/ admin/ db/
scripts/               migrate, seed, reset, create-admin, reminders
drizzle/               SQL migrations (0001 adds append-only and freeze triggers)
tests/                 unit, api (flow + attack), e2e
```

## Data model (main tables)

- **Identity:** `users`, `roles`, `permissions`, `role_permissions`, `user_roles`, `sessions` (sha256 of an opaque token), `verification_tokens` (email links and phone OTPs, hashed, attempt-limited), `rate_limits`, `consent_records`.
- **Profile:** `student_profiles` (personal, guardian, address, Class 10/12 summary), `academic_records` (subject-level marks), `entrance_exams`, `achievements`.
- **Vault:** `documents` (category, storage key, sha256, sniffed MIME, scan status, version chain), `document_access_logs`, `document_permissions` (which finalised application may read which document).
- **Catalogue:** `universities` (`data_status` verified/unverified, `partnership_status` none/partner, `is_demo`), `programmes`, `eligibility_rules`, `document_requirements`.
- **Forms:** `application_forms`, `form_versions` (definition JSONB, content hash, status draft/published/archived, admission cycle, publisher, change note, published at), `form_fields` and `field_mappings` (indexes extracted at publish time, for reporting and impact analysis).
- **Applications:** `applications` (16-status enum, one active per student per programme), `form_responses` (answers, provenance, revision for optimistic locking), `application_snapshots` (immutable copy of profile, answers, definition and document hashes at finalisation), `application_events` (append-only status history with evidence level), `submission_records` (official reference, acknowledgement document, channel).
- **Money:** `products` (platform fee ₹20 active; future products inactive), `payments` (one paid per application+product enforced by a partial unique index), `refunds`, `receipts` (append-only), `webhook_events` (dedupe by provider event id).
- **Ops:** `notifications` (dedupe key), `audit_logs` (append-only), `support_tickets`, `support_messages`.

Database triggers (migration `0001_immutability.sql`) make snapshots, events, audit logs and receipts append-only, stop a published or archived form version's definition from being edited, and stop deleting a user who has applications.

## Dynamic form engine

A university form is data, not code. A `FormDefinition` (`src/lib/form-engine/types.ts`) holds ordered sections, each with fields:

- **Field types:** text, textarea, email, phone, number, date, select, radio, checkbox, multiselect, file, info, declaration, consent, repeater (with its own child fields).
- **Validation:** required, min/max length, numeric min/max, regex (compiled and checked for catastrophic backtracking at save time), date bounds including relative ones like `today-25y`, file category / type / size.
- **Conditions:** `visibleIf` / `requiredIf` trees (on fields and sections) with `all`, `any`, `not` and field comparisons (`eq`, `neq`, `in`, `notIn`, `gt`, `gte`, `lt`, `lte`, `truthy`, `falsy`, `contains`). The evaluator is a small interpreter over JSON, with no `eval` and no prototype lookups. Hidden fields are pruned from saved answers so stale hidden values never reach a university.
- **Mapping:** a field can declare `mapping: { source, transforms }`, where `source` is a path in the profile catalogue (`personal.full_name`, `class12.pcm_percentage`, `exams[exam=JEE_MAIN].percentile`) and transforms are a fixed list (uppercase, date_format, map_values, cgpa_to_percentage, first_word, …).

`validateDefinition` (schema.ts) rejects duplicate ids, unknown mapping paths, broken condition references, unsafe regexes and invalid options, so a bad definition cannot be published. The same engine runs in the browser (live validation and progress) and on the server (authoritative validation at save and finalise).

**Why JSON definitions plus index tables:** a definition must be immutable per published version and diffable, which a single JSONB document gives cleanly. Field-level tables (`form_fields`, `field_mappings`) are written at publish time so admins can still query "which forms use `class12.pcm_percentage`" without parsing JSON.

## Profile-to-form mapping

`syncWithProfile` (mapping.ts) decides, field by field:

| Situation | Result |
| --- | --- |
| Profile has a value and the transform succeeds | `auto`, value filled, badge "Auto-filled from profile" |
| Profile has no value | `missing`, left blank, "Needs your input" |
| Selector matches several records, or a transform cannot map a value | `uncertain`, left blank, "Check manually" |
| Student already answered and the profile now differs | `conflict`, student's answer kept, profile value shown with "Use profile value" |
| Student edited an auto-filled value | `edited`, never overwritten by later syncs |

Declarations and consents are never auto-accepted. Documents are linked from the vault by category, newest clean file only. Phone numbers are only mapped once verified.

## Versioning

Each form has many versions. Exactly one can be published at a time (partial unique index). Publishing records version number, admission cycle, publisher, change note, publication time and content hash, archives the previous version and indexes fields. Published versions are frozen by a trigger. An application stays on the version it started with. When a newer version is published, the student is offered an upgrade; `migrateAnswers` carries over answers for fields that still exist with a compatible type and drops the rest. The Form Studio comparison tool (`diffDefinitions`) lists added, removed and changed fields and flags breaking changes.

## Application lifecycle

```
draft → incomplete → ready_for_review → payment_pending → payment_successful
  → awaiting_official_submission → student_reported_submitted → submission_proof_uploaded
  → university_verified → under_review → shortlisted / interview_scheduled → accepted / rejected / waitlisted
withdrawn (from any open state)
```

The state machine (`applications/status.ts`) enforces who can move an application where: `payment_successful` only by the payment system, `university_verified` and outcomes only by an admin recording university confirmation. Every change writes an `application_events` row with an evidence level: `system`, `student_reported`, `document_supported`, `university_confirmed` or `admin`. The UI shows that level next to each status, so a student-reported submission never looks like a university-confirmed one.

**Finalisation** validates every answer server side, writes an immutable snapshot with a content hash, grants that application read access to the referenced documents and locks editing.

## Submission adapters

`submission_channel` is one of `university_api`, `partner_integration` or `student_assisted`. Only `student_assisted` is implemented: OneStop gives the student a print-ready review copy and the official portal link, and the student records the official reference and uploads the acknowledgement. API and partner adapters can be added behind the same interface once a university agrees to an integration; until then OneStop never automates a university portal.

## Payments

1. `POST /api/applications/:id/checkout` creates (or reuses for 30 minutes) a Razorpay order for the active platform-fee product. The amount always comes from the `products` table, never from the client.
2. The browser runs Razorpay Checkout. `POST /api/payments/verify` checks the HMAC signature **and** fetches the payment from Razorpay to confirm status, amount and order.
3. `POST /api/webhooks/razorpay` verifies the webhook signature over the raw body, dedupes by event id and applies the same idempotent `markPaid`.
4. `markPaid` writes the receipt and moves the application to `payment_successful` in one transaction. A second capture for an already-paid application is refunded automatically.
5. Refunds are admin-only (`finance_admin`), bounded by the amount still refundable, and audited.

The local `mock` provider exists so the whole flow can be developed and tested; it is refused when `NODE_ENV=production`, and mock payments are excluded from revenue figures.

## Roles

Student, university staff (reserved), support admin, content admin, publisher admin, finance admin, super admin. Permissions are fine-grained strings (`forms.edit`, `forms.publish`, `payments.refund`, `universities.verify`…) mapped per role in `auth/rbac.ts` and seeded into the database. All admin routes require a verified TOTP session.

## Future revenue (modelled, not active)

`products` already has inactive rows for future services. Activating one is a data change plus a UI entry point; the payment and receipt path is product-agnostic.
