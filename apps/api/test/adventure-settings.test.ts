import assert from 'node:assert/strict'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import test, { type TestContext } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import {
  type AdventureCharacterVisibility,
  type DatabaseClient,
  createDatabaseAccountStore,
  createDatabaseAdventureSettingsStore,
  createDatabaseAdventureVerificationStore,
  createDatabaseClient,
  countTimelineSyncRequests,
  readAdventureNames,
  readPublicAdventureCharacterKeys,
  recordCharacter,
  recordCharacterBasic,
  recordCharacterScore,
  recordContentClearPopulation,
  recordContentClears,
  saveEpicSoulEquipment
} from '@dfragon/database'
import { DatabaseClearStatsRepository } from '@dfragon/server-core/infrastructure/database/index.js'
import { CatalogService } from '@dfragon/server-core/application/character-catalog/index.js'
import {
  DatabaseAdventureGuildRepository,
  DatabaseRankingStatsRepository,
  createAdventureSettingsRepository
} from '../src/infrastructure/database/index.js'
import type { FetchVerificationEquipment } from '../src/application/adventure-verification/ports.js'
import { createApiHttpApp } from '../src/runtime/api-app.js'

const databasePort = process.env.DFRAGON_TEST_ADVENTURE_SETTINGS_PORT
const origin = 'https://dfragon.example'
const accountPath = '/account/adventures'
const webOrigin = origin
const gear = [
  'WEAPON',
  'JACKET',
  'SHOULDER',
  'PANTS',
  'SHOES',
  'WAIST',
  'AMULET',
  'WRIST',
  'RING',
  'SUPPORT',
  'MAGIC_STON',
  'EARRING'
]
const equipmentSnapshot = Object.fromEntries(gear.map((slot) => [slot, `fixture-${slot}`]))

interface BrowserAccount {
  id: bigint
  cookie: string
}

function database(t: TestContext) {
  const client = createDatabaseClient({
    host: '127.0.0.1',
    port: Number(databasePort),
    database: 'adventure_settings_test',
    username: 'account_test',
    password: 'synthetic'
  })
  t.after(() => client.$disconnect())

  return client
}

async function user(client: DatabaseClient) {
  const token = randomBytes(32).toString('base64url')
  const tokenHash = createHash('sha256').update(token).digest('base64url')
  const expiresAt = new Date(Date.now() + 86_400_000)
  const account = await client.account.create({
    data: {
      discordUserId: randomUUID(),
      username: 'fixture',
      displayName: '합성',
      termsAcceptedAt: new Date(),
      privacyAcknowledgedAt: new Date(),
      sessions: { create: { tokenHash, expiresAt } }
    }
  })

  return { id: account.id, cookie: `__Host-dfragon-session=${token}` }
}

async function enroll(client: DatabaseClient, adventureName: string, characterName: string) {
  const identity = { serverId: 'cain', characterId: randomUUID(), characterName }
  await recordCharacterBasic(client, {
    ...identity,
    adventureName,
    level: 115,
    jobId: 'fixture-dealer',
    jobGrowId: 'fixture-grow',
    jobName: '귀검사(남)',
    jobGrowName: '眞 웨펀마스터',
    fame: 80_000,
    guildId: 'g-fixture',
    guildName: '샘플 길드'
  })
  const stored = await client.character.findUniqueOrThrow({
    where: {
      serverId_characterId: { serverId: identity.serverId, characterId: identity.characterId }
    }
  })

  return { ...identity, adventureId: stored.adventureId }
}

async function claim(
  client: DatabaseClient,
  accountId: bigint,
  adventureName: string,
  member: Awaited<ReturnType<typeof enroll>>
) {
  const repository = createDatabaseAdventureVerificationStore(client)
  const adventure = await client.adventure.findUniqueOrThrow({
    where: { id: member.adventureId },
    include: { owner: true }
  })
  const id = randomUUID()
  const issued = await repository.issue(id, accountId, adventure, [
    {
      ...member,
      jobName: '검신',
      fame: 80_000,
      equipmentSnapshot,
      slots: ['WEAPON']
    }
  ])
  assert.equal(issued.kind, 'issued')
  const attempt = await repository.reserveAttempt(id, accountId)
  assert.equal(attempt.kind, 'reserved')
  const result = await repository.claim({
    id,
    accountId,
    adventureId: member.adventureId,
    attemptCount: 1,
    observedAdventureName: adventureName
  })
  assert.equal(result.kind, 'claimed')
}

async function startApi(
  t: TestContext,
  client: DatabaseClient,
  fetchEquipment?: FetchVerificationEquipment
) {
  const unused = async (): Promise<never> => assert.fail('테스트에서 외부 공급자를 호출하지 않는다')
  const { app } = await createApiHttpApp({
    search: { searchCharacters: unused },
    details: { fetchDetails: unused, catalog: new CatalogService(unused) },
    todayGrade: { fetchShopGrade: unused },
    account: {
      repository: createDatabaseAccountStore(client),
      discord: { authorizeUrl: () => assert.fail('Discord 요청'), fetchProfile: unused },
      webOrigin
    },
    adventureVerification:
      fetchEquipment !== undefined
        ? { repository: createDatabaseAdventureVerificationStore(client), fetchEquipment }
        : undefined,
    adventureGuild: new DatabaseAdventureGuildRepository(client),
    rankingStats: new DatabaseRankingStatsRepository(client),
    clearStats: new DatabaseClearStatsRepository(client),
    adventureSettings: createAdventureSettingsRepository(client, false),
    writeAccessLog: () => undefined
  })
  t.after(() => app.close())
  await app.listen(0, '127.0.0.1')
  const api = await app.getUrl()

  return (
    path: string,
    browser?: BrowserAccount,
    body?: Record<string, unknown>,
    requestOrigin = webOrigin,
    getAccountId: string | null | undefined = browser?.id.toString()
  ) => {
    const headers = new Headers()
    if (browser !== undefined) {
      headers.set('Cookie', browser.cookie)
    }

    if (body !== undefined) {
      headers.set('Origin', requestOrigin)
      headers.set('Content-Type', 'application/json')

      return fetch(api + path, {
        method: 'POST',
        headers,
        body: JSON.stringify({ accountId: browser?.id.toString(), ...body })
      })
    }

    if (path.startsWith(accountPath) && getAccountId != null) {
      headers.set('X-DFragon-Account-Id', getAccountId)
    }

    return fetch(api + path, { headers })
  }
}

function characterIds(response: { characters: { characterId: string }[] }) {
  return response.characters.map(({ characterId }) => characterId).sort()
}

