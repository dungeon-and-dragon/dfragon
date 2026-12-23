import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test, { type TestContext } from 'node:test'
import { createDatabaseAccountStore, createDatabaseClient } from '@dfragon/database'
import { CatalogService } from '@dfragon/server-core/application/character-catalog/index.js'
import { createDiscordOAuth } from '../src/infrastructure/discord/index.js'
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
