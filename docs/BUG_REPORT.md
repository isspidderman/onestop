# Bug report

Bugs found while testing the MVP as a QA engineer and attacker. Found through unit tests (`tests/unit`), API flow and attack tests (`tests/api`) and Playwright tests (`tests/e2e`). This list covers what testing found; it does not mean no other bugs exist.

**Test results at the time of writing:** 31/31 unit tests, 38/38 API tests (11 flow, 27 security), 8/8 end-to-end tests (4 scenarios on desktop and mobile viewports).

---

## BUG-001: Whitespace-only answers satisfied required text fields

- **Severity:** Medium (data quality; incomplete applications could be finalised)
- **Reproduction steps:**
  1. Open an application whose form has a required text field (for example "Candidate name").
  2. Enter only spaces in the field.
  3. Finalise the application.
- **Expected:** The field is reported as required and finalisation is refused.
- **Actual:** The answer counted as filled; validation passed and progress reached 100%.
- **Root cause:** The blank check in `src/lib/form-engine/validate.ts` compared the raw string with `""` without trimming.
- **Fix:** The blank check trims strings before deciding a value is empty; the same rule applies inside repeater rows.
- **Retest result:** Pass. Unit test "cannot bypass validation with whitespace" passes, and server-side finalisation rejects whitespace answers.

## BUG-002: Private documents were served with the app's page CSP instead of a sandbox

- **Severity:** High (stored XSS risk in the app origin if a malicious file passed the type checks)
- **Reproduction steps:**
  1. Sign in as a student and upload a document.
  2. Request the signed download URL and fetch it.
  3. Inspect the `Content-Security-Policy` header of the response.
- **Expected:** `default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox` and `Cache-Control: no-store`, so nothing in the file can run script in the OneStop origin.
- **Actual:** The response carried the global site CSP (which allows scripts from `'self'` and Razorpay); the route's own stricter header was overwritten.
- **Root cause:** Headers from `next.config.ts` `headers()` are applied after the route handler's headers, so the global rule `/(.*)` replaced the route's CSP.
- **Fix:** The global rule now excludes `/api/documents/:id/file`, and a dedicated rule sets the sandbox CSP and `no-store` for that path.
- **Retest result:** Pass. API test "served documents cannot execute script in the app origin" passes.

## BUG-003: Admin TOTP codes could be replayed

- **Severity:** High (a shoulder-surfed or phished MFA code could be reused by an attacker who also has the password)
- **Reproduction steps:**
  1. Sign in as an admin and complete MFA with the current 6-digit code.
  2. In a second browser, sign in with the same password.
  3. Enter the same 6-digit code within its validity window (up to about 90 seconds with clock-drift tolerance).
- **Expected:** The second use of the code is refused.
- **Actual:** The code was accepted again and a second admin session was created.
- **Root cause:** TOTP verification checked only that the code was valid for the current window and did not record which time-step had been used.
- **Fix:** Added `users.mfa_last_step` (migration `0002_mfa_last_step.sql`). Verification returns the matched time-step, and the route claims it with a conditional update (`mfa_last_step IS NULL OR mfa_last_step < step`), so two concurrent requests cannot both succeed.
- **Retest result:** Pass. API test "a TOTP code that was already used cannot be replayed in another session" passes, and all admin tests pass with single-use codes.

## BUG-004: Form versioning test was not re-runnable (test defect)

- **Severity:** Low (test reliability only; no product impact)
- **Reproduction steps:** Run `npm run test:api` twice against the same database.
- **Expected:** Both runs pass.
- **Actual:** The second run failed with `Duplicate field id "whatsapp_opt_in"` because the first run had already published a version containing that field.
- **Root cause:** The test assumed the seed's version 1 was still the published version.
- **Fix:** The test now removes whichever optional field the previous run added and adds a uniquely named one.
- **Retest result:** Pass on repeated runs.

## BUG-005: Document "Preview" opened a blank tab and navigated the vault page away

- **Severity:** Medium (broken core feature; student loses their place)
- **Reproduction steps:**
  1. Sign in as a student and upload a document in the Document vault.
  2. Click "Preview" on the document.
- **Expected:** The document opens in a new tab and the vault stays open.
- **Actual:** A blank new tab opened, and the vault tab itself navigated to the document.
- **Root cause:** `window.open(url, "_blank", "noopener")` always returns `null` by specification, so the code fell through to its fallback branch and redirected the current tab. Found by the linter flagging the assignment, then confirmed by hand.
- **Fix:** Open the tab without the `noopener` feature, set `opener = null` on it immediately, then load the short-lived signed link with `location.replace`; close the tab and show an error if the link request fails.
- **Retest result:** Pass. Playwright test "document preview opens in a new tab and keeps the vault open" passes on desktop and mobile.

## Known limitations (not bugs, tracked for later)

- Google sign-in is not implemented.
- The "basic" malware scanner is heuristic and for development only; ClamAV is required in production.
- Admins cannot open student documents from the admin panel (deliberately restrictive for the MVP).
- Self-service data export and account erasure are not built (handled by support ticket for now).
- Razorpay was exercised with signed test fixtures and the local test gateway; a live end-to-end payment with Razorpay test keys still needs to be run in a deployed environment.
