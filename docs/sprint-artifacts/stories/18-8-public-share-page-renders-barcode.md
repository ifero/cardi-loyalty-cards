---
title: 'Public share page renders the barcode'
type: 'feature'
created: '2026-12-26'
status: 'draft'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/AGENTS.md'
  - '{project-root}/docs/project-context.md'
  - '{project-root}/docs/adr-2026-11-04-share-page-hosting.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A recipient without the app opens a share link and needs a card usable at the till right away. The public site is static (no build step, no backend) on OVHcloud at `cardiapp.eu`, published from `docs/` through an allow-list.

**Approach:** Add `docs/card/index.html` (plus page assets) served at `/card/`. It decodes the token from `location.hash` client-side, renders the card name, shared colour and a scannable barcode with a locally vendored `bwip-js` browser build, shows no brand logos, offers "Open in myLoyaltyCards" plus the existing store badges, and shows a friendly error page for a corrupt, truncated or missing token. EN/IT reuses `docs/index.html`'s language mechanism and light/dark reuses `docs/style.css` variables.

## Boundaries & Constraints

**Decisions:**

- Reuse the language mechanism verbatim: `data-active-language` on `<html>`, `data-language-button`, `localStorage['mlc-landing-language']`, `navigator.language`.
- Author `docs/card/` prettier-clean; do not change `.prettierignore` (`.prettierignore:46` covers `docs/*.html`, not `docs/card/index.html`).
- Vendor `bwip-js`'s browser build at `docs/card/bwip-js.min.js` matching `@bwip-js/react-native` 4.10.1, with its licence; mirror the six bcid mappings in `features/cards/components/BarcodeRenderer.tsx:67-74`.
- Extend the deploy allow-list with the `card` tree (`site-deploy.yml`, its path filter, `test/site-allow-list.test.ts`, `docs/cicd.md`).

**Always:**

- Decode from `location.hash` client-side; the token is never sent to the server, logged, or placed in a network request.
- Support all six formats (CODE128, EAN13, EAN8, CODE39, UPCA, QR) via local `bwip-js`, high-contrast black on white, legible on a phone at arm's length.
- Show the card name and shared colour; no brand logos.
- Provide EN and IT copy for every visible string and error state; responsive; light/dark via `docs/style.css` variables.
- Keep page references within the published allow-list; deploy stays byte-identical with no build step (Epic 15 AC1).

**Never:**

- Send, log or put the token in any network request.
- Use a CDN or add an npm build step for the site.
- Show brand logos; add `docs/card/index.html` to `.prettierignore`.
- Commit, push, or change `docs/sprint-artifacts/sprint-status.yaml` or any other tracker file: the orchestrator owns all three.

## I/O & Edge-Case Matrix

| Scenario                    | Input / State                                                           | Expected Output / Behavior                                                      | Error Handling                     |
| --------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ---------------------------------- |
| Valid link                  | `https://cardiapp.eu/card/#<token>`                                     | Name, colour, rendered barcode, "Open in myLoyaltyCards", badges, bearer notice | N/A                                |
| All six formats             | One valid token per known `f` value                                     | Correct symbology drawn by local `bwip-js`                                      | N/A                                |
| Missing or empty token      | No hash or empty `#`                                                    | Friendly error page, no console error                                           | Error page                         |
| Invalid token               | Malformed base64, checksum mismatch, unsupported version, missing field | Friendly error page matching 18.2's result class                                | Error page                         |
| Unknown brand or key        | Unknown `i`, unknown extra keys                                         | Unknown keys ignored; name and colour still render                              | N/A                                |
| Unknown barcode format      | `f` not one of the six                                                  | Friendly message instead of a blank barcode                                     | Error/message state                |
| Language stored or detected | `mlc-landing-language`, `navigator.language`, toggle                    | Copy switches EN/IT; choice persists under the same key                         | Storage unavailable: use navigator |
| Light or dark system        | `prefers-color-scheme`                                                  | Follows `style.css` variables; barcode stays black on white                     | N/A                                |
| Merge touches `docs/card`   | Deploy runs                                                             | `cardiapp.eu/card/` serves the new files; private docs still 404                | Failed upload fails the job loudly |

