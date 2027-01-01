---
title: 'Public share page renders the barcode'
type: 'feature'
created: '2026-12-26'
status: 'done'
baseline_commit: '81a581d862cdc0ef7b59a4c12597b178c2bf553e'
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
- **"Open in myLoyaltyCards" fires `cardi://card/import#<token>`** (ifero, 2026-12-26): the epic's `myloyaltycards://card/import#<token>` is stale from before 21.1 renamed the scheme, and `myloyaltycards` is NOT registered as a second scheme.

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

- [x] `docs/card/index.html`, `card.css`, `share-token.js`, `bwip-js.min.js` (new) -- client-side decode from `location.hash`, render name/colour/barcode for all six formats, open-in-app button firing `cardi://card/import#<token>`, store badges, bearer notice, EN/IT, light/dark, error states.
- [x] `.github/workflows/site-deploy.yml`, `test/site-allow-list.test.ts`, `docs/cicd.md` -- publish the `card` tree and its push path; update pins and allow-list table.
- [x] `test/share-page.test.ts` (new) -- run the plain-JS decoder against `test-fixtures/share-link-v1.json` and every failure class; assert no external/CDN references, EN/IT copy, and allow-listed references.

**Acceptance Criteria:**

- Given a valid link, when `https://cardiapp.eu/card/#<token>` opens, then the name, shared colour and a scannable barcode render via local `bwip-js` for all six formats, with no brand logo, badges and a bearer notice.
- Given a missing, truncated, corrupt or unsupported token, when the page loads, then a friendly EN/IT error page renders with no blank screen or console error.
- Given a language chosen or detected on the landing page, when the share page opens, then it uses the same language and toggles persist under `mlc-landing-language`.
- Given a token in the URL, when the page loads and renders, then the token never appears in the DOM text, a log or any network request.
- Given a merge touching `docs/card/`, when Site Deploy runs, then `cardiapp.eu/card/` serves the new files and private documents still 404.

## Implementation Notes

### What changed

