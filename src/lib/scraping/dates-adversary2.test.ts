import { it } from 'vitest'
import { toIsoDate, toIsoTimestamp } from './sync'
const log = (...parts: unknown[]) => process.stdout.write(`${parts.map((p) => (typeof p === 'string' ? p : JSON.stringify(p))).join(' ')}
`)
it('adv2 dates under the process TZ', () => {
  for (const c of ['02/29/2026', 'Feb 30 2026', '2026-2-30', '202612081', '2026-12-08 00:30', '2026-12-08T23:30:00-05:00'])
    log(`TZ=${process.env.TZ}`, JSON.stringify(c), '=>', toIsoDate(c), toIsoTimestamp(c))
})