</frozen-after-approval>

## Open Questions

- **"Open in myLoyaltyCards" URL scheme** — the epic's 18.8 AC fires `myloyaltycards://card/import#<token>`, but `app.json:8` registers only `cardi` (Story 21.1 renamed it), so the epic's URL does nothing: options: fire `cardi://card/import#<token>` (opens the app today; differs from the epic's literal URL) / register `myloyaltycards` as a second scheme in `app.json` (keeps the epic's literal URL; needs a native rebuild).

## Code Map

- `docs/index.html:2` -- `<html data-active-language="en">`; `:27-53` -- language toggle; `:84-104` -- store badges and asset paths; `:405-529` -- language script (`readStoredLanguage:437`, `writeStoredLanguage:445`, `setLanguage:453`, `detectInitialLanguage:492`).
- `docs/style.css:1-51` -- light/dark CSS variables; `:104-115` -- `.lang-en` / `.lang-it`; `:202-230` -- language toggle; `:293-308` -- store-link styles.
- `docs/assets/badges/` -- `app-store.svg`, `app-store-it.svg`, `google-play.svg`, `google-play-it.svg`.
- `docs/card/index.html`, `docs/card/card.css`, `docs/card/share-token.js`, `docs/card/bwip-js.min.js` (new) -- the page, styles, plain-JS decoder, vendored browser build.
- `test-fixtures/share-link-v1.json` (18.2) -- canonical token/payload fixtures, including unknown brand and format.
- `.github/workflows/site-deploy.yml:21-27` -- push path filter; `:58-63` -- allow-list env values.
- `test/site-allow-list.test.ts:141-142` -- allow-list pins; `:203-212` -- page link checks.
- `docs/cicd.md:299-311` -- allow-list table noting that 18.8 extends it.

## Tasks & Acceptance

**Execution:**

- [ ] `docs/card/index.html`, `card.css`, `share-token.js`, `bwip-js.min.js` (new) -- client-side decode from `location.hash`, render name/colour/barcode for all six formats, open-in-app button (scheme per Open Question), store badges, bearer notice, EN/IT, light/dark, error states.
- [ ] `.github/workflows/site-deploy.yml`, `test/site-allow-list.test.ts`, `docs/cicd.md` -- publish the `card` tree and its push path; update pins and allow-list table.
- [ ] `test/share-page.test.ts` (new) -- run the plain-JS decoder against `test-fixtures/share-link-v1.json` and every failure class; assert no external/CDN references, EN/IT copy, and allow-listed references.

**Acceptance Criteria:**

- Given a valid link, when `https://cardiapp.eu/card/#<token>` opens, then the name, shared colour and a scannable barcode render via local `bwip-js` for all six formats, with no brand logo, badges and a bearer notice.
- Given a missing, truncated, corrupt or unsupported token, when the page loads, then a friendly EN/IT error page renders with no blank screen or console error.
- Given a language chosen or detected on the landing page, when the share page opens, then it uses the same language and toggles persist under `mlc-landing-language`.
- Given a token in the URL, when the page loads and renders, then the token never appears in the DOM text, a log or any network request.
- Given a merge touching `docs/card/`, when Site Deploy runs, then `cardiapp.eu/card/` serves the new files and private documents still 404.

## Implementation Notes

## Spec Change Log

## Review Triage Log

## Verification

**Commands:**

- `yarn typecheck` -- expected: exit 0
- `yarn lint` -- expected: exit 0
- `yarn format:check` -- expected: exit 0
- `yarn test` -- expected: all suites pass, including `test/site-allow-list.test.ts` and `test/share-page.test.ts`

**Manual checks (if no CLI):**

- Serve `docs/` locally (`cd docs && python3 -m http.server 8080`), open `http://localhost:8080/card/#<token>` on a phone viewport in light/dark and EN/IT: barcode scans, error page shows for a corrupt token, network panel shows no token request.
