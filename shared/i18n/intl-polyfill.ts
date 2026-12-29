// Story 16.16: Hermes ships only a partial `Intl` — 16.15's production crash was an undefined
// `Intl.RelativeTimeFormat` — and SDK 58 makes Hermes v1 the default engine (16.18-16.21).
// `polyfill-force` defines the API unconditionally; the locale data is the two languages the
// app ships (shared/i18n SUPPORTED_LANGUAGE_CODES), no world dataset.
import '@formatjs/intl-getcanonicallocales/polyfill-force.js';
import '@formatjs/intl-locale/polyfill-force.js';
import '@formatjs/intl-pluralrules/polyfill-force.js';
import '@formatjs/intl-pluralrules/locale-data/en.js';
import '@formatjs/intl-pluralrules/locale-data/it.js';
import '@formatjs/intl-relativetimeformat/polyfill-force.js';
import '@formatjs/intl-relativetimeformat/locale-data/en.js';
import '@formatjs/intl-relativetimeformat/locale-data/it.js';
