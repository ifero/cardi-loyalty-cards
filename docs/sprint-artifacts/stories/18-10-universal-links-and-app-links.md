---
title: 'Universal links and Android App Links'
type: 'feature'
created: '2026-12-26'
status: 'ready-for-dev'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/AGENTS.md'
  - '{project-root}/docs/project-context.md'
  - '{project-root}/docs/adr-2026-11-04-share-page-hosting.md'
  - '{project-root}/docs/cicd.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A recipient with the app installed who taps `https://cardiapp.eu/card/#<token>` still sees the web page. Opening the app needs domain-root verification files on OVHcloud and native entitlements in the app. Because `runtimeVersion.policy` is `appVersion`, the app side needs a new native binary and cannot ship as an OTA update.

**Approach:** Publish `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json` from the `cardiapp.eu` root through the Story 18.9 allow-list, with the ADR's `.htaccess` `ForceType` block and content-type checks. Add `ios.associatedDomains` and Android `intentFilters` for `cardiapp.eu` in `app.json`. Verify warm tap, cold-start tap, a messaging-app tap, the not-installed fallback, the custom-scheme path and the older-app-version fallback on real devices, against a new native build.

## Boundaries & Constraints

**Decisions:**

- AASA declares appID `7KU8K25XK5.com.iferoporefi.myloyaltycards` and path `/card/*`; `assetlinks.json` names package `com.iferoporefi.myloyaltycards` with release and debug SHA-256 fingerprints.
- `app.json` keeps `"scheme": "cardi"`; universal/app links are additive, and 18.5's custom-scheme path keeps working.
- A new native binary is required (`app.json:213-215`); the SDK 58 native build carries the entitlement. No OTA.
- `.well-known/` files go in `SITE_OPTIONAL_FILES` (dotfiles listed explicitly; absent from older refs so a rollback keeps live copies). `.htaccess` keeps its redirect rules and gains the ADR `ForceType application/json` block for the AASA.
- If OVHcloud ignores `mod_mime` in `.htaccess`, follow the ADR escalation: support ticket first; Starter only if support confirms and ifero decides; otherwise the hosting route goes back to ifero.

**Always:**

- Verify on real iOS and Android hardware with a new native build, in light and dark, and keep 18.5's route and `app/+native-intent.tsx` HTTPS `/card/#<token>` handling unchanged.
- An older app version without the entitlement gets the web page, and its "Open in app" button still works.
- Update `test/site-allow-list.test.ts` and `docs/cicd.md`; add the Sentry uptime monitor for `https://cardiapp.eu/.well-known/apple-app-site-association` (18.9 left it to this story), created by ifero or through the Sentry connection with ifero's go-ahead.

**Never:**

- Ship this as an OTA update or change `runtimeVersion.policy`.
- Remove or alter the existing `.htaccess` HTTPS/`www` redirect rules.
- Break the `cardi://` custom-scheme path or publish anything outside the allow-list.
- Commit, push, or change `docs/sprint-artifacts/sprint-status.yaml` or any other tracker file: the orchestrator owns all three.

## I/O & Edge-Case Matrix

| Scenario                  | Input / State                                      | Expected Output / Behavior                                               | Error Handling                                          |
| ------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------- |
| Warm / cold-start tap     | Share link tapped with the app running or closed   | App opens the import preview; no browser                                 | N/A                                                     |
| Messaging-app tap         | Link tapped inside WhatsApp/Telegram/etc.          | App opens the import preview                                             | N/A                                                     |
| App not installed         | Link tapped on a phone without the app             | Browser opens `https://cardiapp.eu/card/`                                | N/A                                                     |
| Older app version         | App predates the associated-domain entitlement     | Browser shows the web page; its "Open in app" button still opens the app | N/A                                                     |
| Custom scheme             | `cardi://card/import#<token>`                      | Still opens the app on the import preview                                | N/A                                                     |
| AASA and assetlinks fetch | `curl -sI` on both `/.well-known/` paths           | 200, `content-type: application/json`, no redirect                       | Fails the story; do not ship the entitlement without it |
| Rollback deploy           | Dispatch with an older `ref` lacking `.well-known` | Deploy succeeds; live `.well-known` files stay in place                  | N/A                                                     |

</frozen-after-approval>

## Code Map