test('공개 시즌 활동은 공개 캐릭터의 저장된 집계만 반환하고 숨기면 다음 조회부터 제외한다', {
  skip: databasePort === undefined
}, async (t) => {
  const client = database(t)
  const owner = await user(client)
  const visitor = await user(client)
  const name = `활동-${randomUUID().slice(0, 8)}`
  const visible = await enroll(client, name, '공개 캐릭터')
  const hidden = await enroll(client, name, '숨긴 캐릭터')
  const pending = await enroll(client, name, '소속 확인 중 캐릭터')
  const { adventureId } = visible
  const identity = ({ serverId, characterId }: typeof visible) => ({ serverId, characterId })
  const visibleKey = identity(visible)
  const hiddenKey = identity(hidden)
  const pendingKey = identity(pending)

  await claim(client, owner.id, name, visible)
  await client.adventureHiddenCharacter.create({ data: { adventureId, ...hiddenKey } })
  const observedAt = new Date()
  await client.adventurePendingMembership.create({
    data: { adventureId, ...pendingKey, observedName: name, observedAt }
  })

  const occurredAt = new Date('2026-04-02T12:15:00+09:00')
  const releasedAt = new Date('2026-03-26T09:30:00+09:00')
  const hiddenLegionAt = new Date('2026-04-03T11:00:00+09:00')
  const previousSeasonAt = new Date('2025-12-15T13:00:00+09:00')
  const raidName = `합성 레이드 ${name}`
  const legionName = '합성 레기온'
  const raid = { code: 201, occurredAt, name: '레이드 클리어', raidName }
  const legion = { code: 209, occurredAt, name: '레기온 클리어', raidName: null }
  await client.timelineEvent.createMany({
    data: [
      { ...visibleKey, ...raid, data: {} },
      { ...hiddenKey, ...raid, code: 210, data: { hard: true } },
      { ...pendingKey, ...raid, data: {} },
      { ...visibleKey, ...legion, data: { regionName: legionName } },
      {
        ...hiddenKey,
        ...legion,
        occurredAt: hiddenLegionAt,
        data: { regionName: '숨긴 레기온 클리어' }
      },
      {
        ...visibleKey,
        ...raid,
        occurredAt: previousSeasonAt,
        data: {}
      }
    ]
  })
  await client.contentFirstClear.create({
    data: { kind: 'raid', name: raidName, firstClearedAt: releasedAt }
  })
  const countedItem = { occurredAt, code: 505, equipmentLevel: 115 }
  await client.timelineItemCount.createMany({
    data: [
      { ...visibleKey, ...countedItem, itemRarity: '에픽', count: 2 },
      { ...hiddenKey, ...countedItem, itemRarity: '태초', count: 3 },
      { ...pendingKey, ...countedItem, itemRarity: '태초', count: 5 }
    ]
  })
  const oath = { code: 550, occurredAt, name: '서약 획득', itemId: null, data: {} }
  await client.timelineItem.createMany({
    data: [
      { ...visibleKey, ...oath, itemName: '공개 서약', itemRarity: '에픽' },
      { ...hiddenKey, ...oath, itemName: '숨긴 서약', itemRarity: '태초' },
      {
        ...pendingKey,
        code: 401,
        occurredAt,
        name: '강화',
        itemName: '소속 확인 중인 장비',
        data: { before: 11, after: 12, result: true }
      }
    ]
  })

  const request = await startApi(t, client)
  const publicPath = `/public/adventures/${adventureId}`
  const ownedPath = `${accountPath}/${adventureId}`
  const getActivity = (browser?: BrowserAccount) => request(`${publicPath}/activity`, browser)
  const queuedBefore = await countTimelineSyncRequests(client)

  assert.deepEqual(await readPublicAdventureCharacterKeys(client, adventureId), [visibleKey])
  const response = await getActivity()
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('Cache-Control'), 'no-store')
  const activity = await response.json()
  const { seasons, ...aggregate } = activity
  for (const entry of seasons) {
    assert.deepEqual(Object.keys(entry).sort(), ['available', 'id', 'name', 'startsAt'])
  }
  assert.deepEqual(
    seasons
      .filter(({ available }: { available: boolean }) => available)
      .map(({ id }: { id: number }) => id),
    [10, 11]
  )
  const season = {
    id: 11,
    startsAt: '2026-03-25T21:00:00.000Z',
    endsAt: null,
    timelineStartsAt: '2026-03-25T21:00:00.000Z'
  }
  const emptySummary = {
    raids: [],
    legions: [],
    items: { legendary: 0, epic: 0, primeval: 0, mythic: 0 },
    oaths: { legendary: 0, epic: 0, primeval: 0 },
    enhancement: {
      attempts: 0,
      amplify: [],
      reinforce: [],
      amplifyBelow10: 0,
      reinforceBelow12: 0,
      refine: 0
    }
  }
  const releaseTime = releasedAt.toISOString()
  const expectedRaid = {
    name: raidName,
    raid: raidName,
    stage: null,
    count: 1,
    hard: 0,
    normal: 1,
    releasedAt: releaseTime
  }
  assert.deepEqual(aggregate, {
    season,
    summary: {
      ...emptySummary,
      raids: [expectedRaid],
      legions: [{ name: legionName, count: 1, releasedAt: null }],
      items: { ...emptySummary.items, epic: 2 },
      oaths: { ...emptySummary.oaths, epic: 1 }
    },
    days: [
      {
        date: '2026-04-02',
        raid: 1,
        legion: 1,
        item: 2,
        enhance: 0,
        primeval: false,
        mythic: false,
        highEnhancement: false,
        oath: 1,
        oathPrimeval: false
      }
    ]
  })
  for (const browser of [owner, visitor]) {
    const publicResponse = await getActivity(browser)
    assert.deepEqual(await publicResponse.json(), activity)
  }

  const older = await request(`${publicPath}/activity?season=10`)
  assert.equal(older.status, 200)
  const { season: olderSeason, summary: olderSummary } = await older.json()
  assert.equal(olderSeason.id, 10)
  assert.equal(olderSeason.endsAt, season.startsAt)
  assert.deepEqual(olderSummary.raids, [expectedRaid])
  for (const query of ['season=9', 'season=12', 'season=011', 'season=11&season=10']) {
    const invalid = await request(`${publicPath}/activity?${query}`)
    assert.equal(invalid.status, 400, query)
    assert.equal((await invalid.json()).error.code, 'INVALID_CHARACTER_QUERY')
  }
  assert.equal((await request('/public/adventures/9223372036854775807/activity')).status, 404)

  const owned = await request(`${ownedPath}/activity`, owner)
  assert.equal(owned.status, 200)
  const ownedActivity = await owned.json()
  assert.deepEqual(ownedActivity.summary.raids, [{ ...expectedRaid, count: 2, hard: 1 }])
  assert.deepEqual(
    ownedActivity.days.map(({ date }: { date: string }) => date),
    ['2026-04-02', '2026-04-03']
  )
  assert.equal(ownedActivity.days[0].primeval, true)
  assert.equal(ownedActivity.days[0].oathPrimeval, true)
  assert.ok(
    ownedActivity.seasons.some((entry: { backfill?: unknown }) => entry.backfill !== undefined)
  )
  const daysPath = 'activity/seasons/11/days'
  const ownedDays = await request(`${ownedPath}/${daysPath}`, owner)
  assert.equal(ownedDays.status, 200)
  const { days } = await ownedDays.json()
  assert.deepEqual(days[0].oaths.map(({ name }: { name: string }) => name).sort(), [
    '공개 서약',
    '숨긴 서약'
  ])
  for (const route of [daysPath, 'equipment', 'timeline', 'refresh']) {
    assert.equal((await request(`${publicPath}/${route}`)).status, 404, route)
    assert.equal((await request(`${ownedPath}/${route}`)).status, 401, route)
    assert.equal((await request(`${ownedPath}/${route}`, visitor)).status, 404, route)
  }
  for (const route of ['refresh', 'activity/seasons/11/backfill']) {
    assert.equal((await request(`${publicPath}/${route}`, visitor, {})).status, 404, route)
    assert.equal((await request(`${ownedPath}/${route}`, visitor, {})).status, 404, route)
  }
  const hideLast = await request(`${ownedPath}/characters`, owner, {
    targets: [visibleKey],
    visible: false
  })
  assert.equal(hideLast.status, 204)
  assert.deepEqual(await readPublicAdventureCharacterKeys(client, adventureId), [])
  const noVisible = await getActivity()
  assert.equal(noVisible.status, 200)
  const emptyActivity = { seasons, season, summary: emptySummary, days: [] }
  assert.deepEqual(await noVisible.json(), emptyActivity)
  const afterHide = await request(`${ownedPath}/activity`, owner)
  assert.deepEqual(await afterHide.json(), ownedActivity)

  await claim(client, visitor.id, name, visible)
  assert.equal((await request(`${ownedPath}/activity`, owner)).status, 404)
  const newOwnerActivity = await request(`${ownedPath}/activity`, visitor)
  assert.deepEqual(await newOwnerActivity.json(), ownedActivity)
  const afterTransfer = await getActivity()
  assert.deepEqual(await afterTransfer.json(), emptyActivity)
  const remove = await request(`${ownedPath}/characters`, visitor, {
    targets: [visibleKey],
    visibility: 'removed'
  })

  assert.equal(remove.status, 204)
  const afterRemoval = await getActivity()
  assert.deepEqual(await afterRemoval.json(), emptyActivity)
  const remaining = await (await request(`${ownedPath}/${daysPath}`, visitor)).json()
  assert.deepEqual(
    remaining.days[0].oaths.map(({ name }: { name: string }) => name),
    ['숨긴 서약']
  )
  const timeline = await (await request(`${ownedPath}/timeline?kind=clear`, visitor)).json()
  const timelineIds = timeline.items.map(({ characterId }: { characterId: string }) => characterId)
  assert.deepEqual([...new Set(timelineIds)], [hidden.characterId])
  assert.deepEqual(await countTimelineSyncRequests(client), queuedBefore)
})

