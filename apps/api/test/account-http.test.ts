import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import test, { type TestContext } from 'node:test'
import {
  createDatabaseAccountStore,
  createDatabaseClient,
  createDatabaseSimulatorPresetStore
} from '@dfragon/database'
import { oathCrystalVariantsOf, oathSets } from '@dfragon/lib/equipment-variants'
import { CatalogService } from '@dfragon/server-core/application/character-catalog/index.js'
import { accountTokens, createDiscordOAuth } from '../src/infrastructure/discord/index.js'
import { type ApiHttpAppOptions, createApiHttpApp } from '../src/runtime/api-app.js'

const webOrigin = 'https://dfragon.example'
const redirectUri = `${webOrigin}/api/auth/discord/callback`
const syntheticAccessToken = 'synthetic-access-token'
const syntheticDiscordCode = 'synthetic-discord-code'
const testDatabasePort = process.env.DFRAGON_TEST_ACCOUNTS_PORT
const day = 24 * 60 * 60 * 1000

const profile = {
  username: 'sample-account',
  displayName: '샘플 계정',
  avatarUrl:
    'https://cdn.discordapp.com/avatars/123456789012345678/a_00000000000000000000000000000000.png'
}

async function startApi(t: TestContext, account?: ApiHttpAppOptions['account']) {
  const unused = async (): Promise<never> => assert.fail('계정 요청에서 Neople을 호출했다')
  const logs: string[] = []
  const { app } = await createApiHttpApp({
    account,
    search: { searchCharacters: unused },
    details: { fetchDetails: unused, catalog: new CatalogService(unused) },
    todayGrade: { fetchShopGrade: unused },
    writeAccessLog: (line) => logs.push(line)
  })
  t.after(() => app.close())
  await app.listen(0, '127.0.0.1')
  const origin = await app.getUrl()

  return {
    logs,
    request: (path: string, init?: RequestInit) =>
      fetch(`${origin}${path}`, { redirect: 'manual', ...init })
  }
}

function readCookie(response: Response, name: string, maxAge: number) {
  const header = response.headers.getSetCookie().find((entry) => entry.startsWith(`${name}=`))
  assert.ok(header)
  assert.match(header, /; Path=\//)
  assert.match(header, /; HttpOnly/)
  assert.match(header, /; Secure/)
  assert.match(header, /; SameSite=Lax/)
  assert.match(header, new RegExp(`; Max-Age=${maxAge}(;|$)`))
  assert.doesNotMatch(header, /; Domain=/)
  const cookie = header.split(';', 1)[0]
  assert.ok(cookie)

  return cookie
}

test('Discord 설정이 없는 API는 공개 상태를 제공하고 계정 경로를 열지 않는다', async (t) => {
  const { request } = await startApi(t)
  assert.equal((await request('/health')).status, 200)
  assert.equal((await request('/auth/session')).status, 404)
  assert.equal((await request('/auth/discord/start')).status, 404)
})

test('Discord 승인 URL은 기존 identify 승인을 재사용하고 state와 PKCE를 보낸다', () => {
  const oauth = createDiscordOAuth(
    { clientId: '123', clientSecret: 'synthetic-client-secret', redirectUri },
    async () => assert.fail('승인 URL 생성에서 Discord를 호출했다')
  )
  const state = 'synthetic-state'
  const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'
  const url = new URL(oauth.authorizeUrl(state, verifier))
  assert.equal(url.origin + url.pathname, 'https://discord.com/oauth2/authorize')
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    client_id: '123',
    response_type: 'code',
    scope: 'identify',
    prompt: 'none',
    redirect_uri: redirectUri,
    state,
    code_challenge: 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
    code_challenge_method: 'S256'
  })
})

