import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import * as dotenv from 'dotenv'
import * as path from 'path'
import { randomUUID } from 'crypto'
import { isLocalUrl } from '../src/lib/scraping/db-guard'

dotenv.config({ path: path.join(process.cwd(), '.env.local') })

// These specs create and delete users, orgs and admins, so they only run against a local database.
if (!isLocalUrl(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '')) {
  throw new Error('REFUSED: api-security.spec.ts only runs against a local database (supabase start). See CLAUDE.md.')
}

const serviceClient = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

const PASSWORD = `Dogsrun-${randomUUID()}!`
const createdUserIds: string[] = []
const createdOrgIds: string[] = []
const createdDogIds: string[] = []
const createdAlertIds: string[] = []
const createdAdminEmails: string[] = []

type OrgType = 'shelter' | 'rescue'

async function createAuthOrg(type: OrgType, approvalStatus = 'approved') {
  const email = `test-${type}-${randomUUID()}@dogsrun-test.local`
  const { data, error } = await serviceClient.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
  })

  if (error || !data.user) throw new Error(`Failed to create ${type} auth user: ${error?.message}`)

  const org = {
    id: data.user.id,
    name: `[TEST] ${type} ${randomUUID().slice(0, 8)}`,
    email,
    city: 'Philadelphia',
    state: 'PA',
    type,
    approval_status: approvalStatus,
    is_active: true,
  }

  const { error: orgError } = await serviceClient.from('organizations').insert(org)
  if (orgError) throw new Error(`Failed to create ${type} org: ${orgError.message}`)

  createdUserIds.push(data.user.id)
  createdOrgIds.push(data.user.id)
  return { id: data.user.id, email, password: PASSWORD, org }
}

async function createOrgOnly(type: OrgType, approvalStatus = 'approved') {
  const id = randomUUID()
  const { error } = await serviceClient.from('organizations').insert({
    id,
    name: `[TEST] ${type} ${randomUUID().slice(0, 8)}`,
    email: `test-${type}-${randomUUID()}@dogsrun-test.local`,
    city: 'Philadelphia',
    state: 'PA',
    type,
    approval_status: approvalStatus,
    is_active: true,
  })

  if (error) throw new Error(`Failed to create ${type} org: ${error.message}`)
  createdOrgIds.push(id)
  return id
}

async function createAdminOnlyUser() {
  const email = `test-admin-${randomUUID()}@dogsrun-test.local`
  const { data, error } = await serviceClient.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
  })

  if (error || !data.user) throw new Error(`Failed to create admin auth user: ${error?.message}`)

  const { error: adminError } = await serviceClient.from('admins').insert({
    id: randomUUID(),
    email,
  })

  if (adminError) throw new Error(`Failed to create admin row: ${adminError.message}`)

  createdUserIds.push(data.user.id)
  createdAdminEmails.push(email)
  return { id: data.user.id, email, password: PASSWORD }
}

async function createDog(shelterId: string) {
  const { data, error } = await serviceClient
    .from('dogs')
    .insert({
      shelter_id: shelterId,
      name: `[TEST] Security Dog ${randomUUID().slice(0, 8)}`,
      breed: 'Labrador',
      mix: false,
      age_years: 3,
      weight_lbs: 60,
      sex: 'male',
      color: ['yellow'],
      state: 'PA',
      description: 'Security test dog',
      status: 'available',
      parvo: false,
      tripod: false,
      blind: false,
      other_issues: false,
    })
    .select('id')
    .single()

  if (error || !data) throw new Error(`Failed to create dog: ${error?.message}`)
  createdDogIds.push(data.id)
  return data.id
}

async function createAlert(dogId: string, rescueId: string) {
  const { data, error } = await serviceClient
    .from('alerts')
    .insert({
      dog_id: dogId,
      rescue_id: rescueId,
      status: 'sent',
      sent_at: new Date().toISOString(),
    })
    .select('id')
    .single()

  if (error || !data) throw new Error(`Failed to create alert: ${error?.message}`)
  createdAlertIds.push(data.id)
  return data.id
}

