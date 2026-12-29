/**
 * Storybook-only stand-in for `@react-native/assets-registry/registry`.
 *
 * react-native-svg 15.16's web build (`lib/module/lib/resolveAssetUri.web.js`, used by the
 * Vite build) imports `getAssetByID` from that package, which React Native 0.88 no longer
 * ships. Storybook mounts only the `shared/components/ui` primitives and never resolves a
 * bundled image asset, so the lookup answers what an unregistered asset would: `undefined`.
 */
export const getAssetByID = (assetId: number): undefined => {
  void assetId;
  return undefined;
};