test('Discord 응답의 토큰 또는 프로필이 잘못되면 세부 데이터 없이 공급자 실패를 반환한다', async () => {
  for (const [token, user] of [
    [{ token_type: 'Bot', access_token: syntheticAccessToken }, null],
    [{ token_type: 'Bearer', access_token: syntheticAccessToken }, { id: 'unexpected-id' }]
  ]) {
    const oauth = createDiscordOAuth(
      {
        clientId: '123',
        clientSecret: 'synthetic-client-secret',
        redirectUri
      },
      async (url) => Response.json(String(url).endsWith('/oauth2/token') ? token : user)
    )

    await assert.rejects(oauth.fetchProfile(syntheticDiscordCode, 'synthetic-verifier'), {
      message: 'discord',
      kind: 'discord'
    })
  }
})

test('Discord OAuth, 동의, PostgreSQL 세션 갱신, 로그아웃, 탈퇴를 API로 처리한다', {
  skip: testDatabasePort === undefined
}, async (t) => {
  const database = createDatabaseClient({
    host: '127.0.0.1',
    port: Number(testDatabasePort),
    database: 'discord_accounts_test',
    username: 'account_test',
    password: 'synthetic'
  })
  t.after(() => database.$disconnect())
  let now = Date.UTC(2026, 11, 23)
  const firstDiscordId = '123456789012345678'
  const secondDiscordId = '223456789012345678'
  let discordUserId = firstDiscordId
  let displayName = profile.displayName
  const verifiers: string[] = []
  let profileRequests = 0
  const repository = createDatabaseAccountStore(database)
  const discord = createDiscordOAuth(
    {
      clientId: '123',
      clientSecret: 'synthetic-client-secret',
      redirectUri
    },
    async (url, init) => {
      assert.equal(init?.redirect, 'error')
      if (url === 'https://discord.com/api/v10/oauth2/token') {
        assert.equal(init.method, 'POST')
        const body = init.body
        assert.ok(body instanceof URLSearchParams)
        assert.equal(body.get('grant_type'), 'authorization_code')
        assert.equal(body.get('redirect_uri'), redirectUri)
        assert.equal(body.get('code'), syntheticDiscordCode)
        const verifier = body.get('code_verifier')
        assert.ok(verifier)
        verifiers.push(verifier)
        const authorization = new Headers(init.headers).get('Authorization')
        assert.equal(
          authorization,
          `Basic ${Buffer.from('123:synthetic-client-secret').toString('base64')}`
        )

        return Response.json({ token_type: 'Bearer', access_token: syntheticAccessToken })
      }
      assert.equal(url, 'https://discord.com/api/v10/users/@me')
      assert.equal(new Headers(init.headers).get('Authorization'), `Bearer ${syntheticAccessToken}`)
      profileRequests += 1

      return Response.json({
        id: discordUserId,
        username: profile.username,
        global_name: displayName,
        avatar: 'a_00000000000000000000000000000000'
      })
    }
  )
  const { request, logs } = await startApi(t, {
    repository,
    discord,
    webOrigin,
    now: () => new Date(now)
  })
  const returnTo = '/characters/cain/sample?tab=equipment#details'
  const consent = { termsAccepted: true, privacyAcknowledged: true }

  async function startLogin() {
    const result = await request(`/auth/discord/start?returnTo=${encodeURIComponent(returnTo)}`)
    assert.equal(result.status, 302)
    assert.equal(result.headers.get('cache-control'), 'no-store')
    assert.equal(result.headers.get('referrer-policy'), 'no-referrer')
    const cookie = readCookie(result, '__Host-dfragon-discord-login', 600)
    const url = new URL(result.headers.get('location') ?? '')
    assert.equal(url.origin + url.pathname, 'https://discord.com/oauth2/authorize')
    assert.equal(url.searchParams.get('scope'), 'identify')
    assert.equal(url.searchParams.get('response_type'), 'code')
    assert.equal(url.searchParams.get('redirect_uri'), redirectUri)
    assert.equal(url.searchParams.get('code_challenge_method'), 'S256')
    const state = url.searchParams.get('state')

    return {
      cookie,
      challenge: url.searchParams.get('code_challenge'),
      callback: `/auth/discord/callback?state=${state}&iss=https%3A%2F%2Fdiscord.com`,
      success: `/auth/discord/callback?state=${state}&iss=https%3A%2F%2Fdiscord.com&code=${syntheticDiscordCode}`
    }
  }

  const write = (
    path: string,
    method: string,
    cookie: string,
    body?: unknown,
    origin = webOrigin
  ) =>
    request(path, {
      method,
      headers: { Cookie: cookie, Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
  const read = (path: string, cookie: string) => request(path, { headers: { Cookie: cookie } })

  for (const target of [
    'https://other.example/',
    '//other.example',
    '/\\other.example',
    '/a/..//other.example'
  ]) {
    assert.equal(
      (await request(`/auth/discord/start?returnTo=${encodeURIComponent(target)}`)).status,
      400
    )
  }
  const expired = await startLogin()
  now += 600_000
  assert.equal((await read(expired.success, expired.cookie)).status, 400)
  assert.equal(profileRequests, 0)

  const declined = await startLogin()
  const declinedResult = await read(`${declined.callback}&error=access_denied`, declined.cookie)
  assert.equal(declinedResult.status, 303)
  assert.equal(declinedResult.headers.get('Location'), webOrigin + returnTo)
  assert.equal((await read(declined.success, declined.cookie)).status, 400)
  assert.equal(profileRequests, 0)

  const first = await startLogin()
  const otherBrowser = await startLogin()
  assert.equal((await request(first.success)).status, 400)
  assert.equal(
    (
      await request(first.success, {
        method: 'HEAD',
        headers: { Cookie: first.cookie, Origin: webOrigin }
      })
    ).status,
    404
  )
  assert.equal((await read(first.success, otherBrowser.cookie)).status, 400)
  assert.equal(
    (await read(first.success.replace('&iss=https%3A%2F%2Fdiscord.com', ''), first.cookie)).status,
    400
  )
  assert.equal(
    (await read(first.success.replace('discord.com', 'other.example'), first.cookie)).status,
    400
  )
  assert.equal((await read(`${first.success}&state=duplicate`, first.cookie)).status, 400)
  assert.equal(profileRequests, 0)

  const callbacks = await Promise.all([
    read(first.success, first.cookie),
    read(first.success, first.cookie)
  ])
  assert.deepEqual(callbacks.map(({ status }) => status).sort(), [303, 400])
  const pending = callbacks.find(({ status }) => status === 303)
  assert.ok(pending)
  assert.equal(pending.headers.get('Location'), `${webOrigin}/account/consent`)
  assert.equal(pending.headers.get('Referrer-Policy'), 'no-referrer')
  assert.equal(profileRequests, 1)
  const [verifier] = verifiers
  assert.ok(verifier)
  assert.equal(createHash('sha256').update(verifier).digest('base64url'), first.challenge)
  const pendingCookie = readCookie(pending, '__Host-dfragon-signup', 600)
  assert.ok(
    pending.headers.getSetCookie().every((cookie) => !cookie.startsWith('__Host-dfragon-session='))
  )
  const pendingDetail = await (await read('/auth/consent', pendingCookie)).json()
  const firstSignupId = pendingDetail.signupId
  assert.equal(typeof firstSignupId, 'string')
  assert.deepEqual(pendingDetail, { signupId: firstSignupId, profile, returnTo })
  const firstConsent = { ...consent, signupId: firstSignupId }
  assert.equal(
    (await write('/auth/consent', 'POST', pendingCookie, firstConsent, 'https://other.example'))
      .status,
    403
  )
  assert.equal(
    (
      await write('/auth/consent', 'POST', pendingCookie, {
        termsAccepted: true,
        signupId: firstSignupId
      })
    ).status,
    400
  )
  assert.equal((await write('/auth/consent', 'POST', pendingCookie, consent)).status, 400)
  assert.equal(await database.account.count(), 0)
  assert.equal(await database.accountSession.count(), 0)

  discordUserId = secondDiscordId
  const differentLogin = await startLogin()
  const differentSignup = await read(differentLogin.success, differentLogin.cookie)
  const differentCookie = readCookie(differentSignup, '__Host-dfragon-signup', 600)
  const differentDetail = await (await read('/auth/consent', differentCookie)).json()
  const secondSignupId = differentDetail.signupId
  assert.equal(typeof secondSignupId, 'string')
  assert.notEqual(secondSignupId, firstSignupId)
  assert.equal((await write('/auth/consent', 'POST', differentCookie, firstConsent)).status, 400)
  assert.equal(
    (await write('/auth/consent/cancel', 'POST', differentCookie, { signupId: firstSignupId }))
      .status,
    400
  )
  assert.equal(await database.account.count(), 0)
  assert.equal(await database.discordPendingSignup.count(), 2)
  assert.equal(
    (await write('/auth/consent/cancel', 'POST', differentCookie, { signupId: secondSignupId }))
      .status,
    200
  )

  const pendingSignupToCancel = { signupId: firstSignupId }
  assert.equal(
    (
      await write(
        '/auth/consent/cancel',
        'POST',
        pendingCookie,
        pendingSignupToCancel,
        'https://other.example'
      )
    ).status,
    403
  )
  assert.equal(await database.discordPendingSignup.count(), 1)

  const cancelled = await write(
    '/auth/consent/cancel',
    'POST',
    pendingCookie,
    pendingSignupToCancel
  )
  assert.equal(cancelled.status, 200)
  assert.deepEqual(await cancelled.json(), { returnTo })
  assert.equal(await database.discordPendingSignup.count(), 0)
  assert.equal((await write('/auth/consent', 'POST', pendingCookie, firstConsent)).status, 400)
  assert.equal(await database.account.count(), 0)

  async function registerNewAccount() {
    const signup = await startLogin()
    const confirmation = await read(signup.success, signup.cookie)
    const cookie = readCookie(confirmation, '__Host-dfragon-signup', 600)
    const details = await (await read('/auth/consent', cookie)).json()
    const body = { ...consent, signupId: details.signupId }
    const confirmed = await write('/auth/consent', 'POST', cookie, body)
    assert.equal(confirmed.status, 200)
    assert.deepEqual(await confirmed.json(), { returnTo })
    assert.equal((await write('/auth/consent', 'POST', cookie, body)).status, 400)

    return confirmed
  }
  discordUserId = firstDiscordId
  const confirmed = await registerNewAccount()
  const firstSession = readCookie(confirmed, '__Host-dfragon-session', 2_592_000)
  const storedAccount = await database.account.findUniqueOrThrow({
    where: { discordUserId: firstDiscordId }
  })
  const id = storedAccount.id.toString()
  assert.equal(storedAccount.termsAcceptedAt.getTime(), now)
  assert.equal(storedAccount.privacyAcknowledgedAt.getTime(), now)
  const session = await database.accountSession.findFirstOrThrow()
  assert.equal(
    session.tokenHash,
    createHash('sha256')
      .update(firstSession.split('=')[1] ?? '')
      .digest('base64url')
  )
  assert.deepEqual(await (await read('/auth/session', firstSession)).json(), {
    account: { id, ...profile }
  })

  now += 29 * day
  const refreshed = await read('/auth/session', firstSession)
  assert.equal(refreshed.headers.get('Cache-Control'), 'no-store')
  assert.equal(readCookie(refreshed, '__Host-dfragon-session', 2_592_000), firstSession)
  const renewedSession = await database.accountSession.findUniqueOrThrow({
    where: { tokenHash: session.tokenHash }
  })
  assert.equal(renewedSession.expiresAt.getTime(), now + 30 * day)
  now += 30 * day
  assert.deepEqual(await (await read('/auth/session', firstSession)).json(), { account: null })

  displayName = '🌱'.repeat(17)
  async function loginExisting() {
    const login = await startLogin()
    const loggedIn = await read(login.success, login.cookie)
    assert.equal(loggedIn.headers.get('Location'), webOrigin + returnTo)

    return readCookie(loggedIn, '__Host-dfragon-session', 2_592_000)
  }
  const secondSession = await loginExisting()
  const thirdSession = await loginExisting()
  assert.deepEqual(await (await read('/auth/session', secondSession)).json(), {
    account: { id, ...profile, displayName }
  })
  assert.equal(await database.account.count(), 1)
  assert.equal((await write('/auth/logout', 'POST', secondSession, undefined, 'null')).status, 403)
  assert.equal((await write('/auth/logout', 'POST', secondSession)).status, 400)
  const accountToDelete = { accountId: id }
  const loggedOut = await write('/auth/logout', 'POST', secondSession, accountToDelete)
  assert.equal(loggedOut.status, 204)
  assert.deepEqual(loggedOut.headers.getSetCookie(), [])
  const afterLogout = await read('/auth/session', secondSession)
  assert.deepEqual(await afterLogout.json(), { account: null })
  assert.equal(readCookie(afterLogout, '__Host-dfragon-session', 0), '__Host-dfragon-session=')
  assert.equal(
    (await write('/auth/account/delete', 'POST', secondSession, accountToDelete)).status,
    401
  )

  const anotherDevice = await loginExisting()
  discordUserId = secondDiscordId
  const secondAccountSignup = await registerNewAccount()
  const secondAccountSession = readCookie(secondAccountSignup, '__Host-dfragon-session', 2_592_000)
  const otherAccount = await database.account.findUniqueOrThrow({
    where: { discordUserId: secondDiscordId }
  })
  const otherAccountId = otherAccount.id.toString()
  const staleLogout = await write('/auth/logout', 'POST', secondAccountSession, accountToDelete)
  assert.equal(staleLogout.status, 401)
  assert.equal((await staleLogout.json()).error.code, 'ACCOUNT_SESSION_REQUIRED')
  assert.deepEqual(staleLogout.headers.getSetCookie(), [])
  const currentAccount = await read('/auth/session', secondAccountSession)
  assert.equal((await currentAccount.json()).account.id, otherAccountId)
  assert.equal(
    (await write('/auth/account/delete', 'POST', secondAccountSession, accountToDelete)).status,
    401
  )
  assert.equal((await write('/auth/account/delete', 'POST', thirdSession)).status, 400)
  assert.equal(await database.account.count(), 2)
  assert.equal(await database.accountSession.count(), 3)
  assert.equal(
    (
      await write('/auth/account/delete', 'POST', secondAccountSession, {
        accountId: otherAccountId
      })
    ).status,
    204
  )
  assert.equal(
    (
      await write(
        '/auth/account/delete',
        'POST',
        thirdSession,
        accountToDelete,
        'https://other.example'
      )
    ).status,
    403
  )
  assert.equal(await database.accountSession.count(), 2)
  const withdrew = await write('/auth/account/delete', 'POST', thirdSession, accountToDelete)
  assert.equal(withdrew.status, 204)
  assert.deepEqual(withdrew.headers.getSetCookie(), [])
  assert.equal(await database.account.count(), 0)
  assert.equal(await database.accountSession.count(), 0)
  const afterWithdrawal = await read('/auth/session', anotherDevice)
  assert.deepEqual(await afterWithdrawal.json(), { account: null })
  assert.equal(readCookie(afterWithdrawal, '__Host-dfragon-session', 0), '__Host-dfragon-session=')
  assert.ok(logs.some((line) => line.includes('/auth/discord/callback')))
  for (const line of logs) {
    assert.ok(!line.includes(syntheticDiscordCode))
    assert.ok(!line.includes(syntheticAccessToken))
    assert.ok(!line.includes(profile.username))
    assert.ok(!line.includes(first.callback.split('state=')[1]?.split('&')[0] ?? 'missing-state'))
    assert.ok(!line.includes(firstSession.split('=')[1] ?? 'missing-session'))
  }
})

const presetPath = '/account/simulator-presets/cain/sample'
const weapon = {
  reinforce: 20,
  amplified: true,
  enchantId: 'lab:WEAPON:dealer:0123456789abcdef',
  variantId: null,
  tune: 3,
  potency: null,
  release: null
}
const presetChanges = {
  version: 1,
  equipmentSet: null,
  equipment: { WEAPON: weapon },
  slotItems: { title: 'lab:title:0123456789abcdef' },
  avatarPreset: 'best',
  buffLevel: 20,
  switchingEquipment: 12,
  oath: { set: null, body: null, crystals: { 10: { variantId: null, tune: 3 } }, upgrade: null },
  oathSetOption: null,
  platinumLevels: { title: null, creature: null, weaponAvatar: null },
  skillLevels: { 42: 10 },
  skillUpgrades: { evolution: {}, enhancement: {} }
}
const unused = async (): Promise<never> => assert.fail('예상하지 않은 계정 작업')
const unusedDiscord = { authorizeUrl: () => assert.fail('Discord 요청'), fetchProfile: unused }

function presetApi(request: Awaited<ReturnType<typeof startApi>>['request'], cookie: string) {
  async function checked(path: string, init: RequestInit, status: number) {
    const result = await request(path, init)
    assert.equal(result.headers.get('Cache-Control'), 'no-store')
    assert.equal(result.status, status, path)

    return result
  }

  return {
    async list(accountId: string | undefined, status = 200, path = presetPath) {
      const headers = new Headers({ Cookie: cookie })
      if (accountId !== undefined) {
        headers.set('X-DFragon-Account-Id', accountId)
      }
      const result = await checked(path, { headers }, status)

      return result.json()
    },
    post(path: string, body: unknown, status: number, origin = webOrigin) {
      const headers = { Cookie: cookie, Origin: origin, 'Content-Type': 'application/json' }

      return checked(
        presetPath + path,
        { method: 'POST', headers, body: JSON.stringify(body) },
        status
      )
    }
  }
}

test('프리셋은 세션과 요청 계정, Origin을 확인하고 허용한 형식과 크기만 저장한다', async (t) => {
  const token = 'S'.repeat(43)
  const accountId = '7'
  const saved: unknown[] = []
  const { request } = await startApi(t, {
    webOrigin,
    discord: unusedDiscord,
    repository: {
      refreshSession: async (hash, _now, _expiresAt, expectedId) =>
        hash === accountTokens.hash(token) && expectedId === accountId
          ? { id: 7n, ...profile }
          : null,
      saveLoginRequest: unused,
      consumeLoginRequest: unused,
      loginExistingAccount: unused,
      savePendingSignup: unused,
      findPendingSignup: unused,
      cancelSignup: unused,
      completeSignup: unused,
      revokeSession: unused,
      deleteAccount: unused
    },
    simulatorPresets: {
      save: async (slot, changes, name) => {
        saved.push({ slot, changes, name })
      },
      list: unused,
      rename: unused,
      delete: unused
    }
  })
  const api = presetApi(request, `__Host-dfragon-session=${token}`)
  const guest = presetApi(request, '')
  const input = { accountId, changes: presetChanges }
  await guest.list(accountId, 401)
  await guest.post('/1', input, 401)
  await api.list(undefined, 401)
  await api.list('8', 401)
  await api.list(accountId, 400, '/account/simulator-presets/unknown/sample')
  await api.post('/1', { ...input, accountId: '8' }, 401)
  await api.post('/1', input, 403, 'https://other.example')
  await api.post('/1/rename', { accountId, name: '수정' }, 403, 'null')
  await api.post('/1/delete', { accountId }, 403, '')
  await api.post('/1', { changes: presetChanges }, 400)
  await api.post('/1/delete', input, 400)
  await api.post('/1/rename', { accountId }, 400)
  for (const path of ['/0', '/4', '/01', '/1.5']) {
    await api.post(path, input, 400)
  }
  await api.post('/4/rename', { accountId, name: '입력' }, 400)
  await api.post('/0/delete', { accountId }, 400)
  const tooLong = '가'.repeat(21)
  await api.post('/1', { ...input, name: tooLong }, 400)
  await api.post('/1/rename', { accountId, name: tooLong }, 400)
  await api.post('/1', { ...input, name: ' '.repeat(16 * 1024) }, 400)
  const skillLevels = Object.fromEntries(Array.from({ length: 2000 }, (_, key) => [key, 10]))
  await api.post('/1', { accountId, changes: { ...presetChanges, skillLevels } }, 400)
  const [set, otherSet] = oathSets()
  assert.ok(set && otherSet)
  const primeval = oathCrystalVariantsOf(set.setId).find(({ rarity }) => rarity === '태초')
  const otherCrystal = oathCrystalVariantsOf(otherSet.setId).find(({ rarity }) => rarity === '태초')
  assert.ok(primeval && otherCrystal)
  const crystal = { variantId: primeval.id, tune: 0 }
  const foreignCrystal = { variantId: otherCrystal.id, tune: 0 }
  const oath = { ...presetChanges.oath, set: set.setId }
  for (const patch of [
    { version: 2 },
    { unknown: true },
    { equipment: { UNKNOWN: weapon } },
    { equipment: { WEAPON: { ...weapon, unknown: true } } },
    { equipment: { WEAPON: { ...weapon, reinforce: 100 } } },
    { equipment: { WEAPON: { ...weapon, release: 101 } } },
    { equipment: { WEAPON: { ...weapon, tune: -1 } } },
    { equipment: { WEAPON: { ...weapon, amplified: 1 } } },
    { slotItems: { ring: 'lab:title:0123456789abcdef' } },
    { oath: { ...presetChanges.oath, crystals: { 11: { variantId: null, tune: 1 } } } },
    { oath: { ...presetChanges.oath, crystals: { 0: { variantId: null, tune: 4 } } } },
    { oath: { ...oath, crystals: { 0: { ...crystal, tune: 1 } } } },
    { oath: { ...oath, crystals: { 0: crystal, 1: crystal, 2: crystal, 3: crystal } } },
    { oath: { ...oath, crystals: { 0: foreignCrystal } } },
    { oath: { ...presetChanges.oath, crystals: { 0: crystal, 1: foreignCrystal } } },
    { oath: { ...presetChanges.oath, upgrade: [{ step: 2, option: 'unknown' }] } },
    { buffLevel: 34 },
    { switchingEquipment: 13 },
    { switchingEquipment: null, legendarySwitching: 13 },
    { switchingEquipment: 2, legendarySwitching: 11 },
    { artifacts: { PURPLE: null } },
    { buffPlatinum: { HEADGEAR: null } },
    { avatarEmblems: [{ slotId: 'HEADGEAR', slotNo: 0, optionId: null }] },
    { avatarEmblems: [{ slotId: 'UNKNOWN', slotNo: 1, optionId: null }] },
    { avatarEmblems: [{ slotId: 'HEADGEAR', slotNo: 3, optionId: null }] },
    { avatarEmblems: [{ slotId: 'JACKET', slotNo: 4, optionId: null }] },
    { skillLevels: { 42: 1000 } },
    { skillLevels: { ['__proto__']: 1 } },
    { skillUpgrades: { evolution: { 42: 3 }, enhancement: {} } }
  ]) {
    await api.post('/1', { accountId, changes: { ...presetChanges, ...patch } }, 400)
  }
  const changes = {
    ...presetChanges,
    equipment: { WEAPON: { ...weapon, reinforce: 21 } },
    avatarEmblems: [
      { slotId: 'HEADGEAR', slotNo: 1, optionId: null },
      { slotId: 'JACKET', slotNo: 3, optionId: null },
      { slotId: 'AURORA', slotNo: 2, optionId: null }
    ],
    buffPlatinum: { JACKET: 'muse' },
    artifacts: { GREEN: 'pending-green', RED: null },
    switchingEquipment: 2,
    legendarySwitching: 10,
    oath: { ...oath, crystals: { 0: crystal, 1: crystal, 2: crystal } }
  }
  await api.post('/1', { accountId, changes, name: '  ' }, 204)
  assert.deepEqual(saved, [
    {
      slot: { accountId: 7n, serverId: 'cain', characterId: 'sample', slotNo: 1 },
      changes,
      name: null
    }
  ])
})

test('PostgreSQL 프리셋을 계정별로 저장, 덮어쓰기, 별명 수정, 삭제한다', {
  skip: testDatabasePort === undefined
}, async (t) => {
  const database = createDatabaseClient({
    host: '127.0.0.1',
    port: Number(testDatabasePort),
    database: 'discord_accounts_test',
    username: 'account_test',
    password: 'synthetic'
  })
  const accounts: bigint[] = []
  t.after(async () => {
    try {
      await database.account.deleteMany({ where: { id: { in: accounts } } })
    } finally {
      await database.$disconnect()
    }
  })
  const { request } = await startApi(t, {
    webOrigin,
    discord: unusedDiscord,
    repository: createDatabaseAccountStore(database),
    simulatorPresets: createDatabaseSimulatorPresetStore(database)
  })
  async function signIn() {
    const token = accountTokens.random()
    const account = await database.account.create({
      data: {
        ...profile,
        discordUserId: randomUUID(),
        termsAcceptedAt: new Date(),
        privacyAcknowledgedAt: new Date(),
        sessions: {
          create: { tokenHash: accountTokens.hash(token), expiresAt: new Date(Date.now() + day) }
        }
      }
    })
    accounts.push(account.id)

    return { id: account.id.toString(), api: presetApi(request, `__Host-dfragon-session=${token}`) }
  }
  const { id: accountId, api } = await signIn()
  const other = await signIn()
  assert.deepEqual(await api.list(accountId), { presets: [] })
  for (const slotNo of [3, 2, 1]) {
    await api.post(
      `/${slotNo}`,
      { accountId, changes: presetChanges, name: `  별명 ${slotNo}  ` },
      204
    )
  }
  assert.deepEqual(await other.api.list(other.id), { presets: [] })
  await other.api.list(accountId, 401)
  await other.api.post('/2/rename', { accountId, name: '다른 계정' }, 401)
  await other.api.post('/2/delete', { accountId }, 401)
  await other.api.post('/2/rename', { accountId: other.id, name: '다른 계정' }, 404)
  await other.api.post('/2/delete', { accountId: other.id }, 404)
  await other.api.post('/2', { accountId: other.id, changes: presetChanges }, 204)

  const changes = { ...presetChanges, buffLevel: 21 }
  await api.post('/2', { accountId, changes }, 204)
  const name = '가'.repeat(20)
  await api.post('/1/rename', { accountId, name: ` ${name} ` }, 204)
  await api.post('/3/rename', { accountId, name: '  ' }, 204)
  const { presets } = await api.list(accountId)
  const expected = [
    { slotNo: 1, name, changes: presetChanges },
    { slotNo: 2, name: '별명 2', changes },
    { slotNo: 3, name: null, changes: presetChanges }
  ]
  for (const preset of presets) {
    assert.equal(new Date(preset.updatedAt).toISOString(), preset.updatedAt)
  }
  assert.deepEqual(
    presets,
    expected.map((item, index) => ({ ...item, updatedAt: presets[index].updatedAt }))
  )
  await api.post('/2/delete', { accountId }, 204)
  assert.deepEqual(await api.list(accountId), { presets: [presets[0], presets[2]] })
  const { presets: otherRows } = await other.api.list(other.id)
  assert.deepEqual(otherRows, [
    { slotNo: 2, name: null, changes: presetChanges, updatedAt: otherRows[0].updatedAt }
  ])
})