test('방문자는 공개 기본 정보만 읽고 소유자는 내부 ID로 개인 설정과 타임라인 요청을 관리한다', {
  skip: databasePort === undefined
}, async (t) => {
  const client = database(t)
  const first = await user(client)
  const second = await user(client)
  const name = `설정-${randomUUID().slice(0, 8)}`
  const hero = await enroll(client, name, '기존 캐릭터')
  const other = await enroll(client, name, '공개 캐릭터')
  await recordCharacterScore(client, {
    ...other,
    job: null,
    kind: 'equipment',
    score: 123456,
    calculatedAt: new Date(),
    engine: { package: '1.0.0', rulesRev: 'fixture', bundleId: 'fixture' },
    approximate: null
  })
  await claim(client, first.id, name, hero)
  const request = await startApi(t, client)
  const id = hero.adventureId.toString()
  const ownedPath = `${accountPath}/${id}`
  const legacyPath = `/adventures/${encodeURIComponent(name)}`
  const publicPath = `/public/adventures/${id}/characters`
  assert.equal((await request(accountPath)).status, 401)
  const beforeStaleGet = await client.accountSession.findFirstOrThrow({
    where: { accountId: first.id }
  })
  for (const path of [
    accountPath,
    ...[
      'characters',
      'weekly',
      'equipment',
      'timeline',
      'activity',
      'activity/seasons/10/days',
      'refresh'
    ].map((route) => `${ownedPath}/${route}`)
  ]) {
    for (const expectedId of [second.id.toString(), null]) {
      const rejected = await request(path, first, undefined, webOrigin, expectedId)
      assert.equal(rejected.status, 401, path)
      assert.equal((await rejected.json()).error.code, 'ACCOUNT_SESSION_REQUIRED')
      assert.deepEqual(rejected.headers.getSetCookie(), [])
    }
  }
  const afterStaleGet = await client.accountSession.findUniqueOrThrow({
    where: { tokenHash: beforeStaleGet.tokenHash }
  })
  assert.deepEqual(afterStaleGet.expiresAt, beforeStaleGet.expiresAt)
  assert.equal((await request(`${ownedPath}/weekly`, second)).status, 404)
  assert.equal(
    (await request(`${ownedPath}/refresh`, first, {}, 'https://other.example')).status,
    403
  )
  assert.equal(
    (await request(`${ownedPath}/refresh`, second, { accountId: first.id.toString() })).status,
    401
  )
  const queuedBefore = await countTimelineSyncRequests(client)

  for (const path of [
    'weekly',
    'equipment',
    'timeline',
    'activity',
    'refresh',
    'activity/seasons/10/days'
  ]) {
    assert.equal((await request(`${legacyPath}/${path}`)).status, 404)
    assert.equal((await request(`${ownedPath}/${path}`, second)).status, 404)
  }
  for (const path of ['refresh', 'activity/seasons/10/backfill']) {
    assert.equal((await request(`${legacyPath}/${path}`, first, {})).status, 404)
    assert.equal((await request(`${ownedPath}/${path}`, second, {})).status, 404)
  }
  assert.deepEqual(await countTimelineSyncRequests(client), queuedBefore)

  const settingsKey = { accountId: first.id, adventureId: hero.adventureId }
  await client.adventureSettings.create({
    data: { ...settingsKey, defaultWeekly: false }
  })
  const legacyExclusion = {
    ...settingsKey,
    serverId: other.serverId,
    characterId: other.characterId
  }
  await client.adventureExcludedCharacter.create({ data: legacyExclusion })

  const settings = {
    alias: '본 계정',
    color: 'purple',
    defaultVisible: false,
    defaultWeekly: true
  }
  assert.equal((await request(`${ownedPath}/settings`, first, settings)).status, 204)
  const storedSettings = await client.adventureSettings.findUniqueOrThrow({
    where: { accountId_adventureId: settingsKey }
  })
  assert.equal(storedSettings.defaultWeekly, false)
  assert.equal((await request(`${accountPath}/order`, first, { adventureIds: [id] })).status, 204)
  const list = await request(accountPath, first)
  assert.equal(list.headers.get('Cache-Control'), 'no-store')
  assert.deepEqual(list.headers.getSetCookie(), [])
  assert.deepEqual(await list.json(), {
    adventures: [{ adventureId: id, adventureName: name, needsVerification: false, ...settings }]
  })
  const initial = await request(publicPath)
  assert.deepEqual(characterIds(await initial.json()), [hero.characterId, other.characterId].sort())

  const hidden = await request(`${ownedPath}/characters`, first, {
    targets: [{ serverId: hero.serverId, characterId: hero.characterId }],
    visible: false
  })
  assert.equal(hidden.status, 204)
  const publicCharacters = await (await request(publicPath)).json()
  assert.deepEqual(characterIds(publicCharacters), [other.characterId])
  assert.deepEqual(Object.keys(publicCharacters).sort(), [
    'adventureId',
    'adventureName',
    'characters'
  ])
  const [publicCharacter] = publicCharacters.characters
  assert.equal(publicCharacter.role, 'dealer')
  assert.equal(publicCharacter.score.value, 123456)
  for (const excluded of [
    'guildId',
    'guildName',
    'fetchedAt',
    'equipmentSet',
    'oathSet',
    'visible',
    'weekly'
  ]) {
    assert.equal(Object.hasOwn(publicCharacter, excluded), false, excluded)
  }
  const compatibility = await (await request(`${legacyPath}/characters`)).json()
  assert.deepEqual(characterIds(compatibility), [other.characterId])
  assert.equal(compatibility.characters[0].guildId, null)
  assert.equal(Object.hasOwn(compatibility.characters[0], 'equipmentSet'), true)
  assert.equal(Object.hasOwn(compatibility.characters[0], 'fetchedAt'), false)
  const firstLink = await request(
    `/public/adventures/by-character/${hero.serverId}/${hero.characterId}`
  )
  assert.deepEqual(await firstLink.json(), {
    adventureId: id,
    adventureName: name,
    hasVisibleCharacters: true
  })

  assert.equal(
    (
      await request(`${ownedPath}/characters`, first, {
        targets: [{ serverId: hero.serverId, characterId: hero.characterId }],
        weekly: false
      })
    ).status,
    204
  )
  assert.equal(
    (
      await request(`${ownedPath}/characters`, first, {
        targets: [{ serverId: other.serverId, characterId: other.characterId }],
        weekly: true
      })
    ).status,
    204
  )
  assert.deepEqual(await client.adventureExcludedCharacter.findMany({ where: settingsKey }), [
    legacyExclusion
  ])
  const firstWeekly = await (await request(`${ownedPath}/weekly`, first)).json()
  assert.deepEqual(characterIds(firstWeekly), [hero.characterId, other.characterId].sort())

  const newcomer = await enroll(client, name, '신규 캐릭터')
  assert.equal(newcomer.adventureId, hero.adventureId)
  const staged = await client.adventurePendingMembership.findUniqueOrThrow({
    where: {
      serverId_characterId: { serverId: newcomer.serverId, characterId: newcomer.characterId }
    }
  })
  assert.equal(staged.observedName, name)
  assert.deepEqual(
    characterIds(await (await request(`${ownedPath}/characters`, first)).json()),
    [hero.characterId, other.characterId].sort()
  )
  assert.equal(
    (
      await request(`${ownedPath}/characters`, first, {
        targets: [{ serverId: newcomer.serverId, characterId: newcomer.characterId }],
        visible: true
      })
    ).status,
    400
  )
  await recordCharacter(client, { ...hero, adventureName: name })
  const afterDiscovery = await (await request(`${ownedPath}/characters`, first)).json()
  assert.deepEqual(
    afterDiscovery.characters
      .map(
        ({
          characterId,
          weekly,
          visible
        }: {
          characterId: string
          weekly: boolean
          visible: boolean
        }) => [characterId, weekly, visible]
      )
      .sort(),
    [
      [hero.characterId, true, false],
      [other.characterId, true, true],
      [newcomer.characterId, true, false]
    ].sort()
  )
  assert.deepEqual(characterIds(await (await request(publicPath)).json()), [other.characterId])
  assert.equal(
    (await request(`${ownedPath}/characters`, first, { targets: 'all', visible: false })).status,
    204
  )
  assert.deepEqual(
    (
      await (
        await request(`/public/adventures/by-character/${hero.serverId}/${hero.characterId}`)
      ).json()
    ).hasVisibleCharacters,
    false
  )
  assert.deepEqual(await client.adventureExcludedCharacter.findMany({ where: settingsKey }), [
    legacyExclusion
  ])
  assert.deepEqual(
    characterIds(await (await request(`${ownedPath}/weekly`, first)).json()),
    [hero.characterId, other.characterId, newcomer.characterId].sort()
  )
  assert.equal((await request(`${ownedPath}/refresh`, first, {})).status, 200)
  const jobs = await client.timelineSyncRequest.findMany({
    where: { kind: 'sync', characterId: { in: [hero.characterId, newcomer.characterId] } }
  })
  assert.equal(jobs.length, 2)

  assert.equal((await request(`${ownedPath}/unlink`, first, {})).status, 204)
  assert.equal((await request(`${ownedPath}/weekly`, first)).status, 404)
  assert.deepEqual(characterIds(await (await request(publicPath)).json()), [])
  await claim(client, first.id, name, hero)
  assert.deepEqual(
    (await (await request(accountPath, first)).json()).adventures[0].alias,
    settings.alias
  )
  assert.deepEqual(
    characterIds(await (await request(`${ownedPath}/weekly`, first)).json()),
    [hero.characterId, other.characterId, newcomer.characterId].sort()
  )

  await claim(client, second.id, name, hero)
  assert.equal(
    (await request(`${ownedPath}/characters`, first, { targets: 'all', visible: true })).status,
    404
  )
  assert.equal(
    await client.adventureSettings.count({
      where: { accountId: first.id, adventureId: hero.adventureId }
    }),
    0
  )
  assert.equal((await (await request(accountPath, second)).json()).adventures[0].alias, null)
  assert.deepEqual(
    characterIds(await (await request(`${ownedPath}/weekly`, second)).json()),
    [hero.characterId, other.characterId, newcomer.characterId].sort()
  )
  assert.deepEqual(characterIds(await (await request(publicPath)).json()), [])

  await client.character.delete({
    where: { serverId_characterId: { serverId: hero.serverId, characterId: hero.characterId } }
  })
  const unknown = await request(accountPath, second)
  assert.equal((await unknown.json()).adventures[0].needsVerification, true)
  assert.equal((await request(`${ownedPath}/characters`, second)).status, 409)
  await claim(client, second.id, name, other)
  assert.equal(
    (await (await request(accountPath, second)).json()).adventures[0].needsVerification,
    false
  )
  assert.equal((await request(`${ownedPath}/settings`, second, { alias: '새 계정' })).status, 204)
  assert.equal((await request('/auth/account/delete', second, {})).status, 204)
  assert.equal(await client.adventureSettings.count({ where: { accountId: second.id } }), 0)
  assert.equal(await client.adventureOwner.count({ where: { adventureId: hero.adventureId } }), 0)
  assert.deepEqual(characterIds(await (await request(publicPath)).json()), [])
})

