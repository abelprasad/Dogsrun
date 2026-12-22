import { spawnSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'

// The URL is a closed local port: reaching it would fail differently from the argument error.
const run = (...args: string[]) => spawnSync(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'scripts/sync-source.ts', ...args], {
  encoding: 'utf8',
  env: { ...process.env, NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:9', SUPABASE_SERVICE_ROLE_KEY: 'x' },
})

describe('sync-source.ts arguments', () => {
  it('refuses --dry-run before doing anything', () => {
    const result = run('acct-shelterluv', '--dry-run')
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('Unexpected argument(s): --dry-run')
    expect(result.stdout).toBe('')
  }, 30_000)
})
