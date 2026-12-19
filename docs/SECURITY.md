# Security assessment

Scope: this repository as of the MVP pull request, tested locally against a seeded database. This is a self-assessment by the team that built the system plus automated attack tests (`tests/api/security.test.ts`); it is **not** an independent penetration test, and it does not show that the system is free of vulnerabilities. Commission an external test before handling real student data at scale.

## Controls against OWASP Top 10 (2021) and API Security Top 10 (2023)

| Risk | Controls in place | Tested by |
| --- | --- | --- |
| **A01 Broken access control / API1 BOLA / API5 function level** | Every query for student data is scoped by the session user id; admin routes require an admin role, a specific permission and a completed MFA step; documents are served only to their owner (admins cannot open student files in this MVP); `document_permissions` records which documents each finalised application references. | IDOR tests on applications, documents, payments, receipts; student calling admin APIs |
| **A02 Cryptographic failures** | Argon2id passwords; session tokens, email tokens and OTPs stored as SHA-256; MFA secrets AES-256-GCM encrypted; HSTS; `__Host-` secure cookies in production; S3 server-side encryption; download links HMAC-signed, user-bound and expiring in 5 minutes. | Unit + review |
| **A03 Injection** | Drizzle parameterised queries; `ilike` input escaped; no `eval`, condition evaluator walks JSON with own-property lookups; admin regexes compiled and checked for nested quantifiers. | SQL injection payloads in search and profile; unsafe regex in Form Studio |
| **A04 Insecure design** | Platform fee taken from DB, never the client; state machine limits who sets each status; evidence levels on every event; student-assisted submission only; mock gateway refused in production. | Payment manipulation tests; status escalation tests |
| **A05 Security misconfiguration** | CSP, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy, no `x-powered-by`; private files served with `default-src 'none'; sandbox` and `no-store`. | Header tests (found BUG-002) |
| **A06 Vulnerable components** | Current Next.js / React; `npm audit` should run in CI (see residual risks). | Not automated yet |
| **A07 Identification and authentication** | Generic login and reset responses (no user enumeration); per-IP and per-email rate limits; account lock after 8 failures for 15 minutes; email and OTP tokens single-use and attempt-limited; sessions rotate on login and are revoked on password reset; admin TOTP with replay protection; admin sessions 8 h, student 7 d, both with idle expiry. | Enumeration, lockout, reset token reuse, OTP brute force, TOTP replay (found BUG-003) |
| **A08 Software and data integrity** | Razorpay webhook HMAC over raw body; event-id dedupe; payment verified with Razorpay API, not only the client signature; published form versions frozen by trigger; append-only snapshots, events, receipts and audit logs. | Forged webhook, replayed webhook, editing a published version |
| **A09 Logging and monitoring** | `audit_logs` for admin actions, logins, MFA, payments, refunds, status changes; `document_access_logs` for every file read. | Review |
| **A10 SSRF** | The server never fetches user-supplied URLs. University website/portal links are validated as https to public hosts (no IPs, localhost or internal names) and only rendered as links. | Malicious URL tests |
| **API4 Unrestricted resource consumption** | DB-backed rate limits on registration, login, MFA, OTP, uploads, autosave, application creation, support and checkout; 5 MB file cap; 1 MB JSON body limit; 30-minute order reuse. | Rate limit tests |
| **API6 Sensitive business flows** | One paid payment per application (partial unique index), duplicate capture auto-refunded, refunds bounded and admin-only. | Duplicate payment and over-refund tests |
| **CSRF** | SameSite=Lax cookies plus an Origin check on every state-changing request (webhooks excepted, they are signed). | Cross-origin POST tests |

## File uploads

Allowed types are an allow-list per category (PDF, JPEG, PNG; WebP for photos). The real type is sniffed from magic bytes and must match the declared category; extensions are ignored. Files are capped at 5 MB, renamed to random keys, stored outside the web root (or a private bucket) and never get public URLs. Every file is scanned: with `SCANNER=clamav` through clamd, otherwise by a heuristic scanner that detects EICAR and active content in PDFs (JavaScript, launch actions, embedded files). Infected files are quarantined and cannot be linked to applications. **The heuristic scanner is not antivirus; production must use ClamAV or a commercial scanner.**

## Personal data, DPDP Act 2023 and minors

- Many applicants are under 18. Registration asks for date of birth; under-18 students cannot register without a parent/guardian consent confirmation, stored in `consent_records` with a timestamp. This is a self-declared checkbox: *verifiable* parental consent under the DPDP Rules needs an additional check on the guardian (for example a guardian OTP or DigiLocker-based verification) and is a follow-up item.
- Consents for terms, privacy and optional communications are recorded with version. SMS/WhatsApp are only used with explicit consent and an authorised provider.
- Data minimisation: the profile only holds fields mapped by forms; phone numbers are used only after verification.
- Students can delete vault documents and withdraw applications. Self-service data export and account erasure are **not built yet**; until then they are handled through a support ticket. Accounts with applications cannot be hard-deleted (a trigger blocks it) because snapshots are evidence of what was prepared; the planned approach is anonymisation of the profile while keeping payment and audit records required by law.
- A grievance contact and data-retention schedule must be published before launch (see the privacy page placeholder).

## Admin content permissions

Content admins edit universities and form drafts; only publisher admins publish forms; only `universities.verify` can mark a university verified; marking a university as a partner needs `integrations.manage` (super admin only) plus a written agreement reference, and is audited. Real universities are seeded as unverified listings with no fees, deadlines or forms.

## Residual risks and follow-ups

1. No independent penetration test yet.
2. Heuristic scanner in development; ClamAV must be deployed with signature updates.
3. Rate limiting is per instance database; behind a CDN, set `TRUST_PROXY=true` only when the proxy overwrites `X-Forwarded-For`. Add WAF / bot protection at the edge.
4. Dependency scanning (`npm audit`, Dependabot) and secret scanning not yet in CI.
5. Google sign-in not implemented; when added, use PKCE and state, and link accounts only on verified email.
6. Verifiable parental consent, self-service data export and erasure need building for the DPDP Rules.
7. CSP allows `'unsafe-inline'` for styles and for Next.js runtime scripts; moving to nonces is recommended.
8. Admin MFA is TOTP only; WebAuthn/passkeys for admins would resist phishing better.
9. Backups and point-in-time recovery depend on the hosting choice (see DEPLOYMENT.md) and must be tested with a restore drill.
10. Email deliverability (SPF, DKIM, DMARC) must be configured to stop spoofed OneStop emails.