test('개명이 수집되기 전에 옛 이름으로 들어온 캐릭터는 기존 관리 데이터에서 제외되고 별도 ID로 확정된다', {
  skip: databasePort === undefined
}, async (t) => {
  const client = database(t)
  const owner = await user(client)
  const previous = `이전-${randomUUID().slice(0, 8)}`
  const current = `새-${randomUUID().slice(0, 8)}`
  const anchor = await enroll(client, previous, '기존 인증 캐릭터')
  await claim(client, owner.id, previous, anchor)
  const unknown = await enroll(client, previous, '옛 이름 재사용')
  const pendingRealMember = await enroll(client, previous, '개명한 모험단 소속')
  const request = await startApi(t, client)
  const path = `${accountPath}/${anchor.adventureId}/characters`
  assert.equal(
    (
      await request(`${accountPath}/${anchor.adventureId}/settings`, owner, {
        defaultVisible: false
      })
    ).status,
    204
  )
  assert.deepEqual(characterIds(await (await request(path, owner)).json()), [anchor.characterId])
  assert.equal(
    (await request(`/public/adventures/by-character/${unknown.serverId}/${unknown.characterId}`))
      .status,
    404
  )

  await recordCharacter(client, { ...anchor, adventureName: current })
  const updated = await request(path, owner)
  const owned = await updated.json()
  assert.equal(owned.adventureName, current)
  assert.deepEqual(characterIds(owned), [anchor.characterId])
  assert.equal(
    (await request(`/public/adventures/by-character/${unknown.serverId}/${unknown.characterId}`))
      .status,
    404
  )
  assert.equal(
    (
      await request(
        `/public/adventures/by-character/${pendingRealMember.serverId}/${pendingRealMember.characterId}`
      )
    ).status,
    404
  )
  await recordCharacter(client, { ...unknown, adventureName: previous })
  const newLink = await (
    await request(`/public/adventures/by-character/${unknown.serverId}/${unknown.characterId}`)
  ).json()
  assert.equal(newLink.adventureName, previous)
  assert.notEqual(newLink.adventureId, anchor.adventureId.toString())
  assert.deepEqual(
    characterIds(
      await (await request(`/public/adventures/${newLink.adventureId}/characters`)).json()
    ),
    [unknown.characterId]
  )

  await recordCharacter(client, { ...pendingRealMember, adventureName: current })
  assert.deepEqual(characterIds(await (await request(path, owner)).json()), [anchor.characterId])
  await recordCharacter(client, { ...anchor, adventureName: current })
  const confirmed = await (await request(path, owner)).json()
  assert.deepEqual(
    characterIds(confirmed),
    [anchor.characterId, pendingRealMember.characterId].sort()
  )
  assert.deepEqual(
    characterIds(
      await (await request(`/public/adventures/${anchor.adventureId}/characters`)).json()
    ),
    [anchor.characterId]
  )

  const duplicate = await client.adventure.create({ data: { name: current } })
  const ambiguous = await enroll(client, current, '동명이름 후보')
  assert.equal(ambiguous.adventureId, duplicate.id)
  assert.equal((await request(`/adventures/${encodeURIComponent(current)}/characters`)).status, 404)
  assert.equal(
    (
      await request(
        `/public/adventures/by-character/${ambiguous.serverId}/${ambiguous.characterId}`
      )
    ).status,
    404
  )
  assert.deepEqual(
    characterIds(await (await request(path, owner)).json()),
    [anchor.characterId, pendingRealMember.characterId].sort()
  )
  assert.equal(await createDatabaseAdventureSettingsStore(client).legacyCharacters(current), null)
})