- `app.json:8` -- `"scheme": "cardi"`; `:13` -- `bundleIdentifier`; `:15` -- `appleTeamId`; `:213-215` -- `runtimeVersion.policy: appVersion`. Add `ios.associatedDomains: ["applinks:cardiapp.eu"]` and `android.intentFilters` (VIEW, autoVerify, https, host `cardiapp.eu`, pathPrefix `/card`); `app.config.ts` extends these keys.
- `docs/.well-known/apple-app-site-association` (new, extensionless JSON), `docs/.well-known/assetlinks.json` (new).
- `docs/.htaccess` -- existing rewrite rules plus the ADR `ForceType application/json` block; `test/site-allow-list.test.ts` pins the rule list.
- `.github/workflows/site-deploy.yml:21-27` -- push path filter; `:58-63` -- allow-list env values.
- `test/site-allow-list.test.ts:141-142` -- allow-list pins; `:203-212` -- link checks; `:223-235` -- exact `.htaccess` rules.
- `docs/cicd.md:299-311` -- allow-list table; `:317` -- deletion scope; `:336` -- uptime monitors.
- `docs/adr-2026-11-04-share-page-hosting.md:68-76` -- row 4/5 checks and `.htaccess` snippet; `:98` -- dotfile/deletion rules.
- `scripts/check-android-signing-parity.mjs`, `scripts/lib/signing-fingerprints.mjs` -- read a signed artifact's SHA-256; `fastlane/Fastfile:411-414` -- release signing via `ANDROID_KEYSTORE_*`.
- `app/+native-intent.tsx`, `core/sharing/share-url.ts` (18.5) -- the HTTPS `/card/#<token>` handler these links reach.

## Tasks & Acceptance

**Execution:**

- [ ] `docs/.well-known/apple-app-site-association`, `docs/.well-known/assetlinks.json` (new) -- AASA content per the AC; assetlinks with release and debug fingerprints (release from a release-signed artifact via the signing-parity tool, debug from the debug keystore used by `expo run:android`).
- [ ] `docs/.htaccess` -- add the ADR `ForceType` block; leave redirect rules untouched.
- [ ] `.github/workflows/site-deploy.yml`, `test/site-allow-list.test.ts` -- allow-list the two dotfiles as optional files and their push paths; update pins and `.htaccess` assertion.
- [ ] `app.json` -- `ios.associatedDomains` and Android `intentFilters`; run prebuild and build a new native binary on both platforms.
- [ ] `docs/cicd.md` and the Sentry uptime monitor for the AASA.
- [ ] Verification -- the two `curl -sI` checks and the real-device matrix, including an older app version and the not-installed fallback.

**Acceptance Criteria:**

- Given `curl -sI https://cardiapp.eu/.well-known/apple-app-site-association`, then 200, `content-type: application/json`, no redirect, declaring appID `7KU8K25XK5.com.iferoporefi.myloyaltycards` and path `/card/*`.
- Given `curl -sI https://cardiapp.eu/.well-known/assetlinks.json`, then 200, `content-type: application/json`, no redirect, with release and debug SHA-256 fingerprints for `com.iferoporefi.myloyaltycards`.
- Given a new native build on real iOS and Android devices, when a share link is tapped warm, cold, or from a messaging app, then the app opens on the import preview.
- Given a phone without the app, then the web page opens; on an older app version the web page opens and its "Open in app" button still works.
- Given `cardi://card/import#<token>`, then the 18.5 path still works.
- Given `app.json`, then `ios.associatedDomains` and Android `intentFilters` are present for `cardiapp.eu` and `runtimeVersion.policy` is unchanged.

## Implementation Notes

## Spec Change Log

## Review Triage Log

## Verification

**Commands:**

- `yarn typecheck` -- expected: exit 0
- `yarn lint` -- expected: exit 0
- `yarn format:check` -- expected: exit 0
- `yarn test` -- expected: all suites pass, including `test/site-allow-list.test.ts`
- `curl -sI https://cardiapp.eu/.well-known/apple-app-site-association` -- expected: `HTTP/2 200`, `content-type: application/json`, no redirect
- `curl -sI https://cardiapp.eu/.well-known/assetlinks.json` -- expected: `HTTP/2 200`, `content-type: application/json`, no redirect

**Manual checks (if no CLI):**

- Real-device matrix on iOS and Android with a fresh native build: warm tap, cold-start tap, messaging-app tap, app not installed, older app version, custom-scheme path. Not OTA-eligible.
