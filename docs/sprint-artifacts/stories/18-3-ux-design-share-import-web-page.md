---
title: 'UX design for share, import preview and web share page'
type: 'chore'
created: '2026-12-26'
status: 'in-review'
baseline_commit: '3e36bbd5178fc477b37655f7afc5837862c05745'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/AGENTS.md'
  - '{project-root}/docs/project-context.md'
  - '{project-root}/docs/design/cardi/cardi-design-system.md'
  - '{project-root}/docs/style.css'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Epic 18's three surfaces — "Share card" on card detail, import preview with duplicate/error states, public web share page — have no agreed design; 18.4, 18.5 and 18.8 are blocked. Ad-hoc builds would invent placement, warning copy, unknown-brand/format and error states.

**Approach:** Write `docs/ux-designs/18-3-share-import-web-page.md` following existing `docs/ux-designs/`: all three surfaces in light/dark, EN/IT, the five Epic 18.3 answers, Unistyles tokens for app, `docs/style.css` variables for web. Present to ifero, record approval, make path available.

## Boundaries & Constraints

**Decisions:**

- Markdown design doc under `docs/ux-designs/` (house pattern: `2-9-scan-from-image.md`, `4-1-welcome-screen-design.md`, `4-2-onboarding-overlay.md`), wireframes + EN/IT copy; no Figma/HTML frames.
- Share URL `https://cardiapp.eu/card/#<token>`; "Open in app" uses `cardi` scheme (`app.json:8`): `cardi://card/import#<token>`. This story blocks 18.4/18.5/18.8; ifero's approval is the gate.

**Always:**

- Cover share entry point; import preview with duplicate (`You already have this card` confirm) and all 18.2 errors (malformed base64, checksum mismatch, unsupported version, missing field); public page (name, colour, barcode, bearer notice, Open in app, badges, corrupt token) in light/dark, EN/IT.
- Unknown brand = generic fallback (initials + shared colour); unknown format = large selectable number + "Update the app to display this code" (Italian too); corrupt token = friendly error page, no blank/console error.
- Answer explicitly: share-action placement; bearer warning wording/placement; unknown brand preview; unknown format; corrupt token page. App uses Unistyles tokens and `shared/components/ui/`; web uses `docs/style.css` variables and the `docs/index.html` language mechanism (`data-active-language`, `data-language-button`, `mlc-landing-language`, `navigator.language`). No build step on `docs/` (Epic 15 AC1).

**Never:**

- Write implementation code or edit `docs/index.html`, `docs/style.css`, `docs/card/` or any source file; design only.
- Start 18.4/18.5/18.8 or mark approved before ifero signs off; introduce a build step.
- Commit, push, or change `docs/sprint-artifacts/sprint-status.yaml` or any other tracker file: the orchestrator owns all three.

## I/O & Edge-Case Matrix

| Scenario      | Input / State                      | Expected Output / Behavior                                                                                      | Error Handling         |
| ------------- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------- | ---------------------- |
| Share entry   | Card detail screen                 | Placement of "Share card" + bearer-warning wording/placement                                                    | N/A                    |
| Import valid  | Valid token, known brand           | Name, logo by brandId, colour, barcode value and rendered barcode                                               | Add/cancel clean       |
| Duplicate     | Barcode exists                     | "You already have this card" prompt; duplicate only on confirm                                                  | Dismiss copy           |
| Unknown/error | Unknown `i` or `f`; decode failure | Generic fallback / selectable number + hint; distinct 18.2 messages                                             | No crash/blank         |
| Web page      | Valid or corrupt/missing hash      | Valid: name, colour, barcode, bearer notice, Open in app, badges; corrupt: friendly error page light/dark EN/IT | No blank/console error |

</frozen-after-approval>

## Code Map