test('이름으로 찾은 모험단 행이 잠금 대기 중 개명되면 신규 캐릭터는 옛 이름의 다른 ID를 얻는다', {
  skip: databasePort === undefined,
  timeout: 6000
}, async (t) => {
  const client = database(t)
  const previous = `잠금전-${randomUUID().slice(0, 8)}`
  const current = `잠금후-${randomUUID().slice(0, 8)}`
  const anchor = await enroll(client, previous, '기존 캐릭터')
  let observed: ReturnType<typeof enroll> | undefined
  await client.$transaction(async (transaction) => {
    const [blocker] = await transaction.$queryRaw<{ pid: number }[]>`
      SELECT pg_backend_pid() AS pid FROM adventures WHERE id = ${anchor.adventureId} FOR UPDATE
    `
    assert.ok(blocker)
    observed = enroll(client, previous, '대기 캐릭터')
    for (;;) {
      const [state] = await client.$queryRaw<{ waiting: boolean }[]>`
        SELECT EXISTS (
          SELECT 1 FROM pg_stat_activity WHERE ${blocker.pid} = ANY(pg_blocking_pids(pid))
        ) AS waiting
      `
      if (state?.waiting === true) {
        break
      }
      await delay(5, undefined, { signal: t.signal })
    }
    await transaction.adventure.update({
      where: { id: anchor.adventureId },
      data: { name: current }
    })
  })
  assert.ok(observed)
  const other = await observed
  assert.notEqual(other.adventureId, anchor.adventureId)
  assert.equal(
    (await client.adventure.findUniqueOrThrow({ where: { id: other.adventureId } })).name,
    previous
  )
})

test('인증 확인 시 캐릭터의 실제 소속이 DB와 다르면 다른 후보로 넘어가지 않고 연동을 막는다', {
  skip: databasePort === undefined
}, async (t) => {
  const client = database(t)
  const applicant = await user(client)
  const previous = `발급전-${randomUUID().slice(0, 8)}`
  const current = `발급후-${randomUUID().slice(0, 8)}`
  const first = await enroll(client, previous, '첫번째후보')
  const second = await enroll(client, previous, '두번째후보')
  assert.equal(second.adventureId, first.adventureId)
  const equipment = [{ slotId: 'WEAPON', itemId: 'fixture-WEAPON' }]

  for (const member of [first, second]) {
    await saveEpicSoulEquipment(client, member, { equipment }, new Date())
  }

  const calls: string[] = []
  const request = await startApi(t, client, async (identity) => {
    const member = [first, second].find(({ characterId }) => characterId === identity.characterId)
    assert.ok(member)
    calls.push(identity.characterId)
    const adventureName = identity.characterId === calls[0] ? current : previous
    const equipment = new Map<string, string>()

    return {
      ...identity,
      characterName: member.characterName,
      adventureName,
      fame: 80_000,
      jobName: '귀검사',
      jobGrowName: '검신',
      equipment
    }
  })

  const issued = await request('/account/adventure-verifications', applicant, {
    adventureName: previous
  })
  assert.equal(issued.status, 200)
  assert.equal(calls.length, 0)
  const { challenge } = await issued.json()
  const confirmed = await request(
    `/account/adventure-verifications/${challenge.id}/confirm`,
    applicant,
    {}
  )
  assert.equal(confirmed.status, 409)
  assert.equal((await confirmed.json()).error.code, 'VERIFICATION_IDENTITY_CHANGED')
  assert.deepEqual(calls, [challenge.characterId])
  assert.equal(await client.adventureOwner.count({ where: { adventureId: first.adventureId } }), 0)
})

test('개명한 모험단의 대기 캐릭터가 anchor보다 먼저 수집되면 새 ID를 만들지 않고 기존 숨김 기본값을 적용한다', {
  skip: databasePort === undefined
}, async (t) => {
  const client = database(t)
  const owner = await user(client)
  const previous = `개명전-${randomUUID().slice(0, 8)}`
  const current = `개명후-${randomUUID().slice(0, 8)}`
  const anchor = await enroll(client, previous, '기존 인증 캐릭터')
  await claim(client, owner.id, previous, anchor)
  const store = createDatabaseAdventureSettingsStore(client)
  assert.equal(
    await store.updateSettings(owner.id, anchor.adventureId, { defaultVisible: false }),
    'saved'
  )
  const candidate = await enroll(client, previous, '먼저 수집된 캐릭터')

  await recordCharacter(client, { ...candidate, adventureName: current })
  assert.equal(await client.adventure.count({ where: { name: current } }), 0)
  assert.equal(await store.publicLinkForCharacter(candidate), null)
  assert.deepEqual(await readAdventureNames(client, [candidate]), [
    {
      serverId: candidate.serverId,
      characterId: candidate.characterId,
      adventureName: current,
      removed: false
    }
  ])

  await recordCharacter(client, { ...anchor, adventureName: current })
  const updated = await client.character.findUniqueOrThrow({
    where: {
      serverId_characterId: { serverId: candidate.serverId, characterId: candidate.characterId }
    }
  })
  assert.equal(updated.adventureId, anchor.adventureId)
  assert.equal(await client.adventure.count({ where: { name: current } }), 1)
  assert.equal(
    await client.adventurePendingMembership.count({
      where: { characterId: candidate.characterId }
    }),
    0
  )
  assert.equal(
    await client.adventureHiddenCharacter.count({
      where: { adventureId: anchor.adventureId, characterId: candidate.characterId }
    }),
    1
  )
  const publicCharacters = await store.publicCharacters(anchor.adventureId)
  assert.ok(publicCharacters)
  assert.deepEqual(
    publicCharacters.characters.map(({ characterId }) => characterId),
    [anchor.characterId]
  )
})