async function createCriteria(rescueId: string) {
  const { error } = await serviceClient.from('rescue_criteria').insert({
    rescue_id: rescueId,
    is_active: true,
    breeds: ['Labrador'],
    states_served: ['PA'],
    sex_preference: 'any',
    accepts_mixes: true,
    accepts_parvo: false,
    accepts_tripod: false,
    accepts_blind: false,
    accepts_other: false,
  })

  if (error) throw new Error(`Failed to create criteria: ${error.message}`)
}

async function login(page: Page, email: string, password: string) {
  await page.goto('/auth/login')
  await page.fill('input[type="email"]', email)
  await page.fill('input[type="password"]', password)
  await page.locator('button:text("Sign In")').click()
  await page.waitForURL(/\/(dashboard|admin)/, { timeout: 15000 })
}

function expectJsonError(responseBody: unknown, pattern: RegExp) {
  expect(JSON.stringify(responseBody).toLowerCase()).toMatch(pattern)
}

test.afterAll(async () => {
  if (createdAlertIds.length > 0) {
    await serviceClient.from('alerts').delete().in('id', createdAlertIds)
  }
  if (createdDogIds.length > 0) {
    await serviceClient.from('dogs').delete().in('id', createdDogIds)
  }
  if (createdOrgIds.length > 0) {
    await serviceClient.from('rescue_criteria').delete().in('rescue_id', createdOrgIds)
    await serviceClient.from('organizations').delete().in('id', createdOrgIds)
  }
  if (createdAdminEmails.length > 0) {
    await serviceClient.from('admins').delete().in('email', createdAdminEmails)
  }
  for (const userId of createdUserIds) {
    await serviceClient.auth.admin.deleteUser(userId)
  }
})

