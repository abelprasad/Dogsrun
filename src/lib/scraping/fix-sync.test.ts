import { describe, expect, it } from 'vitest'
import { isPrivateAddress, isPublicHttpsUrl } from './photos'
import { insertIsolated, toIsoDate, toIsoTimestamp } from './sync'

describe('isPrivateAddress', () => {
  it.each([
    '0.0.0.0', '10.1.2.3', '127.0.0.1', '127.255.255.254', '169.254.169.254', '172.16.0.1', '172.31.255.255',
    '192.168.1.1', '100.64.0.1', '224.0.0.1', '255.255.255.255',
    '::', '::1', 'fc00::1', 'fd12:3456::1', 'fe80::1', 'ff02::1', '::ffff:127.0.0.1', '::ffff:7f00:1', '::ffff:10.0.0.1',
    '::ffff:a9fe:a9fe', '64:ff9b::7f00:1', '2002:7f00:1::', '[::1]', 'nonsense',
  ])('%s is private', (ip) => expect(isPrivateAddress(ip)).toBe(true))
  it.each(['8.8.8.8', '172.15.0.1', '172.32.0.1', '169.253.0.1', '100.63.0.1', '2606:4700:4700::1111', '::ffff:8.8.8.8'])(
    '%s is public', (ip) => expect(isPrivateAddress(ip)).toBe(false))
})

describe('isPublicHttpsUrl', () => {
  it.each([
    'http://example.com/a.jpg', 'ftp://example.com/a.jpg', 'https://localhost/a.jpg', 'https://LOCALHOST./a.jpg', 'https://foo.localhost/a.jpg',
    'https://printer.local/a.jpg', 'https://meta.internal/a.jpg', 'https://127.0.0.1/a.jpg', 'https://127.1/a.jpg', 'https://2130706433/a.jpg',
    'https://0x7f.0.0.1/a.jpg', 'https://169.254.169.254/latest', 'https://[::1]/a.jpg', 'https://[::ffff:127.0.0.1]/a.jpg',
    'https://[fe80::1]/a.jpg', 'https://user:pw@example.com/a.jpg', 'https://example.com@127.0.0.1/a.jpg', 'https://a@example.com/a.jpg',
    'not a url', '',
  ])('refuses %s', (u) => expect(isPublicHttpsUrl(u)).toBe(false))
  it.each(['https://example.com/a.jpg', 'https://cdn.shelter.org:8443/x?y=1', 'https://8.8.8.8/a.jpg'])(
    'allows %s', (u) => expect(isPublicHttpsUrl(u)).toBe(true))
})

describe('source dates', () => {
  it.each(['2026-02-30', '2025-02-29', '12345-06-01', '+275760-09-13', '0000-01-01', '-000001-01-01', '1850-01-01', '2101-01-01', '99999999999', '20261208', 'junk', '02/29/2026', 'Feb 30 2026', '2026-2-30', '202612081', '1700000000000', '946684799', '4102444801', '2026-12-08T25:00:00Z', '2026-13-01', 'December 8, 2026'])(
    'rejects %s', (v) => { expect(toIsoDate(v)).toBeNull(); expect(toIsoTimestamp(v)).toBeNull() })
  it('accepts real dates in range', () => {
    expect(toIsoDate('2024-02-29')).toBe('2024-02-29')
    expect(toIsoDate('1900-01-01')).toBe('1900-01-01')
    expect(toIsoTimestamp('2026-03-01T10:00:00Z')).toBe('2026-03-01T10:00:00.000Z')
    expect(toIsoDate('2026-12-08T23:30:00-05:00')).toBe('2026-12-08') // calendar date as written, not shifted to the 9th
    expect(toIsoTimestamp('2026-12-08T23:30:00-05:00')).toBe('2026-12-09T04:30:00.000Z')
    expect(toIsoTimestamp('2026-12-08 00:30')).toBe('2026-12-08T00:30:00.000Z') // zone-less is UTC
    expect(toIsoTimestamp('2026-12-08')).toBe('2026-12-08T00:00:00.000Z')
    expect(toIsoDate('946684800')).toBe('2000-01-01')
  })
})

describe('insertIsolated', () => {
  const fake = (bad: string[]) => {
    const calls: number[] = []
    const db = { from: () => ({ insert: async (rows: unknown) => {
      const list = Array.isArray(rows) ? rows : [rows]
      calls.push(list.length)
      return { error: list.some((r) => bad.includes((r as { source_id: string }).source_id)) ? { message: 'bad row' } : null }
    } }) }
    return { db: db as never, calls }
  }
  const rows = (ids: string[]) => ids.map((source_id) => ({ source_id })) as never
  it('inserts everything in one batch when nothing is bad', async () => {
    const f = fake([])
    expect(await insertIsolated(f.db, rows(['a', 'b', 'c']))).toEqual({ inserted: 3, skipped: [] })
    expect(f.calls).toEqual([3])
  })
  it('retries a failed batch row by row and skips only the bad row', async () => {
    const f = fake(['b'])
    expect(await insertIsolated(f.db, rows(['a', 'b', 'c', 'd', 'e']), 5)).toEqual({ inserted: 4, skipped: ['b'] })
  })
})