test('공개 ID 목록은 현재 인증된 소유자의 저장 순서를 공개 캐릭터에만 적용한다', {
  skip: databasePort === undefined
}, async (t) => {
  const client = database(t)
  const owner = await user(client)
  const successor = await user(client)
  const name = `캐릭터순서-${randomUUID().slice(0, 8)}`
  const anchor = await enroll(client, name, '원래 캐릭터')
  const sameIdOnAnotherServer = {
    serverId: 'siroco',
    characterId: anchor.characterId,
    characterName: '다른 서버 캐릭터',
    adventureName: name
  }
  await recordCharacter(client, sameIdOnAnotherServer)
  const hiddenMember = await enroll(client, name, '숨길 캐릭터')
  const hiddenId = { serverId: hiddenMember.serverId, characterId: hiddenMember.characterId }
  await client.character.update({
    where: { serverId_characterId: hiddenId },
    data: { fame: 70_000 }
  })
  const foreign = await enroll(
    client,
    `다른모험단-${randomUUID().slice(0, 8)}`,
    '다른 모험단 캐릭터'
  )
  await claim(client, owner.id, name, anchor)
  const request = await startApi(t, client)
  const path = `${accountPath}/${anchor.adventureId}/characters`
  const orderPath = `${path}/order`
  const publicPath = `/public/adventures/${anchor.adventureId}/characters`
  const legacyPath = `/adventures/${encodeURIComponent(name)}/characters`
  const identity = ({ serverId, characterId }: { serverId: string; characterId: string }) => ({
    serverId,
    characterId
  })
  const anchorId = identity(anchor)
  const otherServerId = identity(sameIdOnAnotherServer)
  const originalOrder = [anchorId, hiddenId, otherServerId]
  const savedOrder = [otherServerId, hiddenId, anchorId]
  const publicOrder = [otherServerId, anchorId]

  async function ownedOrder(account: BrowserAccount) {
    const response = await request(path, account)
    assert.equal(response.status, 200)
    const { characters, customOrder } = await response.json()

    return { characters: characters.map(identity), customOrder }
  }

  async function readPublicRoster() {
    const response = await request(publicPath)
    assert.equal(response.status, 200)

    return response.json()
  }

  assert.deepEqual(await ownedOrder(owner), { characters: originalOrder, customOrder: false })
  const defaultRoster = await readPublicRoster()
  const [publicAnchor, , publicOther] = defaultRoster.characters
  assert.deepEqual(defaultRoster.characters.map(identity), originalOrder)
  assert.equal((await request(orderPath, owner, { characters: savedOrder })).status, 204)
  assert.equal((await request(path, owner, { targets: [hiddenId], visible: false })).status, 204)
  assert.deepEqual(await ownedOrder(owner), { characters: savedOrder, customOrder: true })
  assert.deepEqual(await readPublicRoster(), {
    adventureId: anchor.adventureId.toString(),
    adventureName: name,
    characters: [publicOther, publicAnchor]
  })
  const legacyRoster = await (await request(legacyPath)).json()
  assert.deepEqual(legacyRoster.characters.map(identity), [anchorId, otherServerId])

  for (const characters of [[anchorId], [anchorId, anchorId], [anchorId, identity(foreign)]]) {
    const invalid = await request(orderPath, owner, { characters })
    assert.equal(invalid.status, 400)
    assert.equal((await invalid.json()).error.code, 'INVALID_ADVENTURE_SELECTION')
  }
  assert.equal((await request(orderPath, successor, { characters: originalOrder })).status, 404)
  assert.equal(
    (
      await request(orderPath, successor, {
        accountId: owner.id.toString(),
        characters: originalOrder
      })
    ).status,
    401
  )
  assert.deepEqual(await ownedOrder(owner), { characters: savedOrder, customOrder: true })

  const lowerFameNewcomer = identity(await enroll(client, name, '새 캐릭터'))
  const higherFameNewcomer = identity(await enroll(client, name, '명성이 높은 새 캐릭터'))
  assert.deepEqual(await ownedOrder(owner), { characters: savedOrder, customOrder: true })
  await client.character.update({
    where: { serverId_characterId: lowerFameNewcomer },
    data: { fame: 90_000 }
  })
  await client.character.update({
    where: { serverId_characterId: higherFameNewcomer },
    data: { fame: 99_000 }
  })
  await recordCharacter(client, { ...anchor, adventureName: name })
  const newcomersByFame = [higherFameNewcomer, lowerFameNewcomer]
  assert.deepEqual(await ownedOrder(owner), {
    characters: [...savedOrder, ...newcomersByFame],
    customOrder: true
  })
  assert.deepEqual((await readPublicRoster()).characters.map(identity), [
    ...publicOrder,
    ...newcomersByFame
  ])

  await client.adventurePendingMembership.create({
    data: {
      ...anchorId,
      adventureId: anchor.adventureId,
      observedName: name,
      observedAt: new Date()
    }
  })
  assert.deepEqual((await readPublicRoster()).characters.map(identity), [
    ...newcomersByFame,
    otherServerId
  ])
  await client.adventurePendingMembership.delete({ where: { serverId_characterId: anchorId } })

  await client.character.deleteMany({ where: { OR: [otherServerId, hiddenId] } })
  const updatedOrder = [anchorId, ...newcomersByFame]
  assert.deepEqual(await ownedOrder(owner), { characters: updatedOrder, customOrder: true })
  assert.deepEqual((await readPublicRoster()).characters.map(identity), updatedOrder)
  assert.equal(
    (await request(`${accountPath}/${anchor.adventureId}/unlink`, owner, {})).status,
    204
  )
  const fameOrder = [...newcomersByFame, anchorId]
  assert.deepEqual((await readPublicRoster()).characters.map(identity), fameOrder)
  await claim(client, owner.id, name, anchor)
  assert.deepEqual(await ownedOrder(owner), { characters: updatedOrder, customOrder: true })
  assert.deepEqual((await readPublicRoster()).characters.map(identity), updatedOrder)

  await claim(client, successor.id, name, anchor)
  assert.equal((await request(path, owner)).status, 404)
  assert.deepEqual(await ownedOrder(successor), {
    characters: fameOrder,
    customOrder: false
  })
  assert.deepEqual((await readPublicRoster()).characters.map(identity), fameOrder)
  assert.equal(
    await client.adventureSettings.count({
      where: { accountId: owner.id, adventureId: anchor.adventureId }
    }),
    0
  )
  assert.equal((await request(orderPath, successor, { characters: updatedOrder })).status, 204)
  assert.deepEqual((await readPublicRoster()).characters.map(identity), updatedOrder)
  assert.equal((await request('/auth/account/delete', successor, {})).status, 204)
  assert.deepEqual((await readPublicRoster()).characters.map(identity), fameOrder)
  assert.equal(
    await client.adventureSettings.count({
      where: { accountId: successor.id, adventureId: anchor.adventureId }
    }),
    0
  )

  const hiddenCharacters = updatedOrder.map((key) => ({ ...key, adventureId: anchor.adventureId }))
  await client.adventureHiddenCharacter.createMany({ data: hiddenCharacters })
  assert.deepEqual(await readPublicRoster(), {
    adventureId: anchor.adventureId.toString(),
    adventureName: name,
    characters: []
  })
  const deleted = await client.adventure.create({ data: { name } })
  await client.adventure.delete({ where: { id: deleted.id } })
  assert.equal((await request(`/public/adventures/${deleted.id}/characters`)).status, 404)
})

