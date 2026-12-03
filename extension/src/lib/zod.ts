import { z } from 'zod';

/**
 * zod, set up for an extension. Import `z` from here, never from 'zod', so this
 * runs before any schema is created.
 *
 * Extension pages, the service worker and content scripts all forbid building
 * code from strings (Content Security Policy). zod's optional speed-up compiles
 * validators with `new Function`, and when it starts it probes whether it may.
 * Here the answer is always no, but the probe itself is reported by the browser
 * as a blocked `eval`. `jitless` turns off the speed-up and the probe, so no
 * code is ever built from strings.
 */
z.config({ jitless: true });

export { z };
