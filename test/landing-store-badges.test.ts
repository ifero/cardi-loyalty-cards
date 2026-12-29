import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { JSDOM } from 'jsdom';

/**
 * The landing page's store badges, run rather than read (Story 24.6).
 *
 * `test/store-listing.test.ts` pins each badge's `href`. This suite runs the page's inline script
 * in a JSDOM window and clicks the badges: one with a real listing URL must navigate like any
 * link, and one still at `href="#"` must stay on the page and say "coming soon".
 *
 * The DOM is built per test instead of using Jest's jsdom environment: Expo SDK 58's
 * `@react-native/jest-preset` setup defines `window` on the global and cannot run under it.
 */

const HTML = readFileSync(join(__dirname, '..', 'docs/index.html'), 'utf8');
const SCRIPT = HTML.match(/<script>([\s\S]*?)<\/script>/)?.[1] ?? '';

const mount = () => {
  const dom = new JSDOM(HTML.replace(/<script>[\s\S]*?<\/script>/g, ''), {
    runScripts: 'outside-only',
    url: 'https://cardiapp.eu/'
  });
  const alert = jest.fn();
  dom.window.alert = alert;
  dom.window.eval(SCRIPT);
  return { dom, alert };
};

const click = (dom: JSDOM, store: string) => {
  const link = dom.window.document.querySelector(`[data-store-link="${store}"]`);
  if (!link) throw new Error(`no ${store} badge`);
  const event = new dom.window.MouseEvent('click', { bubbles: true, cancelable: true });
  link.dispatchEvent(event);
  return event;
};

describe('landing page store badges, clicked (Story 24.6)', () => {
  it('finds the inline script it runs', () => {
    expect(SCRIPT).toContain('storeLinks.forEach');
  });

  it.each(['app-store', 'google-play'])(
    '%s: a live link navigates, a "#" link says coming soon',
    (store) => {
      const { dom, alert } = mount();
      const href = dom.window.document
        .querySelector(`[data-store-link="${store}"]`)
        ?.getAttribute('href');
      const event = click(dom, store);
      if (href === '#') {
        expect(event.defaultPrevented).toBe(true);
        expect(alert).toHaveBeenCalledTimes(1);
      } else {
        expect(event.defaultPrevented).toBe(false);
        expect(alert).not.toHaveBeenCalled();
      }
      dom.window.close();
    }
  );
});