test('모험단 공개 검색은 유일한 정확한 이름만 찾고 확정되지 않은 소속과 숨긴 멤버를 공개하지 않는다', {
  skip: databasePort === undefined
}, async (t) => {
  const client = database(t)
  const suffix = randomUUID().slice(0, 8)
  const name = `Exact %_ 모험단-${suffix}`
  const character = await enroll(client, name, '검색 캐릭터')
  await enroll(client, `Exact ZZ 모험단-${suffix}`, '유사한 이름의 캐릭터')
  const request = await startApi(t, client)
  const search = (name: string) => request(`/public/adventures/by-name/${encodeURIComponent(name)}`)
  const link = {
    adventureId: character.adventureId.toString(),
    adventureName: name,
    hasVisibleCharacters: true
  }
  const found = await search(name)
  assert.equal(found.status, 200)
  assert.equal(found.headers.get('Cache-Control'), 'no-store')
  assert.deepEqual(await found.json(), link)

  const notFound = {
    error: {
      code: 'ADVENTURE_NOT_FOUND',
      message: '존재하지 않는 모험단입니다. 모험단명을 확인해 주세요.'
    }
  }
  for (const term of [
    name.toLowerCase(),
    ` ${name}`,
    name.slice(0, -2),
    `Exact % 모험단-${suffix}`,
    '\0'
  ]) {
    const missing = await search(term)
    assert.equal(missing.status, 404)
    assert.deepEqual(await missing.json(), notFound)
  }

  const atLimit = `${'가'.repeat(32)}${suffix}`
  await enroll(client, atLimit, '40자 모험단')
  await enroll(client, `${atLimit}가`, '41자 모험단')
  assert.equal((await search(atLimit)).status, 200)
  assert.equal((await search(`${atLimit}가`)).status, 404)

  const member = {
    adventureId: character.adventureId,
    serverId: character.serverId,
    characterId: character.characterId
  }
  await client.adventureHiddenCharacter.create({ data: member })
  const hidden = await search(name)
  assert.equal(hidden.status, 200)
  assert.deepEqual(await hidden.json(), { ...link, hasVisibleCharacters: false })
  await client.adventurePendingMembership.create({
    data: { ...member, observedName: name, observedAt: new Date() }
  })
  const pending = await search(name)
  assert.equal(pending.status, 404)
  assert.deepEqual(await pending.json(), notFound)

  await client.adventurePendingMembership.deleteMany({ where: member })
  await client.adventure.create({ data: { name } })
  const ambiguous = await search(name)
  assert.equal(ambiguous.status, 404)
  assert.deepEqual(await ambiguous.json(), notFound)
})

test('소유자는 인증 캐릭터까지 제거하고 공개나 숨김으로 복구할 수 있으며 기존 visible 요청도 처리한다', {
  skip: databasePort === undefined
}, async (t) => {
  const client = database(t)
  const owner = await user(client)
  const name = `복구-${randomUUID().slice(0, 8)}`
  const anchor = await enroll(client, name, '인증 캐릭터')
  const member = await enroll(client, name, '다른 캐릭터')
  const { adventureId } = anchor
  await claim(client, owner.id, name, anchor)
  const request = await startApi(t, client)
  const path = `${accountPath}/${adventureId}/characters`
  const keys = [anchor, member].map(({ serverId, characterId }) => ({ serverId, characterId }))
  const update = async (patch: Record<string, unknown>) => {
    const response = await request(path, owner, patch)
    assert.equal(response.status, 204)
  }

  const check = async (
    anchorState: AdventureCharacterVisibility,
    memberState: AdventureCharacterVisibility
  ) => {
    const where = { adventureId }
    const hidden = await client.adventureHiddenCharacter.findMany({ where })
    const removed = await client.adventureRemovedCharacter.findMany({ where })
    const response = await request(path, owner)
    assert.equal(response.status, 200)
    const { characters } = await response.json()
    assert.equal(characters.length, 2)
    const states = {
      public: [true, false, false],
      hidden: [false, true, false],
      removed: [false, false, true]
    }

    for (const [id, expected] of [
      [anchor.characterId, anchorState],
      [member.characterId, memberState]
    ] as const) {
      const matches = ({ characterId }: { characterId: string }) => characterId === id
      const row = characters.find(matches)
      assert.equal(row.visibility, expected)
      assert.deepEqual([row.visible, hidden.some(matches), removed.some(matches)], states[expected])
    }
  }

  const store = createDatabaseAdventureSettingsStore(client)

  assert.equal((await request(path, owner, { targets: 'all', visibility: 'invalid' })).status, 400)
  await update({ targets: keys, visible: false })
  await check('hidden', 'hidden')
  await update({ targets: [keys[0]], visibility: 'removed', visible: true })
  await check('removed', 'hidden')
  assert.equal(await store.publicLinkForCharacter(anchor), null)
  assert.equal((await store.publicLinkForName(name))?.hasVisibleCharacters, false)
  assert.deepEqual((await store.publicCharacters(adventureId))?.characters, [])
  assert.deepEqual(await store.legacyCharacters(name), [])
  assert.deepEqual(await readAdventureNames(client, [anchor]), [
    { ...keys[0], adventureName: name, removed: true }
  ])
  await update({ targets: 'all', visibility: 'removed' })
  await check('removed', 'removed')
  assert.equal(await store.publicLinkForName(name), null)
  await update({ targets: [keys[1]], visibility: 'hidden' })
  await check('removed', 'hidden')
  await update({ targets: [keys[0]], visibility: 'public' })
  await check('public', 'hidden')
  assert.equal((await store.publicLinkForCharacter(anchor))?.hasVisibleCharacters, true)
  const restored = await request(`/public/adventures/${adventureId}/characters`)
  const publicCharacters = await restored.json()
  assert.deepEqual(characterIds(publicCharacters), [anchor.characterId])
  await update({ targets: 'all', visible: true })
  await check('public', 'public')
})

