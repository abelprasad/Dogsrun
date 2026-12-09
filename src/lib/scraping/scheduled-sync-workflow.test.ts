import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'
import { petangoAuthkeyEnv } from './adapters/petango'
import { getSource } from './registry'
import { APPROVED_WAVES } from './waves'

// js-yaml ships with eslint (no direct dependency, no types), so load it untyped.
const yaml = createRequire(import.meta.url)('js-yaml') as { load: (text: string) => any } // eslint-disable-line @typescript-eslint/no-explicit-any
const PATH = '.github/workflows/scheduled-sync.yml'
const text = readFileSync(PATH, 'utf8')
const wf = yaml.load(text)
const job = wf.jobs.sync
const steps: { name?: string; run?: string; if?: string; env?: Record<string, string> }[] = job.steps

describe('scheduled-sync workflow', () => {
  it('is inert unless SYNC_ENABLED is yes', () => {
    expect(job.if).toBe("vars.SYNC_ENABLED == 'yes'")
  })
  it('pins the runner, timeout, concurrency, schedule and manual inputs', () => {
    expect(job['runs-on']).toBe('ubuntu-24.04')
    expect(job['timeout-minutes']).toBe(150)
    expect(wf.concurrency).toEqual({ group: 'scheduled-sync', 'cancel-in-progress': false })
    expect(wf.on.schedule).toEqual([{ cron: '17 7 * * *' }])
    expect(wf.on.workflow_dispatch.inputs.dry_run).toMatchObject({ type: 'boolean', default: true })
    expect(wf.on.workflow_dispatch.inputs.source.required).toBe(false)
  })
  it('has read-only permissions and nothing wider on the job', () => {
    expect(wf.permissions).toEqual({ contents: 'read' })
    expect(job.permissions).toBeUndefined()
  })
  it('never traces shell commands and never hard-codes a key', () => {
    expect(text).not.toMatch(/set\s+-\S*x/)
    expect(text).not.toMatch(/eyJ[A-Za-z0-9_-]{10,}/) // a JWT (Supabase key)
    expect(text).not.toMatch(/authkey=/i)
    for (const step of steps) {
      for (const [name, value] of Object.entries(step.env ?? {})) {
        if (/KEY|SECRET|TOKEN/.test(name)) expect(value, name).toMatch(/^\$\{\{ secrets\.[A-Z0-9_]+ \}\}$/)
      }
      expect(step.run ?? '', step.name).not.toMatch(/\becho\b|\bprintenv\b|\benv\b\s*($|\|)/)
    }
  })
  it('only sets the hosted approval from the HOSTED_SYNC_APPROVED variable', () => {
    for (const step of steps.filter((s) => s.env && 'DOGSRUN_ALLOW_HOSTED_SYNC' in s.env)) {
      expect(step.env!.DOGSRUN_ALLOW_HOSTED_SYNC).toBe("${{ vars.HOSTED_SYNC_APPROVED == 'yes' && 'yes-abel-approved' || '' }}")
    }
    expect(text).not.toMatch(/DOGSRUN_ALLOW_HOSTED_SYNC:\s*['"]?yes-abel-approved['"]?\s*$/m)
  })
  it('passes exactly the Petango secrets the adapter derives for the approved Petango sources', () => {
    const wanted = Object.values(APPROVED_WAVES).flat().filter((k) => getSource(k)?.platform === 'petango').map(petangoAuthkeyEnv).sort()
    expect(wanted).toHaveLength(8)
    for (const step of steps.filter((s) => s.name === 'Sync' || s.name?.startsWith('Dry run'))) {
      expect(Object.keys(step.env!).filter((n) => n.startsWith('PETANGO_AUTHKEY_')).sort()).toEqual(wanted)
      for (const n of wanted) expect(step.env![n]).toBe(`\${{ secrets.${n} }}`)
    }
  })
  it('installs Chromium, syncs, then verifies; a dry run never gets the database secrets', () => {
    const runs = steps.map((s) => s.run ?? '')
    const at = (re: RegExp) => runs.findIndex((r) => re.test(r))
    expect(at(/npm ci/)).toBeGreaterThan(-1)
    expect(at(/playwright install --with-deps chromium/)).toBeGreaterThan(at(/npm ci/))
    expect(at(/sync-wave\.ts --dry-run/)).toBeGreaterThan(at(/playwright install/))
    expect(at(/verify-sync-run/)).toBeGreaterThan(at(/sync-wave\.ts \$/))
    const dry = steps.find((s) => s.name?.startsWith('Dry run'))!
    expect(Object.keys(dry.env!)).not.toContain('SUPABASE_SERVICE_ROLE_KEY')
    expect(dry.if).toBe("env.DRY_RUN == 'true'")
    expect(steps.find((s) => s.name === 'Sync')!.if).toBe("env.DRY_RUN != 'true'")
  })
  it('does not interpolate the manual input straight into a shell command', () => {
    for (const step of steps) expect(step.run ?? '').not.toContain('${{')
  })
})
