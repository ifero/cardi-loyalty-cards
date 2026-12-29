---
title: 'Share-link payload codec'
type: 'feature'
created: '2026-12-26'
status: 'in-review'
baseline_commit: '3e36bbd5178fc477b37655f7afc5837862c05745'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/AGENTS.md'
  - '{project-root}/docs/project-context.md'
  - '{project-root}/docs/sprint-artifacts/stories/16-15-fix-relative-time-hermes-intl-crash.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** App, web page (18.8) and future platforms must agree byte-for-byte on share links; `core/sharing/` is absent. Payload v1 uses compact keys, all present (`null`, never omitted): `v` version, `n` name ≤50, `b` barcode, `f` format, `i` brandId|null, `c` colour key|null. Token: `base64url(JSON)` + `.` + 8-hex CRC-32 (~127 chars), fragment of `https://cardiapp.eu/card/#<token>`.

**Approach:** Build `core/sharing/` pure TypeScript, no React; export `encodeShareToken`/`decodeShareToken` with plain-TS CRC-32, base64url, UTF-8 (Hermes/Node/browser). Decode never throws, returns typed result; unknown `f`/`i` stay plain strings; unknown top-level keys ignored. Add fixture and co-located tests.

## Boundaries & Constraints

**Decisions:**

- CRC-32 IEEE (poly `0xEDB88320`, init/xorout `0xFFFFFFFF`) over ASCII bytes of the base64url part, 8 lowercase hex; not SHA-256/FNV-1a. base64url is RFC 4648 §5 (`A-Za-z0-9-_`), no padding; hand-written UTF-8 (no `Buffer`/`TextEncoder`); compact JSON in `v,n,b,f,i,c` order, nulls present.
- Result `{ ok: true; payload } | { ok: false; reason: 'malformed-base64' | 'checksum-mismatch' | 'unsupported-version' | 'missing-field' }`; `v > 1` gives `unsupported-version`, callers show "Update the app to open this link". No deps beyond pure TS; `eslint.config.mjs:193`.

**Always:**

- Round-trip every field incl `brandId: null`, `color: null`, 50-char name; `f`/`i` are plain strings, never enum/catalogue validated; unknown top-level keys ignored.
- JSDoc documents checksum as **corruption detection, not tamper-proofing** (anyone can recompute; no server secret exists). Fixture `test-fixtures/share-link-v1.json` holds canonical token ⇄ payload pairs incl unknown brand/format; `core/sharing/*.test.ts` meets the 80% gate.

**Never:**

- Import React; use SHA-256, WebCrypto, `expo-crypto`, compression/crypto libraries or new dependencies; validate `f`/`i`; drop unknown fields; reject unknown keys; let decode throw.
- Commit, push, or change `docs/sprint-artifacts/sprint-status.yaml` or any other tracker file: the orchestrator owns all three.

## I/O & Edge-Case Matrix

| Scenario          | Input / State                                | Expected Output / Behavior                         | Error Handling |
| ----------------- | -------------------------------------------- | -------------------------------------------------- | -------------- |
| Round-trip / null | v1 payload; `i`/`c` null; 50-char `n`        | `decode(encode(payload))` identical; nulls present | N/A            |
| Unknown values    | `i:'brand-future'`, `f:'PDF417'`, `"z":true` | `f`/`i` verbatim; unknown key ignored              | N/A            |
| Malformed / sum   | Bad base64; valid base64url, wrong 8-hex     | `malformed-base64` / `checksum-mismatch`, no throw | No throw       |
| Version / missing | `{"v":2}`; any of `v,n,b,f,i,c` absent       | `unsupported-version` / `missing-field`, no throw  | No throw       |

</frozen-after-approval>

## Code Map

- `core/sharing/` (new) -- `share-token.ts`, `crc32.ts`, `index.ts`; tests `core/sharing/share-token.test.ts`, `core/sharing/crc32.test.ts`.
- `core/schemas/card.ts:16,106,109,139` -- field limits/vocabulary; reference only, not imported to validate.
- `test-fixtures/sync-message-v1.json`, `test-fixtures/card-valid.json` -- fixture precedent; add `test-fixtures/share-link-v1.json`.
- `core/watch-connectivity.ts:225-233` -- plain-TS UTF-8 fallback; `docs/sprint-artifacts/stories/16-15-fix-relative-time-hermes-intl-crash.md` -- Node/Jest green ≠ Hermes.

## Tasks & Acceptance

**Execution:**

- [x] `core/sharing/crc32.ts`, `core/sharing/crc32.test.ts` -- plain-TS CRC-32, vector `"123456789"` → `cbf43926`, 8-hex. Rationale: no crypto dep.
- [x] `core/sharing/share-token.ts`, `core/sharing/share-token.test.ts` -- encode/decode, ordered JSON, base64url/UTF-8, all error branches, verbatim `f`/`i`, ignore unknown keys, corruption doc. Rationale: contract for 18.4/18.5/18.8.
- [x] `core/sharing/index.ts`, `test-fixtures/share-link-v1.json` -- exports + canonical pairs incl unknown brand/format; test asserts round-trip. Rationale: cross-platform fixture.
- [x] `npx jest core/sharing`, `yarn test:coverage` -- all branches, 80% gate.