test.describe('API security', () => {
  test('auth-required endpoints reject anonymous callers', async ({ request }) => {
    const endpoints: Array<{ path: string; body: Record<string, string> }> = [
      { path: '/api/alerts', body: { dog_id: randomUUID() } },
      { path: '/api/alerts/respond', body: { alert_id: randomUUID(), status: 'responded' } },
    ]

    for (const endpoint of endpoints) {
      const response = await request.post(endpoint.path, { data: endpoint.body })
      expect(response.status(), endpoint.path).toBe(401)
      expectJsonError(await response.json(), /unauthorized/)
    }
  })

  test('email response endpoint requires authentication', async ({ request }) => {
    const response = await request.post('/api/respond', { data: { alert_id: randomUUID(), action: 'interested' } })

    expect(response.status()).toBe(401)
    expectJsonError(await response.json(), /unauthorized/)
  })

  test('public dog profiles hide closed dogs', async ({ request }) => {
    const shelterId = await createOrgOnly('shelter')
    const dogId = await createDog(shelterId)

    await serviceClient
      .from('dogs')
      .update({ status: 'adopted' })
      .eq('id', dogId)

    const response = await request.get(`/dogs/${dogId}`)

    expect(response.status()).toBe(404)
  })

  test('registration rejects callers whose session does not match the user id', async ({ request }) => {
    const response = await postRegistration(request, {
      user_id: '00000000-0000-0000-0000-000000000000',
      email: `mismatch-${randomUUID()}@dogsrun-test.local`,
    })

    expect(response.status()).toBe(401)
    expectJsonError(await response.json(), /unauthorized/)
  })

  test('rescues cannot trigger alerts for arbitrary dogs', async ({ page }) => {
    const rescue = await createAuthOrg('rescue')
    const shelterId = await createOrgOnly('shelter')
    const dogId = await createDog(shelterId)

    await login(page, rescue.email, rescue.password)

    const response = await page.request.post('/api/alerts', {
      data: { dog_id: dogId },
    })

    expect(response.status()).toBe(403)
    expectJsonError(await response.json(), /forbidden/)
  })

  test('shelters cannot trigger alerts for dogs they do not own', async ({ page }) => {
    const shelter = await createAuthOrg('shelter')
    const otherShelterId = await createOrgOnly('shelter')
    const dogId = await createDog(otherShelterId)

    await login(page, shelter.email, shelter.password)

    const response = await page.request.post('/api/alerts', {
      data: { dog_id: dogId },
    })

    expect(response.status()).toBe(403)
    expectJsonError(await response.json(), /forbidden/)
  })

  test('shelters cannot view another shelter dog in dashboard profile', async ({ page }) => {
    const shelter = await createAuthOrg('shelter')
    const otherShelterId = await createOrgOnly('shelter')
    const dogId = await createDog(otherShelterId)

    await login(page, shelter.email, shelter.password)

    const response = await page.goto(`/dashboard/dogs/${dogId}`)

    expect(response?.status()).toBe(404)
  })

  test('dog update endpoint ignores ownership fields from shelter users', async ({ page }) => {
    const shelter = await createAuthOrg('shelter')
    const otherShelterId = await createOrgOnly('shelter')
    const dogId = await createDog(shelter.id)

    await login(page, shelter.email, shelter.password)

    const response = await page.request.post('/api/dogs/update', {
      data: {
        dog_id: dogId,
        name: '[TEST] Updated safe dog name',
        shelter_id: otherShelterId,
      },
    })

    expect(response.status()).toBe(200)

    const { data: dog } = await serviceClient
      .from('dogs')
      .select('name, shelter_id, status')
      .eq('id', dogId)
      .single()

    expect(dog?.name).toBe('[TEST] Updated safe dog name')
    expect(dog?.shelter_id).toBe(shelter.id)
    expect(dog?.status).toBe('available')
  })

  test('shelters can update owned dog status through dog update endpoint', async ({ page }) => {
    const shelter = await createAuthOrg('shelter')
    const dogId = await createDog(shelter.id)

    await login(page, shelter.email, shelter.password)

    const response = await page.request.post('/api/dogs/update', {
      data: {
        dog_id: dogId,
        status: 'adopted',
      },
    })

    expect(response.status()).toBe(200)

    const { data: dog } = await serviceClient
      .from('dogs')
      .select('status')
      .eq('id', dogId)
      .single()

    expect(dog?.status).toBe('adopted')
  })

  test('alert respond rejects rescues that do not own the alert', async ({ page }) => {
    const alertOwner = await createAuthOrg('rescue')
    const otherRescue = await createAuthOrg('rescue')
    const shelterId = await createOrgOnly('shelter')
    const dogId = await createDog(shelterId)
    const alertId = await createAlert(dogId, alertOwner.id)

    await login(page, otherRescue.email, otherRescue.password)

    const response = await page.request.post('/api/alerts/respond', {
      data: { alert_id: alertId, status: 'responded' },
    })

    expect(response.status()).toBe(404)
    expectJsonError(await response.json(), /alert not found/)
  })

  test('admin-only users go to admin instead of registration', async ({ page }) => {
    const admin = await createAdminOnlyUser()

    await login(page, admin.email, admin.password)

    await expect(page).toHaveURL(/\/admin$/)
    await expect(page.getByRole('heading', { name: /command center/i })).toBeVisible()

    await page.goto('/dashboard')
    await expect(page).toHaveURL(/\/admin$/)
  })

  test('returning shelters skip the welcome checklist', async ({ page }) => {
    const shelter = await createAuthOrg('shelter')
    await createDog(shelter.id)

    await login(page, shelter.email, shelter.password)

    await expect(page).toHaveURL(/\/dashboard$/)
  })

  test('returning rescues skip the welcome checklist', async ({ page }) => {
    const rescue = await createAuthOrg('rescue')
    await createCriteria(rescue.id)

    await login(page, rescue.email, rescue.password)

    await expect(page).toHaveURL(/\/dashboard\/rescue$/)
  })
})

async function postRegistration(
  request: APIRequestContext,
  overrides: Partial<Record<'user_id' | 'email', string>> = {}
) {
  const userId = overrides.user_id ?? randomUUID()
  return request.post('/api/register', {
    data: {
      user_id: userId,
      name: '[TEST] Registration Security Org',
      email: overrides.email ?? `registration-${randomUUID()}@dogsrun-test.local`,
      city: 'Philadelphia',
      state: 'PA',
      type: 'shelter',
      tax_doc_path: `${userId}/501c3.pdf`,
    },
  })
}
