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
- [ ] Present to ifero; record dated approval in Implementation Notes; make path available for dependent links. Rationale: approval gate.
- [x] `yarn format:check` -- prettier validates `docs/*.md`.

**Acceptance Criteria:**

- Given the approved design document, when reviewed, then it covers the "Share card" entry point, the import preview including duplicate and error states, and the public web share page in light/dark, EN/IT.
- Given the five explicit questions, when read, then it answers share-action placement, bearer-link warning wording/placement, unknown brand preview, unknown barcode format, and corrupt token page.
- Given the design, when compared with the design system, then app screens use Unistyles theme tokens and the web page uses the `docs/style.css` CSS-variable palette.
- Given the design, when presented to ifero, then approval is recorded with a date; until then 18.4, 18.5, 18.8 stay blocked.
- Given the approved document, when stored, then it is at `docs/ux-designs/18-3-share-import-web-page.md` and available for each dependent story to link.

## Implementation Notes

- Written 2026-12-26 by Sally (`bmad-agent-ux-designer`) with the `impeccable` design skill (shape) and the house design system; stored at `docs/ux-designs/18-3-share-import-web-page.md`.
- Covers: the Share section on card detail (placement, two rows, permanent bearer footnote), the share-sheet message, the copy toast, the import preview (unknown brand fallback, unknown format state), the duplicate prompt, the four 18.2 decode-failure states, and the public web share page with its corrupt-token state — all in light/dark and EN/IT, with the full copy deck and token/component mapping.
- The five Epic 18.3 answers are in section 0; the token-first decision (barcode panel stays white in both themes) and the `cardi://card/import#<token>` scheme (ifero, 2026-12-26) are recorded where they apply.
- **Approval status: PENDING.** Presented to ifero for review on 2026-12-26; no dated approval is recorded yet, so 18.4, 18.5 and 18.8 stay blocked until ifero signs off (AC4).
- `yarn format:check` and `yarn lint` exit 0.

## Spec Change Log

- 2026-12-27 — ifero review of the design (PR #365): no two actions; a single Share action that shares the URL alone, no message text or prefix. Design doc updated (sections 0, 1, 2.1–2.3, 3, 4, 5, 6, 7): one `ActionRow` ("Share card"), `Share.share({ url })` on iOS / `Share.share({ message: url })` on Android, no "Copy link" row, `shareMessage`/`copyAction` removed from the copy deck. Approval still pending after the change.

## Review Triage Log

## Verification

**Commands:**

- `yarn format:check` -- expected: exit 0
- `yarn lint` -- expected: exit 0

**Manual checks:** design-doc review against the five answers and ifero approval.
