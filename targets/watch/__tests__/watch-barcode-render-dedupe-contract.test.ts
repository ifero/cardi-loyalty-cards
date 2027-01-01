import fs from 'node:fs';
import path from 'node:path';

import { swiftDeclaration, withoutComments } from './swift-source-helpers';

const repoRoot = path.resolve(__dirname, '../../..');
const generatorPath = path.join(repoRoot, 'targets', 'watch', 'BarcodeGenerator.swift');
const swiftTestsPath = path.join(repoRoot, 'watch-ios', 'Tests', 'BarcodeGeneratorTests.swift');
const GENERATOR = 'BarcodeGenerator.swift';

/**
 * Story 16.58 — the CI-enforceable half of the render-dedupe guarantee.
 *
 * The Swift XCTests in `watch-ios/Tests/` are not wired into any build target, so
 * nothing runs them automatically (Story 16.55 adds a target for them). These
 * assertions inspect the Swift source instead, which the watchOS job does compile
 * and this Jest suite does run on every PR.
 *
 * They pin the structure the concurrency depends on: one key for the cache and the
 * in-flight map, an atomic check-and-register under a lock, a single `defer`
 * removal inside the detached render, and a shared render that never decides from
 * its own cancellation flag — the caller does. A refactor that keeps the names but
 * moves the removal out of the `defer`, drops the lock, or reintroduces a
 * cancellation check inside the detached render fails here.
 */

const generatorCode = () => withoutComments(fs.readFileSync(generatorPath, 'utf8'));

/** Index of `needle` in `source`, throwing (with the file name) when it is absent. */
const indexOfOrThrow = (source: string, needle: string, label: string) => {
  const index = source.indexOf(needle);

  if (index === -1) {
    throw new Error(`Unable to find "${needle}" in ${label}`);
  }

  return index;
};

const countOf = (source: string, needle: string) => source.split(needle).length - 1;

describe('watch barcode render dedupe contract', () => {
  it('keys the in-flight map on the same cache key and checks the cache first', () => {
    const generate = swiftDeclaration(generatorCode(), 'static func generateImage(', GENERATOR);

    expect(generate).toContain('let key = cacheKey(');
    expect(generate).toContain('let renderKey = key as String');
    expect(generate).toContain('withInFlightRender(forKey: renderKey)');

    // A warm cache must answer before any in-flight work: no map entry, no task.
    expect(generate).toContain('if let cached = uiImageCache.object(forKey: key)');
    expect(indexOfOrThrow(generate, 'uiImageCache.object(forKey: key)', GENERATOR)).toBeLessThan(
      indexOfOrThrow(generate, 'withInFlightRender(forKey:', GENERATOR)
    );
  });

  it('checks and registers in one locked step, keyed by the cache key string', () => {
    const code = generatorCode();

    expect(code).toContain('private static let inFlightRendersLock = NSLock()');
    expect(code).toContain(
      'private static var inFlightRenders: [String: Task<Image?, Never>] = [:]'
    );

    const withInFlight = swiftDeclaration(
      code,
      'private static func withInFlightRender(',
      GENERATOR
    );
    expect(withInFlight).toContain('inFlightRendersLock.lock()');
    expect(withInFlight).toContain('defer { inFlightRendersLock.unlock() }');

    // An existing render is returned before a new one can be created and registered,
    // and both happen under the same lock acquisition.
    expect(
      indexOfOrThrow(withInFlight, 'if let existing = inFlightRenders[key]', GENERATOR)
    ).toBeLessThan(indexOfOrThrow(withInFlight, 'inFlightRenders[key] = task', GENERATOR));
    expect(countOf(withInFlight, 'inFlightRendersLock.lock()')).toBe(1);

    const removeInFlight = swiftDeclaration(
      code,
      'private static func removeInFlightRender(',
      GENERATOR
    );
    expect(removeInFlight).toContain('inFlightRendersLock.lock()');
    expect(removeInFlight).toContain('defer { inFlightRendersLock.unlock() }');
    expect(removeInFlight).toContain('inFlightRenders.removeValue(forKey: key)');
  });

  it('removes the entry in a defer inside the detached render and nowhere else', () => {
    const generate = swiftDeclaration(generatorCode(), 'static func generateImage(', GENERATOR);

    expect(countOf(generate, 'removeInFlightRender(')).toBe(1);

    const detached = indexOfOrThrow(
      generate,
      'Task.detached(priority: .userInitiated) {',
      GENERATOR
    );
    const cleanup = indexOfOrThrow(
      generate,
      'defer { removeInFlightRender(forKey: renderKey) }',
      GENERATOR
    );
    const render = indexOfOrThrow(generate, 'return await renderImage(', GENERATOR);

    // The defer sits inside the detached task and before the work it guards, so every
    // exit from that task — an image or a nil — runs it.
    expect(cleanup).toBeGreaterThan(detached);
    expect(render).toBeGreaterThan(cleanup);
  });

  it('never decides on cancellation inside the shared render, only at the caller', () => {
    const code = generatorCode();
    const generate = swiftDeclaration(code, 'static func generateImage(', GENERATOR);
    const render = swiftDeclaration(code, 'private static func renderImage(', GENERATOR);

    // The render runs in a detached task nobody can cancel: a check there could
    // never fire, and one caller going away must not abort work others await.
    expect(render).not.toContain('Task.isCancelled');

    // The caller answers cancellation on both sides of the join: before registering
    // any work, and after the shared render resolves.
    const firstCheck = indexOfOrThrow(generate, 'if Task.isCancelled { return nil }', GENERATOR);
    expect(firstCheck).toBeLessThan(
      indexOfOrThrow(generate, 'withInFlightRender(forKey:', GENERATOR)
    );
    expect(countOf(generate, 'if Task.isCancelled { return nil }')).toBe(2);
    expect(generate.slice(indexOfOrThrow(generate, 'await inFlight.value', GENERATOR))).toContain(
      'if Task.isCancelled { return nil }'
    );
  });

  it('keeps the Swift XCTests for the story in place with their gate reset', () => {
    const tests = withoutComments(fs.readFileSync(swiftTestsPath, 'utf8'));

    for (const name of [
      'test_generateImage_concurrentIdenticalRequests_renderOnceAndShareResult',
      'test_generateImage_concurrentDifferentBarcodes_eachRender',
      'test_generateImage_failedRender_leavesNoStuckInFlightEntry',
      'test_generateImage_cancelledCaller_doesNotPolluteTheRegistry'
    ]) {
      expect(tests).toContain(`func ${name}(`);
    }

    // Every test resets the gate it installs, or the next render in the suite blocks.
    expect(countOf(tests, 'BarcodeGenerator.setRenderGateForTesting(nil)')).toBeGreaterThanOrEqual(
      4
    );
  });
});
