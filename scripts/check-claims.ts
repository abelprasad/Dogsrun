// Run: npx tsx scripts/check-claims.ts   (exits non-zero on the first failed assertion)
import assert from 'node:assert/strict'
import { claimDomainMatch, hostOf } from '../src/lib/claims'

assert.equal(hostOf('https://www.PhillyACCT.org/dogs'), 'phillyacct.org')
assert.equal(hostOf('phillyacct.org'), 'phillyacct.org')
assert.equal(hostOf(''), null)
assert.equal(hostOf(null), null)
assert.equal(claimDomainMatch('jo@phillyacct.org', 'https://www.phillyacct.org'), true)
assert.equal(claimDomainMatch('jo@mail.phillyacct.org', 'https://phillyacct.org'), true)
assert.equal(claimDomainMatch('JO@PhillyACCT.ORG', 'https://phillyacct.org'), true)
assert.equal(claimDomainMatch('someone@gmail.com', 'https://phillyacct.org'), false)
assert.equal(claimDomainMatch('jo@evilphillyacct.org', 'https://phillyacct.org'), false) // suffix trick
assert.equal(claimDomainMatch('jo@phillyacct.org.evil.com', 'https://phillyacct.org'), false)
assert.equal(claimDomainMatch('jo@phillyacct.org', null), null)
assert.equal(claimDomainMatch(null, 'https://phillyacct.org'), null)
process.stdout.write('claims helpers: all assertions passed\n')
