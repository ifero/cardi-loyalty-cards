import { tokenFromShareLink } from '@/core/sharing';

/** The import route the two share-link forms land on (Story 18.5). */
export const IMPORT_ROUTE = '/card/import';

/**
 * expo-router's `redirectSystemPath` (Story 18.5): a share link — `cardi://card/import#<token>`
 * or `https://cardiapp.eu/card/#<token>` — becomes `/card/import?token=<token>`; any other URL is
 * passed through untouched. Pure: the route file only re-exports this.
 */
export const redirectSystemPath = ({ path }: { path: string; initial: boolean }): string => {
  const token = tokenFromShareLink(path);
  if (token === null) return path;
  return `${IMPORT_ROUTE}?token=${encodeURIComponent(token)}`;
};