test('제거한 캐릭터를 장비, 주간 현황과 갱신 대상에서 빼고 남아 있는 동기화 요청도 무시한다', {
  skip: databasePort === undefined
}, async (t) => {
  const client = database(t)
  const owner = await user(client)
  const name = `갱신-${randomUUID().slice(0, 8)}`
  const anchor = await enroll(client, name, '인증 캐릭터')
  const member = await enroll(client, name, '다른 캐릭터')
  await claim(client, owner.id, name, anchor)
  const request = await startApi(t, client)
  const path = `${accountPath}/${anchor.adventureId}`
  const get = async (route: string) => (await request(`${path}/${route}`, owner)).json()
  const update = async (
    { serverId, characterId }: typeof anchor,
    visibility: AdventureCharacterVisibility
  ) => {
    const response = await request(`${path}/characters`, owner, {
      targets: [{ serverId, characterId }],
      visibility
    })

    assert.equal(response.status, 204)
  }

  await update(anchor, 'removed')
  await update(member, 'hidden')
  const weekly = await get('weekly')
  assert.deepEqual(characterIds(weekly), [member.characterId])
  const equipment = await get('equipment')
  assert.deepEqual(characterIds(equipment.servers[0]), [member.characterId])
  assert.equal((await request(`${path}/refresh`, owner, {})).status, 200)
  const jobs = await client.timelineSyncRequest.findMany({
    where: { kind: 'sync', characterId: { in: [anchor.characterId, member.characterId] } }
  })

  assert.deepEqual(
    jobs.map((job) => job.characterId),
    [member.characterId]
  )
  assert.deepEqual(await get('refresh'), { pending: true })
  await update(member, 'removed')
  assert.deepEqual(await get('refresh'), { pending: false })
  await update(member, 'public')
  assert.deepEqual(await get('refresh'), { pending: true })
})

test('제거와 복구 뒤에는 저장된 표본이 있어도 랭킹과 클리어 요약, 상세, 개요의 인원이 일치한다', {
  skip: databasePort === undefined
}, async (t) => {
  const client = database(t)
  const owner = await user(client)
  const name = `집계-${randomUUID().slice(0, 8)}`
  const anchor = await enroll(client, name, '집계 대상')
  const legion = await enroll(client, name, '레기온만 클리어')
  const legionKey = { serverId: legion.serverId, characterId: legion.characterId }
  await claim(client, owner.id, name, anchor)
  const { adventureId, serverId, characterId } = anchor
  const key = { serverId, characterId }
  const contentId = 'michaela-hard'
  const weekStart = new Date('2026-11-04T21:00:00Z')
  const clearedAt = new Date('2026-11-05T03:00:00Z')
  await client.character.update({
    where: { serverId_characterId: key },
    data: { equipmentSetId: characterId, maxFame: 152_000 }
  })
  await recordContentClearPopulation(client, {
    contentId,
    weekStart,
    population: 1,
    adventurePopulation: 1,
    minFame: 150_000,
    jobs: [],
    collectedAt: clearedAt,
    closed: true
  })
  await recordContentClears(client, [
    { ...key, contentId, kind: 'raid', weekStart, clearedAt, ratio: null },
    { ...legionKey, contentId: 'legion-venus', kind: 'legion', weekStart, clearedAt, ratio: null }
  ])

  const computedAt = clearedAt
  const jobFames = [
    {
      contentId,
      jobId: 'archived-job',
      jobGrowId: 'fixture-grow',
      jobName: '귀검사(남)',
      jobGrowName: '眞 웨펀마스터',
      cleared: 1,
      characters: 1,
      quantiles: null,
      max: 150_000
    }
  ]

  await client.contentClearWeekSample.create({
    data: {
      contentId,
      weekStart,
      computedAt,
      samples: {
        jobFames,
        jobScores: [],
        adventures: [{ characters: 1, adventures: 1 }],
        fameBands: [{ fame: 150_000, population: 1, cleared: 1 }],
        scoreBands: [],
        times: [],
        weekGroups: [],
        weekGroupScores: [],
        weekMoves: [],
        streaks: []
      }
    }
  })
  await client.contentClearOverviewSample.create({
    data: {
      weekStart,
      computedAt,
      samples: { fames: [], jobFames, scores: [], jobScores: [], raidTimes: [] }
    }
  })

  const request = await startApi(t, client)
  const check = async (expected: number) => {
    const ranking = await request(`/rankings/fame?equipmentSetId=${characterId}`)
    const { pageCount, characters } = await ranking.json()
    assert.equal(pageCount, expected)
    assert.equal(characters.length, expected)
    const stats = await request('/stats/clears')
    const { contents } = await stats.json()
    const content = contents.find(({ id }: { id: string }) => id === contentId)
    const week = content.weeks.find(
      ({ weekStart }: { weekStart: string }) => weekStart === '2026-11-05'
    )

    assert.equal(week.cleared, expected)

    const detailResponse = await request(`/stats/clears/${contentId}?week=2026-11-05`)
    const detail = await detailResponse.json()
    assert.equal(detail.week.cleared, expected)
    assert.deepEqual(
      detail.fameBands,
      expected === 0 ? [] : [{ fame: 150_000, population: 1, cleared: 1 }]
    )

    const overviewResponse = await request('/stats/clears/overview?week=2026-11-05')
    const overview = await overviewResponse.json()
    const overviewContent = overview.contents.find(({ id }: { id: string }) => id === contentId)
    assert.equal(overviewContent.cleared, expected)
    assert.deepEqual(
      overviewContent.jobs.map(({ jobId }: { jobId: string }) => jobId),
      expected === 0 ? [] : ['archived-job']
    )
  }

  const path = `${accountPath}/${adventureId}/characters`

  try {
    await check(1)
    const unrelated = await request(path, owner, { targets: [legionKey], visibility: 'removed' })
    assert.equal(unrelated.status, 204)
    await check(1)
    assert.equal(
      (await request(path, owner, { targets: 'all', visibility: 'removed' })).status,
      204
    )
    await check(0)
    assert.equal((await request(path, owner, { targets: 'all', visible: false })).status, 204)
    await check(1)
  } finally {
    await client.contentClearWeekSample.delete({
      where: { contentId_weekStart: { contentId, weekStart } }
    })
    await client.contentClearOverviewSample.delete({ where: { weekStart } })
    await client.contentClear.deleteMany({ where: { OR: [key, legionKey] } })
    await client.character.update({
      where: { serverId_characterId: key },
      data: { maxFame: 80_000 }
    })
  }
})

test('다른 계정이 장비를 확인하는 중에 제거하면 오류 응답에 인증 후보를 싣지 않는다', {
  skip: databasePort === undefined
}, async (t) => {
  const client = database(t)
  const owner = await user(client)
  const applicant = await user(client)
  const adventureName = `확인중-${randomUUID().slice(0, 8)}`
  const anchor = await enroll(client, adventureName, '인증 대상')

  await claim(client, owner.id, adventureName, anchor)
  const equipment = [{ slotId: 'WEAPON', itemId: 'fixture-WEAPON' }]
  await saveEpicSoulEquipment(client, anchor, { equipment }, new Date())

  const settings = createDatabaseAdventureSettingsStore(client)
  const request = await startApi(t, client, async () => {
    await settings.updateCharacters(owner.id, anchor.adventureId, {
      targets: 'all',
      visibility: 'removed'
    })

    throw new Error('장비 조회 실패')
  })

  const path = '/account/adventure-verifications'
  const started = await request(path, applicant, { adventureName })
  const { challenge } = await started.json()
  assert.equal(challenge.characterId, anchor.characterId)

  const confirmed = await request(`${path}/${challenge.id}/confirm`, applicant, {})
  assert.equal(confirmed.status, 502)
  const body = await confirmed.json()
  assert.equal(body.error.code, 'VERIFICATION_EQUIPMENT_UNAVAILABLE')
  assert.ok(!('challenge' in body))
  assert.equal(
    await client.adventureRemovedCharacter.count({ where: { adventureId: anchor.adventureId } }),
    1
  )
})