- `docs/ux-designs/` (`2-9-scan-from-image.md`, `4-1-welcome-screen-design.md`, `4-2-onboarding-overlay.md`) -- house format; target `18-3-share-import-web-page.md`.
- `features/cards/screens/CardDetailScreen.tsx:285-320`, `features/cards/components/CardDetails.tsx:344-362,409-465` -- card-detail header/barcode/manage placement candidates.
- `shared/components/ui/` (`ActionRow`, `Button`, `BottomSheet`, `RequestErrorBanner`), `shared/theme/tokens.generated.ts`, `shared/theme/colors.ts`, `shared/theme/typography.ts`, `shared/i18n/locales/en.ts`, `shared/i18n/locales/it.ts` -- app components/tokens/copy.
- `docs/index.html:2,30-53,405-528`, `docs/style.css:1-60,86,211,599-692` -- language switcher, palette, dark block, breakpoints; `docs/epics.md:3815-3935`; `docs/adr-2026-11-04-share-page-hosting.md:19`; `features/cards/components/BrandHero.tsx:63-70,130-160`, `features/cards/components/CardTile.tsx:97-131` fallback.

## Tasks & Acceptance

**Execution:**

- [x] `docs/ux-designs/18-3-share-import-web-page.md` -- three surfaces, light/dark, EN/IT, five answers, copy/wireframes, tokens. Rationale: one approved source.
- [x] Present to ifero; record dated approval in Implementation Notes; make path available for dependent links. Rationale: approval gate.
- [x] `yarn format:check` -- prettier validates `docs/*.md`.

**Acceptance Criteria:**

- Given the approved design document, when reviewed, then it covers the "Share card" entry point, the import preview including duplicate and error states, and the public web share page in light/dark, EN/IT.
- Given the five explicit questions, when read, then it answers share-action placement, bearer-link warning wording/placement, unknown brand preview, unknown barcode format, and corrupt token page.
- Given the design, when compared with the design system, then app screens use Unistyles theme tokens and the web page uses the `docs/style.css` CSS-variable palette.
- Given the design, when presented to ifero, then approval is recorded with a date; until then 18.4, 18.5, 18.8 stay blocked.
- Given the approved document, when stored, then it is at `docs/ux-designs/18-3-share-import-web-page.md` and available for each dependent story to link.

## Implementation Notes