**Acceptance Criteria:**

- Given any v1 payload incl null `brandId` and 50-char name, when encoded then decoded, then every field round-trips losslessly with nulls present.
- Given malformed base64, checksum mismatch, `v > 1`, or missing required field, when decoded, then the matching typed error is returned and never thrown.
- Given unknown `brandId`/format and top-level keys, when decoded, then `f`/`i` survive as plain strings and unknown keys are ignored.
- Given `test-fixtures/share-link-v1.json`, when tests run, then canonical pairs match byte-for-byte incl unknown brand/format.
- Given the module, when inspected, then no React/crypto/compression/Node-only dependency exists, checksum is documented as corruption detection not tamper-proofing, and tests meet 80%.

## Implementation Notes

- **New files:** `core/sharing/crc32.ts`, `core/sharing/share-token.ts`, `core/sharing/index.ts`, `core/sharing/crc32.test.ts`, `core/sharing/share-token.test.ts`, `test-fixtures/share-link-v1.json`. No new dependency, no React/Node-only import.
- **Checksum:** CRC-32 IEEE via a 256-entry table computed at module load; `crc32('123456789')` === `0xcbf43926` (vector test).
- **Token:** `base64url(UTF-8 JSON)` + `.` + 8 lowercase hex CRC-32 over the base64url part. Hand-written UTF-8 (with surrogates), base64url (RFC 4648 §5, no padding) and strict UTF-8 decode; JSON keys written in `v,n,b,f,i,c` order with `null` present.
- **Failure mapping (never throws):** token without one `.` or a non-base64url payload → `malformed-base64`; bad/absent-format checksum → `checksum-mismatch`; `v !== 1` (with valid checksum) → `unsupported-version`; missing or wrong-typed `v`/`n`/`b`/`f`/`i`/`c` → `missing-field`; invalid UTF-8, non-JSON or non-object JSON → `malformed-base64`.
- **Forward tolerance:** `f`/`i` are returned as plain strings; unknown top-level keys are dropped from the returned payload (never rejected).
- **Fixture:** 5 canonical pairs (branded, null brand/colour, unknown brand `brand-future` + unknown format `PDF417`, accented name, 50-character name); the test asserts `encodeShareToken(payload) === token` and `decodeShareToken(token)` round-trips byte-for-byte.
- **Evidence:** `npx jest core/sharing` → 2 suites, 14 tests pass; coverage of `core/sharing/*.ts` → 97.81 % stmts / 88.07 % branch / 100 % funcs / 98.24 % lines; `yarn typecheck`, `yarn lint`, `yarn format:check` exit 0.

### Review loops (bmad-build custom)

- **Device check:** docs/pure-TS module, no app surface reached — skipped (1 line per the DEVICE CHECK fact).
- **Code review loop — round 1 (2026-12-27):** fresh context-free reviewer on the diff (spec and tracker excluded): `VERDICT: APPROVED` (codec contract, four failure reasons, no React/Node/crypto imports, fixture cross-checked independently in Python, 14 tests pass).
- **QA review loop — round 1 (2026-12-27):** `VERDICT: CHANGES_REQUESTED`, 2 findings, both verified true and fixed:
  1. `share-token.ts` — a wrong-typed `v` (`"1"`, `null`, …) fell through to `unsupported-version`; now `typeof record.v !== 'number'` → `missing-field`, with two wrong-typed-`v` cases added to the missing-field test.
  2. `share-token.test.ts` — the "compact order with nulls present" test encoded a payload whose `i`/`c` were non-null; it now encodes the null-brand/null-colour payload and asserts `"i":null,"c":null`.
     Re-run after the fix: `npx jest core/sharing` 2 suites / 14 tests pass, `npx eslint core/sharing` and `npx tsc --noEmit` exit 0. Diff rewritten; QA round 2 launched.
- **QA review loop — round 2 (2026-12-27):** `VERDICT: APPROVED` — every I/O-matrix row and acceptance criterion mapped to a named passing test (fixture pairs re-verified independently in Python; coverage 97.84 % stmts / 88.28 % branch / 100 % funcs / 98.26 % lines; eslint, tsc, prettier exit 0). Both loops converged.

## Spec Change Log

## Review Triage Log

## Verification

**Commands:**

- `yarn typecheck` -- expected: exit 0
- `yarn lint` -- expected: exit 0
- `yarn format:check` -- expected: exit 0
- `yarn test` -- expected: all suites pass
- `yarn test:coverage` -- expected: 80% gate passes
- `npx jest core/sharing` -- expected: pass