- `docs/card/index.html` (new) — the share page on the site shell (`../style.css` + `card.css`): header with the landing page's language toggle (`data-language-button`, `data-active-language`, `mlc-landing-language`, `navigator.language`), the card (monogram on the shared colour with `getContrastForeground`, name, colour label only for a frozen key, white barcode panel with `<canvas>`, format label + selectable number, bearer notice), the actions block (`Open in Cardì` firing `cardi://card/import#<token>` set by the script after a successful decode, the existing store badges with the landing page's labels), the error card (§2.9) and the single-line footer. All copy from the design §5 web deck, EN and IT; dynamic strings live in the inline script's `COPY` table.
- `docs/card/card.css` (new) — page styles from `docs/style.css` variables; the barcode panel is fixed `#ffffff` in both themes; `--color-primary-strong` fill on the Open button (5.37:1 light, 4.51:1 dark with white).
- `docs/card/share-token.js` (new) — plain-ES5 UMD `CardShareToken`: `decodeShareToken` (the 18.2 contract — base64url of UTF-8 JSON, 8-hex CRC-32, four failure classes, unknown keys ignored, `f`/`i` verbatim), `KNOWN_BARCODE_FORMATS`, `isKnownBarcodeFormat`, `BWIPJS_FORMAT_MAP` (the six bcids of `BarcodeRenderer.tsx`), `CARD_COLORS`, `DEFAULT_CARD_COLOR`, `getContrastForeground` (the app's luminance approximation and 0.5 threshold) and `buildImportUrl` (the one `cardi://` scheme).
- `docs/card/bwip-js.min.js` (new) — bwip-js 4.10.1's browser UMD build (`dist/bwip-js-min.js` of the npm package, matching `@bwip-js/react-native` 4.10.1), stored **prettier-formatted** so `yarn format:check` passes without touching `.prettierignore`; `docs/card/bwip-js.LICENSE.txt` carries its MIT licence.
- `.github/workflows/site-deploy.yml` — `docs/card/**` added to the push `paths:`, `SITE_TREES: 'assets card'`, and the verify step fetches `https://cardiapp.eu/card/` and compares it byte-for-byte with `docs/card/index.html`.
- `test/site-allow-list.test.ts` — `SITE_TREES` pin `['assets', 'card']`, publishes-pin for `card/index.html` + `card/share-token.js`, `card/index.html` in the `links only to files on the allow-list` matrix.
- `docs/cicd.md` — allow-list table gains the `card/**` row; the "Stories 18.8 and 18.10 extend it" sentence now names only 18.10 and notes the `/card/` live verify.
- `eslint.config.mjs` — global ignore `docs/**/*.js` (plain ES5 browser script + vendored bundle; prettier still formats them; behaviour is pinned by `test/share-page.test.ts`).
- `package.json` — `jsdom` ^20.0.0 and `@types/jsdom` ^20.0.0 devDependencies (already in `yarn.lock` as `jest-environment-jsdom`'s transitive dependencies; no lock change).
- `test/share-page.test.ts` (new) — 49 tests: the fixture tokens byte-for-byte, the 12 failure cases, the constants; the page itself run in jsdom (valid card, badges, all six formats → bcid/label, unknown format block, unknown brand/colour, six error cases, bwip-js throw → error card, IT stored/navigator + toggle persist, IT error copy, full EN/IT deck strings); the vendored bundle drawing all six formats as SVG (and rejecting an invalid EAN-13); and the static guards (no external/CDN assets, no `console.`, no fetch/XHR/sendBeacon, no brand logo, licences).

### Follow-up: brand colour and brand logo (2027-01-01, see Spec Change Log)

- `docs/card/brands.js` (new, generated) — the site mirror of `catalogue/italy.json`: brand id →
  catalogue name, hex colour and logo path (`../assets/brands/<file>`); every brand has a logo file.
- `docs/assets/brands/` (new, generated) — byte-for-byte copies of `assets/images/brands/` (73 files),
  published by the existing `assets/**` allow-list tree.
- `scripts/generate-site-brands.mjs` (new) — writes both from the catalogue and the app assets;
  `test/share-page.test.ts` fails when either drifts.
- `docs/card/index.html` — a known brand paints a rounded field in its catalogue colour carrying the
  brand logo (`#share-brand-field` / `#share-brand-logo`), with the card name below; a missing or
  failed logo falls back to the brand's two-letter abbreviation on the brand colour; custom/unknown
  brands keep the shared-colour first-letter monogram. The colour-name line, the code-type label and
  their COPY tables are removed; the barcode alt text is name-only; `brands.js` is loaded as a local
  script (the page still makes no network request and never puts the token anywhere).
- `docs/card/card.css` — brand field and logo styles; removed `.share-color` / `.share-format`.
- `test/share-page.test.ts` — updated for the brand behaviour and adds the UniClub `orange` case
  (brand colour wins), logo-failure/abbreviation fallbacks, the missing colour/format labels and the
  `brands.js` ↔ catalogue/logo mirror sync.
- `docs/ux-designs/18-3-share-import-web-page.md` §2.9, §5, §6, §7 — the page now shows the brand
  colour and logo and never writes the colour name or code type.

### Evidence

- `npx jest test/site-allow-list.test.ts test/share-page.test.ts --no-coverage` → 2 suites / 68 tests passed (49 share-page + 19 allow-list; after review round 2 fixes).
- `yarn install --frozen-lockfile`, `yarn typecheck`, `yarn lint`, `yarn format:check` → exit 0 (no `yarn.lock` change).
- Full `yarn test` → 245 suites / 5122 tests passed (after review round 2 fixes; one earlier run showed a single `CardForm.test.tsx` red under load, green when re-run alone — 37/37 — and on both subsequent full runs).

## Spec Change Log

- **2027-01-01 — stakeholder renegotiation (ifero, live share page review):** the shipped page showed the
  token's shared colour with its colour-name label ("Giallo"), a code-type label ("Code 128
  (universale)") and the name's first letter, with no brand logo. That is not what the page should
  do: (1) a known brand must paint its **catalogue brand colour**, not the shared colour; (2) the
  colour-name line is dropped — the colour is never written; (3) the code-type label is dropped —
  the format is never written (the barcode alt text becomes "Barcode for {{name}}" /
  "Codice a barre per {{name}}"); (4) the **brand logo** is shown on the brand-colour field, with
  the brand's two-letter abbreviation as the missing/failed-logo fallback, and the brand logos and
  catalogue are mirrored to the site (`docs/assets/brands/`, `docs/card/brands.js`, generated by
  `scripts/generate-site-brands.mjs`). The "no brand logos on the web page" constraint and the
  colour-name/format-label lines of the frozen intent above are superseded by this entry for
  `docs/card/` and the design doc's §2.9; the token guarantees, formats, error states, language
  handling and allow-list rules are unchanged.

## Review Triage Log

### Code review loop — round 1 (2026-12-28): `VERDICT: CHANGES_REQUESTED` (6 findings)

1. **Heading order: header brand was `<h1>`, card name `<h2>`** (`docs/card/index.html`) — fixed: the brand lockup is a `<span class="site-title">`; `#share-name` and `#share-error-title` are the page's `<h1>`s; test asserts `.site-header h1` is absent and both titles are `H1`.
2. **Error card missing `role="alert"`** (`docs/card/index.html`) — fixed: `role="alert"` on `#share-error`; asserted in every error-card test.
3. **Number lines were `<p>` with `user-select: text`** (`docs/card/index.html`, `card.css`) — fixed: `<code class="share-number">` for both numbers, `user-select: all`; asserted (`tagName === 'CODE'`, CSS rule present).
4. **Error icon was a bare `!` in a badge** (`docs/card/index.html`, `card.css`) — fixed: inline muted triangle-alert SVG (lucide path, 40 px, `stroke="currentColor"`, `--color-text-muted`), no circular badge; test asserts `#share-error svg`.
5. **Vendored bundle never exercised; fixture EAN-13 `1234567890123` has an invalid check digit** (`test/share-page.test.ts`) — fixed: the page tests build their own tokens with the valid `1234567890128`; a new describe loads the real `bwip-js.min.js` in a `vm` context (with `atob`/`btoa` shims for its embedded fonts) and draws all six formats through `toSVG`, and asserts an invalid EAN-13 value throws.
6. **Deploy order: tree mirror ran before the stylesheet `put`, so `/card/` could go live before `style.css`** (`.github/workflows/site-deploy.yml`) — fixed: the lftp script now emits the non-HTML `SITE_FILES` (`style.css`, `.htaccess`) first, then the tree mirrors, then the HTML pages.

### Code review loop — round 2 (2026-12-28): `VERDICT: CHANGES_REQUESTED` (4 findings)

1. **`card` as a required tree broke rollbacks to refs older than 18.8** (`.github/workflows/site-deploy.yml`) — fixed: new `SITE_OPTIONAL_TREES: 'card'` (staged and mirrored when present, otherwise a notice leaves the live copy in place, as `.htaccess`); `SITE_TREES` is back to `assets`; `test/site-allow-list.test.ts` pins the split and adds "stages a ref older than Story 18.8 without the optional card tree (rollback)".
2. **Rollback docs ignored `docs/card`** (`docs/cicd.md`) — fixed: `docs/card` added to the `git log` candidate paths and the absent-tree behaviour stated.
3. **`${SITE_URL}card/` missed the slash** (`.github/workflows/site-deploy.yml` verify step) — fixed to `${SITE_URL}/card/` in both messages.
4. **State comment overstated the token guarantee** (`docs/card/index.html`) — fixed: the token is kept only so the Open link's `href` can carry it, after a successful decode; never in DOM text, logs or requests.

### Code review loop — round 3 (2026-12-28): `VERDICT: APPROVED`

Round 2 fixes verified (optional `card` tree with rollback test, rollback docs, `/card/` URL, state comment); code review loop converged; QA review loop round 1 launched.

### QA review loop — round 1 (2026-12-28): `VERDICT: APPROVED`

Every I/O-matrix row and AC1–AC5 mapped to named passing tests or inspection (six formats through the real bundle and the page, all error classes, unknown brand/format, language store/detect/toggle, token never in DOM text or requests, allow-list + rollback staging); targeted 2 suites / 68 tests, typecheck/lint/format exit 0. Real browser/phone visual check, till scan and the live deploy recorded as not-checked. Non-blocking copy nits (test count in Implementation Notes, `SITE_OPTIONAL_TREES` in the `docs/cicd.md` variable list) fixed. Both loops converged.

## Verification

**Commands:**

- `yarn typecheck` -- expected: exit 0
- `yarn lint` -- expected: exit 0
- `yarn format:check` -- expected: exit 0
- `yarn test` -- expected: all suites pass, including `test/site-allow-list.test.ts` and `test/share-page.test.ts`

**Manual checks (if no CLI):**

- Serve `docs/` locally (`cd docs && python3 -m http.server 8080`), open `http://localhost:8080/card/#<token>` on a phone viewport in light/dark and EN/IT: barcode scans, error page shows for a corrupt token, network panel shows no token request.