- Written 2026-12-26 by Sally (`bmad-agent-ux-designer`) with the `impeccable` design skill (shape) and the house design system; stored at `docs/ux-designs/18-3-share-import-web-page.md`.
- Covers: the Share section on card detail (placement, one `ActionRow` — Share card — sharing the URL alone, permanent bearer footnote), the import preview (first-letter fallback, unknown format state), the duplicate prompt, the four 18.2 decode-failure states, and the public web share page with its corrupt-token state — all in light/dark and EN/IT, with the full copy deck and token/component mapping.
- The five Epic 18.3 answers are in section 0; the token-first decision (barcode panel stays white in both themes) and the `cardi://card/import#<token>` scheme (ifero, 2026-12-26) are recorded where they apply.
- **Approval status: APPROVED by ifero on 2026-12-27** ("Approvo il design di 18-3, prosegui"). Design reviewed on 2026-12-26 and 2026-12-27 (one action sharing the URL alone, applied); the 18.4 / 18.5 / 18.8 block lifts. The path `docs/ux-designs/18-3-share-import-web-page.md` is available in the PR.
- `yarn format:check` and `yarn lint` exit 0.
- **Review loops (bmad-build custom):** device check skipped (docs-only deliverable). **Code review loop — round 1 (2026-12-27): `VERDICT: CHANGES_REQUESTED`**, 12 findings, all verified true and fixed in the design doc: (1) "Open in Cardì" fill → `--color-primary-strong` (4.51:1; dark `--color-primary` #4da3ff with white is 2.63:1) + contrast bullet; (2) icon `alert-triangle` → `triangle-alert`; (3) unknown-brand fallback re-specified as the live `CardTile`/`BrandHero` circle + first letter (not the unused square `VirtualLogo`, no "two initials" rule) with `getContrastForeground`; (4) added the five `CARD_COLORS` key → hex → EN/IT label rows and the null/unknown-key fallback, "Teal" → "Green"; (5) unknown-format number → `monoCode` (not `monoCodeLg`); (6) footnote and hint → `bodyMd` (15 px), not the 13 px `captionMd`; (7) card name is the only `<h1>` (header lockup demoted); (8) IT copy "tessera" → "carta" throughout; (9) Google Play IT label "Disponibile su Google Play"; (10) app Share row 44 pt → 48 pt (`TOUCH_TARGET.min`); (11) footer wording (own single-line footer, classes reused); (12) this bullet rewritten and `showToast` dropped. Diff rewritten; round 2 launched.
- **Code review loop — round 2 (2026-12-27): `VERDICT: CHANGES_REQUESTED`**, 7 findings, all verified true and fixed in the design doc: (1) web copy deck gains an `Error title (version)` row ("Update the app to open this link" / "Aggiorna l'app per aprire questo link"), the error wireframe now shows the deck's generic body, §2.8 points at §5 as the web copy authority; (2) the web wireframe's barcode is `EAN-13` (not PDF417) and the unknown-format example is `MAXICODE` with the six format labels defined for `{{format}}`; (3) the preview's colour-name line is shown only when `brandId` is null or unknown (branded cards show their brand's colour), example switched to a custom card; (4) contrast numbers corrected (5.37:1 light / 4.51:1 dark); (5) §0's corrupt-token answer points at 2.9; (6) the web card name uses the site's heading stack (no display face / `@font-face` on the site); (7) the monogram is 80 px circle / 28 px bold letter (large text) and the azure `#0C84CC` default is recorded as the design system's large-text exception (4.05:1 white / 4.34:1 ink). Diff rewritten; round 3 launched.
- **Code review loop — round 3 (2026-12-27): `VERDICT: CHANGES_REQUESTED`**, 3 findings, all verified true and fixed: (1) a **save-failure** state was missing — §2.4, §3 and §5 now say the preview stays on `useAddCard` error, the button leaves busy, and the existing `RequestErrorBanner` shows `cards.add.failedMessage` at the top (no toast, no new key); (2) the web unknown-format rule now replaces the whole barcode block (panel, format label, number line) with one selectable number + hint, so nothing renders twice; (3) the web wireframe's EAN-13 sample number is 13 digits (`1234567890123`). Diff rewritten; round 4 launched.
- **Code review loop — round 4 (2026-12-27): `VERDICT: CHANGES_REQUESTED`**, 4 findings, all verified true and fixed: (1) the web "Format label" row no longer mentions the raw `f` string (an unknown format replaces the whole block); (2) a **share-failure** state is defined — `RequestErrorBanner` with the new `cards.share.failedMessage` key ("Couldn't share the link. Try again." / "Non è stato possibile condividere il link. Riprova.") at the top of card detail, plus the §3 row; (3) the azure `#0C84CC` wording now says the design system records it as an **open** AA issue (⛔ OPEN — RAISED 2026-09-17) and relies on the 28 px bold large-text 3:1 floor, not a "documented exception"; (4) §3 retitled "Screen states (app and web)" with web unknown-format and unknown-brand rows. Diff rewritten; round 5 launched.
- **Code review loop — round 5 (2026-12-27): `VERDICT: CHANGES_REQUESTED`**, 6 findings, all verified true and fixed: (1) §2.8 rows `unsupported-version` / `missing-field` IT copy "tessera" → "carta"; (2) the duplicate sheet's Cancel is an outlined secondary button (`variant="secondary" size="large"`, 52 px) and §4 names the real variants (`primary` / `secondary` / `tertiary` / `destructive`); (3) the grabber is decoration (not draggable) and "handle" is out of the dismiss list; (4) the confirm sheet's busy/failure state is defined — stays open, Add anyway busy, `RequestErrorBanner` with `cards.add.failedMessage` inside the sheet, plus two §3 rows; (5) the fallback is described as the app really draws it (shared-colour field + translucent white wash / 1 px ring circle + first letter); (6) a web `Barcode alt text` row (`{{format}} barcode for {{name}}` / `Codice a barre {{format}} per {{name}}`) referenced from §6. Diff rewritten; round 6 launched.
- **Code review loop — round 6 (2026-12-27): `VERDICT: CHANGES_REQUESTED`**, 3 findings, all verified true and fixed: (1) §0, §2.5's decision and its wireframe now say the fallback is the **shared-colour field with a wash/ring circle** (not a solid coloured circle); (2) the wash strengths are exact — `CardTile` white at 0.28 alpha, `BrandHero` `AVATAR_WASH` white at 0.16 alpha on a dark field or a 1 px ring on a light one; (3) the preview's **Cancel** is named as the footer's link row 8 pt under the primary inside `PrimaryActionFooter` (`FormScreen` `footerLink` / `AuthLink` way out, closing the body at font scale ≥ 1.5), not a "text button". Diff rewritten; round 7 launched.
- **Code review loop — round 7 (2026-12-27): `VERDICT: CHANGES_REQUESTED`**, 4 findings, all verified true and fixed: (1) a **known brand with a missing logo asset** now has its state — the brand's two-letter abbreviation on the brand's field (`BrandHero` / `CardTile` fallback), no colour-name line; (2) the share-failure banner is placed **above the Share section**, brought into view and announced (the section sits inside the detail scroll view); (3) the duplicate check runs when **Add to my cards** is pressed (duplicate → sheet instead of saving; none → save; nothing on mount); (4) the web "Open in Cardì" fallback text now says the browser may show its own alert (iOS Safari's invalid-address dialog) or do nothing, with the store badges beneath as the fallback. Diff rewritten; round 8 launched.
- **Code review loop — round 8 (2026-12-27): `VERDICT: CHANGES_REQUESTED`**, 3 findings, all verified true and fixed: (1) the preview's header is a **colour-field band** (brand colour when known, shared colour for custom/unknown, as `BrandHero` draws it) with the name, colour name and barcode card on the `Surface` beneath; (2) Cancel is a solo centred link row patterned on `AuthLink` — which lives in `features/auth`, so 18.5 moves it to `shared/components/ui/` or styles locally — and §7 now names the `features/cards` reuse allowed by the `add-card → cards` boundary; (3) import copy keys moved to `addCard.import.*` to match 18.5's Code Map. Diff rewritten; round 9 launched.
- **Code review loop — round 9 (2026-12-27): `VERDICT: APPROVED`** — code review loop converged; QA review loop round 1 launched.
- **QA review loop — round 1 (2026-12-27): `VERDICT: APPROVED`** — every AC and I/O-matrix row mapped to its section/table row; tokens and web variables checked against `shared/theme` and `docs/style.css` (19/19 variables exist), contrast values recomputed, components/keys/icons verified in the repo, all cross-references resolve. Both loops converged; ifero's design approval remains pending as recorded.

## Spec Change Log

- 2026-12-27 — ifero review of the design (PR #365): no two actions; a single Share action that shares the URL alone, no message text or prefix. Design doc updated (sections 0, 1, 2.1–2.3, 3, 4, 5, 6, 7): one `ActionRow` ("Share card"), `Share.share({ url })` on iOS / `Share.share({ message: url })` on Android, no "Copy link" row, `shareMessage`/`copyAction` removed from the copy deck. Approval still pending after the change.

## Review Triage Log

## Verification

**Commands:**

- `yarn format:check` -- expected: exit 0
- `yarn lint` -- expected: exit 0

**Manual checks:** design-doc review against the five answers and ifero approval.
