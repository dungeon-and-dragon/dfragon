import assert from 'node:assert/strict'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import test, { type TestContext } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import {
  type DatabaseClient,
  createDatabaseAccountStore,
  createDatabaseAdventureSettingsStore,
  createDatabaseAdventureVerificationStore,
  createDatabaseClient,
  readOwnedAdventureCharacters,
  recordCharacter,
  saveEpicSoulEquipment
} from '@dfragon/database'
import { createNeopleClientForTest } from '@dfragon/neople'
import { CatalogService } from '@dfragon/server-core/application/character-catalog/index.js'
import { AdventureVerificationService } from '../src/application/adventure-verification/index.js'
import { matchesEquipmentRemoval } from '../src/domain/adventure-verification/index.js'
import { createNeopleVerificationEquipment } from '../src/infrastructure/neople/index.js'
import { toChallengeResponse } from '../src/presentation/http/adventure-verification/dto.js'
import { createApiHttpApp } from '../src/runtime/api-app.js'

const testDatabasePort = process.env.DFRAGON_TEST_ADVENTURE_VERIFICATION_PORT
const NativeResponse = globalThis.Response
const webOrigin = 'https://dfragon.example'
const verificationPath = '/account/adventure-verifications'
const minute = 60_000
const hour = 60 * minute
const day = 24 * hour
const slots = [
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
] as const
const fullEquipment = slots.map((slotId) => ({ slotId, itemId: `fixture-${slotId}` }))

function observedEquipment(characterId: string, adventureName: string, fame = 78_000) {
  return {
    serverId: 'cain',
    characterId,
    characterName: `캐릭터-${characterId.split('-').at(-1)}`,
    adventureName,
    jobName: '귀검사',
    jobGrowName: '검신',
    fame,
    equipment: [
      ...fullEquipment,
      { slotId: 'TITLE', itemId: 'fixture-title' },
      { slotId: 'SUPPORT_WEAPON', itemId: 'fixture-support-weapon' }
    ],
    setItemInfo: []
  }
}

test('Neople의 장비 응답에서 허용 슬롯을 읽고 손상, 중복, 잘못된 identity를 정제해 거절한다', async () => {
  const identity = { serverId: 'cain', characterId: 'verification-character' }
  const upstream = observedEquipment(identity.characterId, '모험단')
  const payloads = [
    NativeResponse.json({ ...upstream, characterId: 'different-character' }),
    NativeResponse.json({ ...upstream, serverId: 'diregie' }),
    NativeResponse.json({ ...upstream, equipment: null }),
    NativeResponse.json({ ...upstream, equipment: undefined }),
    NativeResponse.json({ ...upstream, equipment: [...fullEquipment, fullEquipment[0]] }),
    NativeResponse.json({
      ...upstream,
      equipment: [{ slotId: 'WEAP0N', itemId: 'fixture-weapon' }, ...fullEquipment.slice(1)]
    }),
    NativeResponse.json({ ...upstream, equipment: [{ slotId: 'WEAPON', itemId: null }] }),
    NativeResponse.json({ ...upstream, equipment: [{ slotId: 'WEAPON', itemId: ' fixture ' }] }),
    NativeResponse.json({ ...upstream, setItemInfo: undefined }),
    new NativeResponse('{"equipment": [', { headers: { 'Content-Type': 'application/json' } }),
    NativeResponse.json({ error: { code: 'API002' } }, { status: 503 })
  ]
  const signal = new AbortController().signal
  for (const payload of payloads) {
    const client = createNeopleClientForTest('synthetic', { fetch: async () => payload })
    const fetchEquipment = createNeopleVerificationEquipment(client)
    await assert.rejects(fetchEquipment(identity, signal), { kind: 'equipmentUnavailable' })
  }

  const client = createNeopleClientForTest('synthetic', {
    fetch: async () => NativeResponse.json(upstream)
  })
  const gear = await createNeopleVerificationEquipment(client)(identity, signal)
  assert.ok(gear)
  assert.deepEqual([...gear.equipment.keys()], slots)
  assert.equal(gear.characterName, upstream.characterName)
  assert.equal(gear.adventureName, '모험단')
})

test('발급할 때 Neople을 조회하지 않고 유효한 일반 장비가 저장된 모든 후보와 착용 부위에서 추첨한다', async () => {
  const adventure = { id: 1n, name: '모험단', owner: null }
  const characters = Array.from({ length: 7 }, (_, index) => ({
    serverId: 'cain',
    characterId: `fixture-${index}`,
    removed: false,
    characterName: `캐릭터-${index}`,
    jobName: '검신',
    fame: index * 10_000,
    equipment: [
      { slotId: 'TITLE', itemId: 'title' },
      { slotId: 'JACKET', itemId: 'jacket' },
      { slotId: 'RING', itemId: 'ring' },
      { slotId: 'SUPPORT_WEAPON', itemId: 'secondary' }
    ]
  }))
  const invalid = [
    null,
    {},
    [],
    [null],
    [
      { slotId: 'TITLE', itemId: 'title' },
      { slotId: 'SUPPORT_WEAPON', itemId: 'secondary' }
    ],
    [...fullEquipment, fullEquipment[0]],
    [...fullEquipment, { slotId: 'WEAP0N', itemId: 'weapon' }],
    [...fullEquipment, { slotId: 'TITLE', itemId: ' ' }],
    [{ slotId: 'RING', itemId: 123 }]
  ].map((equipment, index) => ({ ...characters[0], characterId: `invalid-${index}`, equipment }))

  const unused = async (): Promise<never> => assert.fail('발급 외 호출')

  for (const [index, character] of characters.entries()) {
    const jacketFirst = index % 2 === 0
    const expectedSlots = jacketFirst ? ['JACKET', 'RING'] : ['RING', 'JACKET']
    const expectedItemId = jacketFirst ? 'jacket' : 'ring'
    const service = new AdventureVerificationService(
      {
        findAdventures: async () => [adventure],
        findOwnedAdventure: unused,
        listCandidates: async () => [...invalid, ...characters],
        findActive: async () => null,
        issueRetryAt: async () => null,
        issue: async (id, accountId, { id: adventureId }, candidates) => {
          assert.equal(candidates.length, 1)
          const [candidate] = candidates
          assert.ok(candidate)
          assert.deepEqual(candidate.slots, expectedSlots)
          assert.deepEqual(candidate.equipmentSnapshot, { JACKET: 'jacket', RING: 'ring' })
          const expiresAt = new Date(Date.now() + 10 * minute)
          const challenge = {
            ...candidate,
            accountId,
            id,
            adventureId,
            slotId: candidate.slots[0],
            attemptCount: 0,
            lastAttemptAt: null,
            expiresAt
          }

          return { kind: 'issued', challenge }
        },
        reserveAttempt: unused,
        claim: unused
      },
      unused,
      randomUUID,
      (length) => index % length
    )

    const issued = await service.start(1n, adventure.name, new AbortController().signal)
    assert.equal(issued.characterId, character.characterId)
    assert.equal(issued.fame, character.fame)
    assert.equal(toChallengeResponse(issued)?.itemId, expectedItemId)
  }
})

test('별도 소유자 확인이 필요한 요청은 대상과 기준 캐릭터를 동시에 조회한다', async () => {
  const adventureName = '이전할모험단'
  const member = observedEquipment('동일ID', adventureName)
  const id = randomUUID()
  const verifiedAt = new Date()
  const owner = {
    accountId: 1n,
    anchorServerId: 'diregie',
    anchorCharacterId: member.characterId,
    verifiedAt
  }

  const expiresAt = new Date(Date.now() + 10 * minute)
  const lastAttemptAt = new Date()
  const challenge = {
    ...member,
    accountId: 2n,
    id,
    owner,
    adventureId: 1n,
    slotId: 'RING',
    equipmentSnapshot: { RING: 'ring', ownerCheck: 'on-confirm' },
    expiresAt,
    lastAttemptAt,
    attemptCount: 1
  }

  const unused = async (): Promise<never> => assert.fail('확인 외 호출')
  const calls: string[] = []
  const service = new AdventureVerificationService(
    {
      findAdventures: unused,
      findOwnedAdventure: unused,
      listCandidates: unused,
      findActive: unused,
      issueRetryAt: unused,
      issue: unused,
      reserveAttempt: async () => ({ kind: 'reserved', challenge }),
      claim: async () => ({ kind: 'claimed', adventureId: 1n, adventureName })
    },
    async (identity) => {
      calls.push(identity.serverId)
      await Promise.resolve()
      calls.push('응답')

      const equipment = new Map<string, string>()

      return { ...member, ...identity, equipment }
    },
    randomUUID,
    () => 0
  )

  const result = await service.confirm(2n, id, undefined, new AbortController().signal)
  assert.deepEqual(result, { adventureId: 1n, adventureName })
  assert.deepEqual(calls.slice(0, 2).sort(), ['cain', 'diregie'])
  assert.deepEqual(calls.slice(2), ['응답', '응답'])
})

test('발급 때 착용한 지정 부위가 비면 다른 부위의 교체, 추가, 해제와 관계없이 인증한다', () => {
  const snapshot = { RING: 'ring', JACKET: 'jacket' }
  const remaining = new Map([['JACKET', 'jacket']])
  assert.ok(matchesEquipmentRemoval(remaining, 'RING', snapshot))
  const marked = { ...snapshot, ownerCheck: 'on-confirm' }
  assert.ok(matchesEquipmentRemoval(remaining, 'RING', marked))
  assert.ok(matchesEquipmentRemoval(new Map(), 'RING', marked))
  assert.ok(!matchesEquipmentRemoval(remaining, 'RING', { ...marked, ownerCheck: 'unknown' }))
  assert.ok(!matchesEquipmentRemoval(remaining, 'RING', { ...marked, TITLE: 'extra' }))
  assert.ok(matchesEquipmentRemoval(new Map(), 'RING', { RING: 'ring' }))
  assert.ok(matchesEquipmentRemoval(new Map(), 'RING', snapshot))
  const unchanged = new Map(Object.entries(snapshot))
  assert.ok(!matchesEquipmentRemoval(unchanged, 'RING', snapshot))
  assert.ok(!matchesEquipmentRemoval(new Map([['RING', 'different']]), 'RING', snapshot))
  assert.ok(matchesEquipmentRemoval(new Map([['JACKET', 'changed']]), 'RING', snapshot))
  assert.ok(matchesEquipmentRemoval(new Map([['PANTS', 'jacket']]), 'RING', snapshot))
  const added = new Map(remaining).set('PANTS', 'pants')
  assert.ok(matchesEquipmentRemoval(added, 'RING', snapshot))
  assert.ok(!matchesEquipmentRemoval(remaining, 'WEAPON', snapshot))
  assert.ok(!matchesEquipmentRemoval(new Map(), 'RING', { RING: null }))
  assert.ok(!matchesEquipmentRemoval(new Map(), 'RING', { RING: 'ring', TITLE: 'extra' }))
})

test('인증 응답에는 발급 당시 지정한 장비만 포함하고 부위나 장비 기록이 잘못되면 응답을 만들지 않는다', () => {
  const equipmentSnapshot = Object.fromEntries(
    fullEquipment.map(({ slotId, itemId }) => [slotId, itemId])
  )
  const id = randomUUID()
  const expiresAt = new Date('2026-12-23T00:10:00Z')
  const lastAttemptAt = new Date('2026-12-23T00:00:00Z')
  const issued = {
    id,
    accountId: 1n,
    adventureId: 21n,
    serverId: 'cain',
    characterId: 'verification-character',
    characterName: '인증대상',
    jobName: '검신',
    fame: 78_000,
    slotId: 'RING',
    equipmentSnapshot: { ...equipmentSnapshot, RING: 'original-ring' },
    expiresAt,
    attemptCount: 1,
    lastAttemptAt
  }

  assert.deepEqual(toChallengeResponse(issued), {
    id: issued.id,
    serverId: 'cain',
    characterId: 'verification-character',
    characterName: '인증대상',
    jobName: '검신',
    fame: 78_000,
    slotId: 'RING',
    itemId: 'original-ring',
    expiresAt: '2026-12-23T00:10:00.000Z',
    remainingAttempts: 9,
    nextAttemptAt: '2026-12-23T00:00:10.000Z'
  })
  const marked = {
    ...issued,
    equipmentSnapshot: { ...issued.equipmentSnapshot, ownerCheck: 'on-confirm' }
  }
  assert.deepEqual(toChallengeResponse(marked), toChallengeResponse(issued))
  assert.equal(toChallengeResponse({ ...marked, slotId: 'ownerCheck' }), null)
  assert.equal(toChallengeResponse({ ...issued, slotId: 'constructor' }), null)
  for (const invalid of [
    null,
    {},
    { JACKET: 'original-jacket' },
    { ...equipmentSnapshot, RING: 42 },
    { ...equipmentSnapshot, RING: ' ' },
    { ...equipmentSnapshot, EARRING: null },
    { ...equipmentSnapshot, ownerCheck: null },
    { ...equipmentSnapshot, ownerCheck: 'on-issue' },
    { ...equipmentSnapshot, ownerCheck: 'on-confirm', otherFlag: 'extra' },
    { ...equipmentSnapshot, TITLE: 'extra' }
  ]) {
    assert.equal(toChallengeResponse({ ...issued, equipmentSnapshot: invalid }), null)
  }
})

type EquipmentFixture = Omit<ReturnType<typeof observedEquipment>, 'equipment'> & {
  equipment?: { slotId: string; itemId: string }[] | null
}
type GameData = Map<string, EquipmentFixture | null>

interface BrowserAccount {
  id: bigint
  cookie: string
}

interface ChallengePayload {
  id: string
  serverId: string
  characterId: string
  characterName: string
  jobName: string
  fame: number
  slotId: string
  itemId: string
  expiresAt: string
  remainingAttempts: number
  nextAttemptAt: string | null
}

function configureDatabase(t: TestContext) {
  const client = createDatabaseClient({
    host: '127.0.0.1',
    port: Number(testDatabasePort),
    database: 'adventure_verification_test',
    username: 'account_test',
    password: 'synthetic'
  })
  const fixture = randomUUID()
  const accountIds: bigint[] = []
  const adventures: bigint[] = []
  t.after(async () => {
    try {
      await client.account.deleteMany({ where: { id: { in: accountIds } } })
      await client.character.deleteMany({ where: { adventureId: { in: adventures } } })
      await client.adventure.deleteMany({ where: { id: { in: adventures } } })
    } finally {
      await client.$disconnect()
    }
  })
  let accountNumber = 0
  async function account(now: Date): Promise<BrowserAccount> {
    accountNumber += 1
    const discordUserId = `${fixture}-account-${accountNumber}`
    const token = randomBytes(32).toString('base64url')
    const tokenHash = createHash('sha256').update(token).digest('base64url')
    const expiresAt = new Date(now.getTime() + 30 * day)
    const account = await client.account.create({
      data: {
        discordUserId,
        username: 'fixture',
        displayName: '테스트',
        termsAcceptedAt: now,
        privacyAcknowledgedAt: now,
        sessions: { create: { tokenHash, expiresAt } }
      }
    })
    accountIds.push(account.id)

    return { id: account.id, cookie: `__Host-dfragon-session=${token}` }
  }
  async function adventure(
    name: string,
    fameValues: readonly number[],
    gameData: GameData,
    equipment: typeof fullEquipment | null = fullEquipment
  ) {
    const adventureName = `${name}-${fixture.slice(0, 8)}`
    const created = await client.adventure.create({ data: { name: adventureName } })
    adventures.push(created.id)
    const characters = fameValues.map((fame, index) => {
      const characterId = `${fixture}-${created.id}-${index}`
      const detail = observedEquipment(characterId, adventureName, fame)
      gameData.set(characterId, detail)

      return {
        serverId: detail.serverId,
        characterId,
        characterName: detail.characterName,
        adventureId: created.id,
        fame
      }
    })
    const profiles = characters.map((character) => ({
      ...character,
      jobName: '귀검사',
      jobGrowName: '검신'
    }))

    await client.character.createMany({ data: profiles })

    if (equipment !== null) {
      const history = characters.map(({ serverId, characterId }) => {
        const observedAt = new Date(Date.UTC(2026, 11, 22))
        const contentHash = randomUUID()

        return {
          serverId,
          characterId,
          section: 'equipment' as const,
          observedAt,
          contentHash,
          data: { equipment }
        }
      })

      await client.characterSectionHistory.createMany({ data: history })
    }

    return { ...created, characters }
  }

  return { client, adventure, account }
}

async function startApi(
  t: TestContext,
  client: DatabaseClient,
  gameData: GameData,
  now: () => Date
) {
  const externalCalls: string[] = []
  const logs: string[] = []
  const neople = createNeopleClientForTest('synthetic', {
    fetch: async (request) => {
      const pathname = new URL(request.url).pathname
      const characterId = pathname.split('/').at(-3)
      assert.ok(characterId)
      externalCalls.push(characterId)
      const character = gameData.get(characterId)
      if (character === null) {
        return NativeResponse.json({ error: { code: 'DNF001' } }, { status: 404 })
      }
      assert.ok(character)

      return NativeResponse.json(character)
    }
  })
  const unused = async (): Promise<never> => assert.fail('미설정 공급자 호출')
  const { app } = await createApiHttpApp({
    account: {
      repository: createDatabaseAccountStore(client),
      discord: { authorizeUrl: () => assert.fail('Discord 호출'), fetchProfile: unused },
      webOrigin,
      now
    },
    adventureVerification: {
      repository: createDatabaseAdventureVerificationStore(client, now),
      fetchEquipment: createNeopleVerificationEquipment(neople),
      randomIndex: () => 0,
      now
    },
    search: { searchCharacters: unused },
    details: { fetchDetails: unused, catalog: new CatalogService(unused) },
    todayGrade: { fetchShopGrade: unused },
    writeAccessLog: (line) => logs.push(line)
  })
  t.after(() => app.close())
  await app.listen(0, '127.0.0.1')
  const origin = await app.getUrl()

  function request(
    path: string,
    body: Record<string, string>,
    browser?: BrowserAccount,
    requestOrigin = webOrigin
  ) {
    const headers = new Headers({ Origin: requestOrigin, 'Content-Type': 'application/json' })
    if (browser !== undefined) {
      headers.set('Cookie', browser.cookie)
    }

    return fetch(origin + path, {
      method: 'POST',
      headers,
      body: JSON.stringify({ accountId: browser?.id.toString(), ...body })
    })
  }

  return {
    externalCalls,
    logs,
    start: (browser: BrowserAccount, adventureName: string) =>
      request(verificationPath, { adventureName }, browser),
    confirm: (browser: BrowserAccount, id: string, characterName?: string) =>
      request(
        `${verificationPath}/${id}/confirm`,
        characterName !== undefined ? { characterName } : {},
        browser
      ),
    request
  }
}

async function challengeOf(response: Response): Promise<ChallengePayload> {
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('Cache-Control'), 'no-store')
  assert.deepEqual(response.headers.getSetCookie(), [])
  const body = await response.json()
  assert.deepEqual(Object.keys(body), ['challenge'])
  assert.equal(typeof body.challenge.id, 'string')

  return body.challenge
}

async function failureCode(response: Response, status: number) {
  assert.equal(response.status, status)
  const body = await response.json()

  return body.error.code
}

test('저장된 일반 장비가 없으면 Neople 조회 없이 캐릭터 상세 새로고침을 안내한다', {
  skip: testDatabasePort === undefined
}, async (t) => {
  const { client, adventure, account } = configureDatabase(t)
  const gameData: GameData = new Map()
  const now = () => new Date(Date.UTC(2026, 11, 23))
  const browser = await account(now())
  const group = await adventure('미착용', [79_000, 78_000, 77_000], gameData, null)
  const [emptyProfile, supplemental] = group.characters
  await saveEpicSoulEquipment(client, emptyProfile, { equipment: [] }, now())
  await saveEpicSoulEquipment(
    client,
    supplemental,
    {
      equipment: [
        { slotId: 'TITLE', itemId: 'title' },
        { slotId: 'SUPPORT_WEAPON', itemId: 'secondary' }
      ]
    },
    now()
  )

  const { start, externalCalls } = await startApi(t, client, gameData, now)
  const empty = await start(browser, group.name)
  assert.equal(empty.status, 409)
  assert.deepEqual(await empty.json(), {
    error: {
      code: 'VERIFICATION_NO_CANDIDATE',
      message:
        '인증에 사용할 장비를 찾지 못했습니다. 모험단에 속한 캐릭터의 상세 정보를 새로고침한 뒤 다시 시도해 주세요.'
    }
  })
  assert.equal(externalCalls.length, 0)
  assert.equal(await client.adventureVerification.count({ where: { accountId: browser.id } }), 0)
})

test('한 부위만 착용한 캐릭터는 조회 실패나 손상된 응답으로 인증하지 않고 빈 장비 목록을 확인해야 성공한다', {
  skip: testDatabasePort === undefined
}, async (t) => {
  const { client, adventure, account } = configureDatabase(t)
  const gameData: GameData = new Map()
  let timestamp = Date.UTC(2026, 11, 23)
  const now = () => new Date(timestamp)
  const browser = await account(now())
  const other = await account(now())
  const group = await adventure('한부위', [20_000], gameData)
  const [member] = group.characters
  assert.ok(member)
  const target = gameData.get(member.characterId)
  assert.ok(target)
  target.equipment = [{ slotId: 'RING', itemId: 'worn-ring' }]
  await saveEpicSoulEquipment(client, member, { equipment: target.equipment }, now())
  const { start, confirm, externalCalls } = await startApi(t, client, gameData, now)
  const issued = await challengeOf(await start(browser, group.name))
  assert.equal(issued.slotId, 'RING')
  assert.equal(issued.itemId, 'worn-ring')
  const reused = await start(browser, group.name)
  assert.deepEqual(await challengeOf(reused), issued)
  const occupied = await start(other, group.name)
  assert.equal(await failureCode(occupied, 409), 'VERIFICATION_NO_COMBINATION')

  assert.equal(externalCalls.length, 0)
  const unchanged = await confirm(browser, issued.id)
  assert.deepEqual(externalCalls, [member.characterId])
  assert.equal(await failureCode(unchanged, 409), 'VERIFICATION_EQUIPMENT_MISMATCH')

  for (const invalid of [null, undefined, [{ slotId: 'RING', itemId: '' }]]) {
    timestamp += 10_000
    target.equipment = invalid
    const failed = await confirm(browser, issued.id)
    assert.equal(await failureCode(failed, 502), 'VERIFICATION_EQUIPMENT_UNAVAILABLE')
    assert.equal(await client.adventureOwner.count({ where: { adventureId: group.id } }), 0)
  }

  timestamp += 10_000
  target.equipment = []
  assert.equal((await confirm(browser, issued.id)).status, 200)
  const owner = await client.adventureOwner.findUniqueOrThrow({ where: { adventureId: group.id } })
  assert.equal(owner.accountId, browser.id)
})

test('인증 요청은 장비 확인 뒤에만 기존 소유권을 이전하고 기존 인증 캐릭터를 중복 조회하지 않는다', {
  skip: testDatabasePort === undefined
}, async (t) => {
  const { client, adventure, account } = configureDatabase(t)
  const gameData: GameData = new Map()
  let timestamp = Date.UTC(2026, 11, 23)
  const now = () => new Date(timestamp)
  const [first, second, visitor] = await Promise.all([
    account(now()),
    account(now()),
    account(now())
  ])
  const group = await adventure('대상', [75_000], gameData)
  const [selected] = group.characters
  assert.ok(selected)
  const target = gameData.get(selected.characterId)
  assert.ok(target)
  target.fame = 81_000
  const { start, confirm, request, externalCalls, logs } = await startApi(t, client, gameData, now)

  const missing = await start(first, `없는모험단-${randomUUID().slice(0, 8)}`)
  assert.equal(missing.status, 404)
  assert.deepEqual(await missing.json(), {
    error: {
      code: 'VERIFICATION_ADVENTURE_NOT_FOUND',
      message: '존재하지 않는 모험단입니다. 모험단명을 확인해 주세요.'
    }
  })

  assert.equal(
    await failureCode(
      await request(
        verificationPath,
        { adventureName: group.name },
        visitor,
        'https://other.example'
      ),
      403
    ),
    'ACCOUNT_ORIGIN_REQUIRED'
  )
  assert.equal(
    await failureCode(
      await request(verificationPath, {
        adventureName: group.name,
        accountId: first.id.toString()
      }),
      401
    ),
    'ACCOUNT_SESSION_REQUIRED'
  )
  const visitorSession = await client.accountSession.findFirstOrThrow({
    where: { accountId: visitor.id }
  })
  timestamp += 1_000
  const mismatchedStart = await request(
    verificationPath,
    { adventureName: group.name, accountId: first.id.toString() },
    visitor
  )
  assert.equal(await failureCode(mismatchedStart, 401), 'ACCOUNT_SESSION_REQUIRED')
  assert.deepEqual(mismatchedStart.headers.getSetCookie(), [])
  assert.deepEqual(
    (
      await client.accountSession.findUniqueOrThrow({
        where: { tokenHash: visitorSession.tokenHash }
      })
    ).expiresAt,
    visitorSession.expiresAt
  )
  assert.equal(externalCalls.length, 0)

  const starting = await Promise.all([start(first, group.name), start(first, group.name)])
  const [challenge, reused] = await Promise.all(starting.map(challengeOf))
  assert.ok(challenge && reused)
  assert.deepEqual(challenge, reused)
  assert.deepEqual(challenge, {
    id: challenge.id,
    serverId: 'cain',
    characterId: target.characterId,
    characterName: target.characterName,
    jobName: '검신',
    fame: selected.fame,
    slotId: 'WEAPON',
    itemId: 'fixture-WEAPON',
    expiresAt: new Date(timestamp + 10 * minute).toISOString(),
    remainingAttempts: 10,
    nextAttemptAt: null
  })
  assert.deepEqual(await challengeOf(await start(first, group.name)), challenge)
  const other = await challengeOf(await start(second, group.name))
  assert.equal(other.slotId, 'JACKET')
  assert.equal(other.itemId, 'fixture-JACKET')
  assert.notEqual(other.id, challenge.id)
  const issued = await client.adventureVerification.findUniqueOrThrow({
    where: { id: challenge.id }
  })
  for (const duplicate of [
    { ...issued, id: randomUUID(), accountId: visitor.id },
    { ...issued, id: randomUUID(), slotId: 'RING' }
  ]) {
    const equipmentSnapshot = Object.fromEntries(
      fullEquipment.map(({ slotId, itemId }) => [slotId, itemId])
    )
    const data = { ...duplicate, equipmentSnapshot }
    await assert.rejects(client.adventureVerification.create({ data }), {
      code: 'P2002'
    })
  }

  assert.equal(externalCalls.length, 0)
  const mismatchedAccountId = first.id.toString()
  const mismatchedConfirm = await request(
    `${verificationPath}/${challenge.id}/confirm`,
    { accountId: mismatchedAccountId },
    visitor
  )
  assert.equal(await failureCode(mismatchedConfirm, 401), 'ACCOUNT_SESSION_REQUIRED')
  assert.deepEqual(mismatchedConfirm.headers.getSetCookie(), [])
  assert.deepEqual(
    (
      await client.accountSession.findUniqueOrThrow({
        where: { tokenHash: visitorSession.tokenHash }
      })
    ).expiresAt,
    visitorSession.expiresAt
  )
  const foreign = await confirm(second, challenge.id)
  assert.equal(foreign.status, 404)
  assert.deepEqual(await foreign.json(), {
    error: {
      code: 'VERIFICATION_REQUEST_NOT_FOUND',
      message: '사용할 수 있는 인증 요청이 없습니다.'
    }
  })
  const wrongName = await confirm(first, challenge.id, '틀린이름')
  assert.equal(wrongName.status, 409)
  const wrongNameBody = await wrongName.json()
  assert.equal(wrongNameBody.error.code, 'VERIFICATION_CHARACTER_NAME_MISMATCH')
  const afterWrongName = new Date(timestamp + 10_000).toISOString()
  assert.deepEqual(wrongNameBody.challenge, {
    ...challenge,
    remainingAttempts: 9,
    nextAttemptAt: afterWrongName
  })
  timestamp += 9_999
  const early = await confirm(first, challenge.id)
  assert.equal(early.status, 429)
  assert.equal(early.headers.get('Retry-After'), '1')
  assert.deepEqual((await early.json()).challenge, wrongNameBody.challenge)
  assert.equal(externalCalls.length, 0)

  timestamp += 1
  await saveEpicSoulEquipment(client, selected, { equipment: [fullEquipment[0]] }, now())
  target.equipment = fullEquipment.filter(({ slotId }) => slotId !== 'EARRING')
  const mismatch = await confirm(first, challenge.id)
  assert.deepEqual(externalCalls, [selected.characterId])
  assert.equal(mismatch.status, 409)
  assert.equal(mismatch.headers.get('Cache-Control'), 'no-store')
  const mismatchBody = await mismatch.json()
  const afterMismatch = new Date(timestamp + 10_000).toISOString()
  assert.deepEqual(mismatchBody, {
    error: {
      code: 'VERIFICATION_EQUIPMENT_MISMATCH',
      message: '지정한 장비 부위를 해제했는지 확인해 주세요.'
    },
    challenge: {
      ...challenge,
      remainingAttempts: 8,
      nextAttemptAt: afterMismatch
    }
  })
  assert.equal(await client.adventureOwner.count({ where: { adventureId: group.id } }), 0)

  timestamp += 10_000
  target.equipment = fullEquipment
    .filter(({ slotId }) => slotId !== challenge.slotId)
    .map((item) => (item.slotId === 'EARRING' ? { ...item, itemId: 'fixture-swapped' } : item))
  target.adventureName = '다른모험단'
  const changedAdventure = await confirm(first, challenge.id)
  assert.equal(await failureCode(changedAdventure, 409), 'VERIFICATION_IDENTITY_CHANGED')
  assert.equal(await client.adventureOwner.count({ where: { adventureId: group.id } }), 0)

  timestamp += 10_000
  target.adventureName = group.name
  target.characterName = '개명한캐릭터'
  const renamedCharacter = await confirm(first, challenge.id)
  assert.equal(await failureCode(renamedCharacter, 409), 'VERIFICATION_IDENTITY_CHANGED')
  assert.equal(await client.adventureOwner.count({ where: { adventureId: group.id } }), 0)

  timestamp += 10_000
  target.characterName = challenge.characterName
  const success = await confirm(first, challenge.id)
  assert.equal(success.status, 200)
  assert.equal(success.headers.get('Cache-Control'), 'no-store')
  assert.deepEqual(success.headers.getSetCookie(), [])
  assert.deepEqual(await success.json(), {
    adventureId: group.id.toString(),
    adventureName: group.name
  })
  assert.equal(
    await failureCode(await confirm(second, other.id, target.characterName), 404),
    'VERIFICATION_REQUEST_NOT_FOUND'
  )
  const beforeTransfer = await client.adventureOwner.findUniqueOrThrow({
    where: { adventureId: group.id }
  })
  assert.equal(beforeTransfer.accountId, first.id)
  assert.equal(beforeTransfer.anchorCharacterId, target.characterId)

  target.equipment = fullEquipment
  await saveEpicSoulEquipment(client, selected, { equipment: fullEquipment }, now())
  const beforeTransferCalls = externalCalls.length
  const transfer = await challengeOf(await start(second, group.name))
  assert.equal(externalCalls.length, beforeTransferCalls)
  assert.notEqual(transfer.id, other.id)
  const sameAnchor = await client.adventureVerification.findUniqueOrThrow({
    where: { id: transfer.id }
  })
  assert.deepEqual(sameAnchor.equipmentSnapshot, issued.equipmentSnapshot)
  target.equipment = fullEquipment.filter(({ slotId }) => slotId !== transfer.slotId)
  assert.equal((await confirm(second, transfer.id, target.characterName)).status, 200)
  assert.deepEqual(externalCalls.slice(beforeTransferCalls), [target.characterId])
  assert.equal(
    (await client.adventureOwner.findUniqueOrThrow({ where: { adventureId: group.id } })).accountId,
    second.id
  )

  const formerName = group.name
  const currentName = `새-${group.name}`
  gameData.set(target.characterId, null)
  const started = await start(first, formerName)
  const unavailable = await challengeOf(started)
  assert.deepEqual(externalCalls.slice(beforeTransferCalls), [target.characterId])
  const missingAnchor = await confirm(first, unavailable.id)
  assert.equal(await failureCode(missingAnchor, 409), 'VERIFICATION_IDENTITY_CHANGED')
  gameData.set(target.characterId, target)
  target.adventureName = currentName
  timestamp += 10_000
  const movedAnchor = await confirm(first, unavailable.id)
  assert.equal(await failureCode(movedAnchor, 409), 'VERIFICATION_IDENTITY_CHANGED')
  assert.equal(
    (await client.adventureOwner.findUniqueOrThrow({ where: { adventureId: group.id } })).accountId,
    second.id
  )
  await recordCharacter(client, {
    serverId: target.serverId,
    characterId: target.characterId,
    characterName: target.characterName,
    adventureName: currentName
  })
  const reusedNameGroup = await adventure('재사용', [77_000], gameData)
  const [newCharacter] = reusedNameGroup.characters
  assert.ok(newCharacter)
  const newProfile = gameData.get(newCharacter.characterId)
  assert.ok(newProfile)
  await client.adventure.update({ where: { id: reusedNameGroup.id }, data: { name: formerName } })
  newProfile.adventureName = formerName
  const reusedName = await challengeOf(await start(first, formerName))
  newProfile.equipment = fullEquipment.filter(({ slotId }) => slotId !== reusedName.slotId)
  assert.deepEqual(await (await confirm(first, reusedName.id, newProfile.characterName)).json(), {
    adventureId: reusedNameGroup.id.toString(),
    adventureName: formerName
  })
  assert.equal(
    (await client.adventureOwner.findUniqueOrThrow({ where: { adventureId: group.id } })).accountId,
    second.id
  )
  assert.equal(
    (await client.adventure.findUniqueOrThrow({ where: { id: group.id } })).name,
    currentName
  )
  assert.ok(logs.some((line) => line.includes('VERIFICATION_CHARACTER_NAME_MISMATCH')))
  for (const line of logs) {
    assert.ok(!line.includes(target.characterName))
    assert.ok(!line.includes(target.characterId))
    assert.ok(!line.includes(challenge.id))
    assert.ok(!line.includes(challenge.itemId))
    assert.ok(!line.includes(target.equipment[0]?.itemId ?? 'synthetic-item'))
  }
})

test('최신 기록이 빈 기존 인증 캐릭터는 추첨에서 빼고 소유권 이전을 확인할 때 소속을 대조한다', {
  skip: testDatabasePort === undefined
}, async (t) => {
  const { client, adventure, account } = configureDatabase(t)
  const gameData: GameData = new Map()
  let timestamp = Date.UTC(2026, 11, 23)
  const now = () => new Date(timestamp)
  const owner = await account(now())
  const applicant = await account(now())
  const group = await adventure('이전확인', [80_000, 75_000], gameData)
  const [anchor, member] = group.characters
  const target = gameData.get(member.characterId)
  const previous = gameData.get(anchor.characterId)
  assert.ok(target && previous)
  const verifiedAt = now()
  await client.adventureOwner.create({
    data: {
      accountId: owner.id,
      adventureId: group.id,
      anchorServerId: anchor.serverId,
      anchorCharacterId: anchor.characterId,
      verifiedAt
    }
  })
  await saveEpicSoulEquipment(client, anchor, { equipment: [] }, now())
  const { start, confirm, externalCalls } = await startApi(t, client, gameData, now)
  const started = await start(applicant, group.name)
  const issued = await challengeOf(started)
  assert.equal(issued.characterId, member.characterId)
  assert.equal(externalCalls.length, 0)
  const stored = await client.adventureVerification.findUniqueOrThrow({ where: { id: issued.id } })
  const slots = Object.fromEntries(fullEquipment.map(({ slotId, itemId }) => [slotId, itemId]))
  assert.deepEqual(stored.equipmentSnapshot, {
    ...slots,
    ownerCheck: 'on-confirm'
  })
  assert.ok(!('ownerCheck' in issued))
  const reused = await start(applicant, group.name)
  assert.deepEqual(await challengeOf(reused), issued)
  assert.equal(externalCalls.length, 0)
  target.equipment = fullEquipment.filter(({ slotId }) => slotId !== issued.slotId)

  for (const missingOrMoved of [null, { ...previous, adventureName: '다른모험단' }]) {
    gameData.set(anchor.characterId, missingOrMoved)
    const denied = await confirm(applicant, issued.id)
    assert.equal(await failureCode(denied, 409), 'VERIFICATION_IDENTITY_CHANGED')
    const retained = await client.adventureOwner.findUniqueOrThrow({
      where: { adventureId: group.id }
    })
    assert.equal(retained.accountId, owner.id)
    timestamp += 10_000
  }

  gameData.set(anchor.characterId, { ...previous, equipment: null })
  const failure = await confirm(applicant, issued.id)
  assert.equal(failure.status, 502)
  const body = await failure.json()
  assert.equal(body.error.code, 'VERIFICATION_EQUIPMENT_UNAVAILABLE')
  assert.equal(body.challenge.remainingAttempts, 7)
  assert.equal(body.challenge.nextAttemptAt, new Date(timestamp + 10_000).toISOString())

  timestamp += 10_000
  gameData.set(anchor.characterId, previous)
  const beforeSuccess = externalCalls.length
  assert.equal((await confirm(applicant, issued.id)).status, 200)
  assert.deepEqual(
    externalCalls.slice(beforeSuccess).sort(),
    [member.characterId, anchor.characterId].sort()
  )
  const transferred = await client.adventureOwner.findUniqueOrThrow({
    where: { adventureId: group.id }
  })
  assert.equal(transferred.accountId, applicant.id)
})

test('만료, 확인 횟수와 신규 발급의 시간당, 일일 rolling limit 경계를 지킨다', {
  skip: testDatabasePort === undefined
}, async (t) => {
  const { client, adventure, account } = configureDatabase(t)
  const gameData: GameData = new Map()
  const initial = Date.UTC(2026, 11, 23)
  let timestamp = initial
  const now = () => new Date(timestamp)
  const browser = await account(now())
  const group = await adventure('한도', [77_000], gameData)
  const { start, confirm, externalCalls } = await startApi(t, client, gameData, now)
  const first = await challengeOf(await start(browser, group.name))
  for (let attempt = 0; attempt < 10; attempt += 1) {
    timestamp = initial + attempt * 10_000
    const result = await confirm(browser, first.id, '틀린이름')
    assert.equal(result.status, 409)
    assert.equal((await result.json()).challenge.remainingAttempts, 9 - attempt)
  }
  timestamp += 10_000
  const exhausted = await confirm(browser, first.id, '틀린이름')
  assert.equal(await failureCode(exhausted, 429), 'VERIFICATION_ATTEMPTS_EXHAUSTED')
  assert.equal(externalCalls.length, 0)
  assert.deepEqual(await challengeOf(await start(browser, group.name)), {
    ...first,
    remainingAttempts: 0,
    nextAttemptAt: null
  })

  for (let block = 0; block < 4; block += 1) {
    for (let index = block === 0 ? 1 : 0; index < 5; index += 1) {
      timestamp = initial + block * hour + index * 10 * minute
      if (block === 0 && index === 1) {
        assert.equal(
          await failureCode(await confirm(browser, first.id, '틀린이름'), 404),
          'VERIFICATION_REQUEST_NOT_FOUND'
        )
      }
      const result = await challengeOf(await start(browser, group.name))
      assert.notEqual(result.id, first.id)
    }
    timestamp = initial + block * hour + 50 * minute
    const limited = await start(browser, group.name)
    assert.equal(await failureCode(limited, 429), 'VERIFICATION_ISSUE_LIMIT')
    if (block === 0) {
      assert.equal(limited.headers.get('Retry-After'), '600')
    }
  }
  timestamp = initial + day - 1
  const daily = await start(browser, group.name)
  assert.equal(await failureCode(daily, 429), 'VERIFICATION_ISSUE_LIMIT')
  assert.equal(daily.headers.get('Retry-After'), '1')
  timestamp += 1
  assert.notEqual((await challengeOf(await start(browser, group.name))).id, first.id)
  assert.equal(externalCalls.length, 0)
})

test('동일 캐릭터의 12개 조합을 서로 다른 계정에 배정하고 모두 사용 중이면 중복 배정하지 않는다', {
  skip: testDatabasePort === undefined
}, async (t) => {
  const { client, adventure, account } = configureDatabase(t)
  const gameData: GameData = new Map()
  const now = () => new Date(Date.UTC(2026, 11, 23))
  const group = await adventure('동시발급', [77_000], gameData)
  const browsers = await Promise.all(Array.from({ length: 13 }, () => account(now())))
  const { start } = await startApi(t, client, gameData, now)
  const results = await Promise.all(browsers.map((browser) => start(browser, group.name)))
  const successful = await Promise.all(
    results.filter(({ status }) => status === 200).map(challengeOf)
  )
  const [denied] = results.filter(({ status }) => status !== 200)
  assert.ok(denied)
  assert.equal(await failureCode(denied, 409), 'VERIFICATION_NO_COMBINATION')
  assert.equal(successful.length, 12)
  assert.deepEqual(new Set(successful.map(({ slotId }) => slotId)), new Set(slots))
  assert.equal(await client.adventureVerification.count({ where: { adventureId: group.id } }), 12)
})

test('동시 소유권 확정으로 한 모험단에 소유자가 둘 생기거나 계정의 10개 한도를 넘지 않는다', {
  skip: testDatabasePort === undefined
}, async (t) => {
  const { client, adventure, account } = configureDatabase(t)
  const gameData: GameData = new Map()
  let timestamp = Date.UTC(2026, 11, 23)
  const now = () => new Date(timestamp)
  const [first, second] = await Promise.all([account(now()), account(now())])
  const group = await adventure('동시확정', [77_000, 76_000], gameData)
  const repository = createDatabaseAdventureVerificationStore(client, now)

  async function issueAndReserve(
    owner: BrowserAccount,
    group: Awaited<ReturnType<typeof adventure>>,
    index: number
  ) {
    const character = group.characters[index]
    const [expected] = await repository.findAdventures(group.name)
    assert.ok(character && expected)
    const id = randomUUID()
    const issued = await repository.issue(id, owner.id, expected, [
      {
        ...character,
        jobName: '검신',
        slots: ['WEAPON'],
        equipmentSnapshot: Object.fromEntries(
          fullEquipment.map(({ slotId, itemId }) => [slotId, itemId])
        )
      }
    ])
    assert.equal(issued.kind, 'issued')
    const attempt = await repository.reserveAttempt(id, owner.id)
    assert.equal(attempt.kind, 'reserved')

    return {
      id,
      accountId: owner.id,
      adventureId: group.id,
      attemptCount: 1,
      observedAdventureName: group.name
    }
  }

  const left = await issueAndReserve(first, group, 0)
  const right = await issueAndReserve(second, group, 1)
  const race = await Promise.all([repository.claim(left), repository.claim(right)])
  assert.deepEqual(race.map(({ kind }) => kind).sort(), ['claimed', 'missing'])
  assert.equal(await client.adventureOwner.count({ where: { adventureId: group.id } }), 1)
  assert.equal(
    await client.adventureVerification.count({
      where: { adventureId: group.id, resolvedAt: null }
    }),
    0
  )

  const capAccount = await account(now())
  const existing = await Promise.all(
    Array.from({ length: 9 }, () => adventure('보유', [77_000], gameData))
  )
  await client.adventureOwner.createMany({
    data: existing.map(({ id, characters }) => ({
      adventureId: id,
      accountId: capAccount.id,
      anchorServerId: characters[0]?.serverId ?? 'cain',
      anchorCharacterId: characters[0]?.characterId ?? 'synthetic',
      verifiedAt: now()
    }))
  })
  const [tenth, eleventh] = await Promise.all([
    adventure('열번째후보', [77_000], gameData),
    adventure('다른후보', [77_000], gameData)
  ])
  const [a, b] = await Promise.all([
    issueAndReserve(capAccount, tenth, 0),
    issueAndReserve(capAccount, eleventh, 0)
  ])
  const capRace = await Promise.all([repository.claim(a), repository.claim(b)])
  assert.deepEqual(capRace.map(({ kind }) => kind).sort(), ['claimed', 'ownershipLimit'])
  assert.equal(await client.adventureOwner.count({ where: { accountId: capAccount.id } }), 10)

  const expiringGroup = await adventure('조회중만료', [77_000], gameData)
  const reserved = await issueAndReserve(first, expiringGroup, 0)
  timestamp += 10 * minute
  assert.equal((await repository.claim(reserved)).kind, 'missing')
  assert.equal(await client.adventureOwner.count({ where: { adventureId: expiringGroup.id } }), 0)
})

test('이미 연동된 모험단은 기존 요청을 재사용하지 않고, 인증 캐릭터를 확인할 수 없을 때만 ID로 재인증한다', {
  skip: testDatabasePort === undefined
}, async (t) => {
  const { client, adventure, account } = configureDatabase(t)
  const gameData: GameData = new Map()
  const now = () => new Date(Date.UTC(2026, 11, 23))
  const owner = await account(now())
  const group = await adventure('기존연동', [80_000, 79_000], gameData)
  const [anchor, replacement] = group.characters
  assert.ok(anchor && replacement)
  const replacementProfile = gameData.get(replacement.characterId)
  assert.ok(replacementProfile)
  const repository = createDatabaseAdventureVerificationStore(client, now)
  const [beforeOwnership] = await repository.findAdventures(group.name)
  assert.ok(beforeOwnership)
  const { start, confirm, request, externalCalls } = await startApi(t, client, gameData, now)
  const existing = await challengeOf(await start(owner, group.name))
  await client.adventureOwner.create({
    data: {
      accountId: owner.id,
      adventureId: group.id,
      anchorServerId: anchor.serverId,
      anchorCharacterId: anchor.characterId,
      verifiedAt: now()
    }
  })
  const issued = await client.adventureVerification.findMany({ where: { accountId: owner.id } })
  const byId = { adventureId: group.id.toString() }

  for (const body of [{ adventureName: group.name }, byId]) {
    const refused = await request(verificationPath, body, owner)
    assert.equal(refused.status, 409)
    assert.deepEqual(await refused.json(), {
      error: {
        code: 'VERIFICATION_ALREADY_OWNED',
        message: '이미 연동한 모험단입니다.'
      }
    })
  }
  assert.equal(externalCalls.length, 0)
  assert.deepEqual(
    await client.adventureVerification.findMany({ where: { accountId: owner.id } }),
    issued
  )

  const lateIssuance = await repository.issue(randomUUID(), owner.id, beforeOwnership, [])
  assert.deepEqual(lateIssuance, { kind: 'alreadyOwned' })

  await client.adventureVerification.update({
    where: { id: existing.id },
    data: { resolvedAt: now() }
  })
  await client.character.delete({
    where: {
      serverId_characterId: { serverId: anchor.serverId, characterId: anchor.characterId }
    }
  })
  gameData.set(anchor.characterId, null)
  assert.equal(await failureCode(await start(owner, group.name), 409), 'VERIFICATION_ALREADY_OWNED')
  const reissued = await challengeOf(await request(verificationPath, byId, owner))
  assert.equal(externalCalls.length, 0)
  assert.notEqual(reissued.id, existing.id)
  replacementProfile.equipment = fullEquipment.filter(({ slotId }) => slotId !== reissued.slotId)
  assert.equal(reissued.characterId, replacementProfile.characterId)
  assert.equal(reissued.characterName, replacementProfile.characterName)
  assert.equal(reissued.itemId, 'fixture-WEAPON')
  const confirmed = await confirm(owner, reissued.id)
  assert.deepEqual(externalCalls.sort(), [anchor.characterId, replacement.characterId].sort())
  assert.equal(confirmed.status, 200)
  assert.deepEqual(await confirmed.json(), {
    adventureId: group.id.toString(),
    adventureName: group.name
  })
  const updated = await client.adventureOwner.findUniqueOrThrow({
    where: { adventureId: group.id }
  })
  assert.equal(updated.anchorCharacterId, replacement.characterId)
})

test('다른 계정에는 제거한 캐릭터를 발급하지 않고 제거 전에 발급한 요청도 종료한다', {
  skip: testDatabasePort === undefined
}, async (t) => {
  const { client, adventure, account } = configureDatabase(t)
  const gameData: GameData = new Map()
  const now = () => new Date(Date.UTC(2026, 11, 23))
  const owner = await account(now())
  const applicant = await account(now())
  const group = await adventure('후보제거', [80_000, 79_000], gameData)
  const [anchor, member] = group.characters
  const verifiedAt = now()

  await client.adventureOwner.create({
    data: {
      accountId: owner.id,
      adventureId: group.id,
      anchorServerId: anchor.serverId,
      anchorCharacterId: anchor.characterId,
      verifiedAt
    }
  })
  const { start, confirm, externalCalls } = await startApi(t, client, gameData, now)
  const settings = createDatabaseAdventureSettingsStore(client)
  const issued = await challengeOf(await start(applicant, group.name))
  assert.equal(issued.characterId, anchor.characterId)

  const target = { serverId: anchor.serverId, characterId: anchor.characterId }
  await settings.updateCharacters(owner.id, group.id, { targets: [target], visibility: 'removed' })
  const rejected = await confirm(applicant, issued.id)
  assert.equal(rejected.status, 404)
  assert.ok(!('challenge' in (await rejected.json())))

  const replacement = await challengeOf(await start(applicant, group.name))
  assert.equal(replacement.characterId, member.characterId)

  await settings.updateCharacters(owner.id, group.id, { targets: 'all', visibility: 'removed' })
  const empty = await start(applicant, group.name)
  assert.equal(empty.status, 409)
  const body = await empty.json()
  assert.equal(body.error.code, 'VERIFICATION_NO_CANDIDATE')
  assert.ok(!('challenge' in body))
  assert.deepEqual(externalCalls, [])
})

test('재인증은 유효한 일반 후보를 우선하고 모두 제거했으면 현재 소유자만 제거한 캐릭터로 복구한다', {
  skip: testDatabasePort === undefined
}, async (t) => {
  const { client, adventure, account } = configureDatabase(t)
  const gameData: GameData = new Map()
  const now = () => new Date(Date.UTC(2026, 11, 23))
  const owner = await account(now())
  const other = await account(now())
  const settings = createDatabaseAdventureSettingsStore(client)
  const { request, confirm } = await startApi(t, client, gameData, now)

  for (const scenario of ['일부제거', '전체제거', '일반후보장비없음']) {
    const group = await adventure(scenario, [85_000, 80_000, 79_000], gameData)

    const [anchor, removed, active] = group.characters
    const verifiedAt = now()

    await client.adventureOwner.create({
      data: {
        accountId: owner.id,
        adventureId: group.id,
        anchorServerId: anchor.serverId,
        anchorCharacterId: anchor.characterId,
        verifiedAt
      }
    })

    const key = { serverId: removed.serverId, characterId: removed.characterId }
    await settings.updateCharacters(owner.id, group.id, {
      targets: scenario === '전체제거' ? 'all' : [key],
      visibility: 'removed'
    })
    await client.character.delete({
      where: {
        serverId_characterId: { serverId: anchor.serverId, characterId: anchor.characterId }
      }
    })
    gameData.set(anchor.characterId, null)

    if (scenario === '일반후보장비없음') {
      await saveEpicSoulEquipment(client, active, { equipment: [] }, now())
    }

    const adventureId = group.id.toString()
    const byId = { adventureId }
    const denied = await request(verificationPath, byId, other)
    assert.equal(await failureCode(denied, 404), 'VERIFICATION_ADVENTURE_NOT_FOUND')
    const issued = await challengeOf(await request(verificationPath, byId, owner))
    assert.equal(
      issued.characterId,
      scenario === '일부제거' ? active.characterId : removed.characterId
    )

    const profile = gameData.get(issued.characterId)
    assert.ok(profile)
    profile.equipment = fullEquipment.filter(({ slotId }) => slotId !== issued.slotId)
    const confirmed = await confirm(owner, issued.id)
    assert.equal(confirmed.status, 200)

    await settings.updateCharacters(owner.id, group.id, { targets: [key], visibility: 'public' })
    const roster = await readOwnedAdventureCharacters(client, owner.id, group.id)
    assert.equal(
      roster.characters.find((row) => row.characterId === removed.characterId)?.visibility,
      'public'
    )
  }
})

test('인증 요청을 발급한 뒤 이름이 중복되거나 소유자나 기준 캐릭터가 바뀌면 권한을 넘기지 않는다', {
  skip: testDatabasePort === undefined
}, async (t) => {
  const { client, adventure, account } = configureDatabase(t)
  const gameData: GameData = new Map()
  const now = () => new Date(Date.UTC(2026, 11, 23))
  const applicant = await account(now())
  const owner = await account(now())
  const other = await account(now())
  const repository = createDatabaseAdventureVerificationStore(client, now)
  for (const change of ['duplicate', 'owner', 'anchor', 'deleted']) {
    const group = await adventure(change, [77000, 76000], gameData)
    const [anchor, target] = group.characters
    const where = { adventureId: group.id }
    await client.adventureOwner.create({
      data: {
        ...where,
        accountId: owner.id,
        anchorCharacterId: anchor.characterId,
        anchorServerId: anchor.serverId,
        verifiedAt: now()
      }
    })
    const [expected] = await repository.findAdventures(group.name)
    const id = randomUUID()
    const issued = await repository.issue(id, applicant.id, expected, [
      {
        ...target,
        jobName: '검신',
        slots: ['WEAPON'],
        equipmentSnapshot: { WEAPON: 'fixture-WEAPON' }
      }
    ])
    assert.equal(issued.kind, 'issued')
    const attempt = await repository.reserveAttempt(id, applicant.id)
    assert.equal(attempt.kind, 'reserved')
    if (change === 'duplicate') {
      const duplicate = await adventure('선점', [75000], gameData)
      await recordCharacter(client, { ...duplicate.characters[0], adventureName: group.name })
    } else if (change === 'owner') {
      await client.adventureOwner.update({ where, data: { accountId: other.id } })
    } else if (change === 'anchor') {
      await client.adventureOwner.update({ where, data: { anchorCharacterId: target.characterId } })
    } else {
      await client.adventureOwner.delete({ where })
    }
    const before = await client.adventureOwner.findUnique({ where })
    const result = await repository.claim({
      ...where,
      id,
      accountId: applicant.id,
      attemptCount: 1,
      observedAdventureName: group.name
    })
    assert.equal(result.kind, 'identityChanged', change)
    assert.deepEqual(await client.adventureOwner.findUnique({ where }), before)
  }
})

test('인증 확정이 동명 검사를 마친 동안에는 다른 모험단의 대기 분리가 같은 이름의 새 ID를 만들지 않는다', {
  skip: testDatabasePort === undefined,
  timeout: 10000
}, async (t) => {
  const { client, adventure, account } = configureDatabase(t)
  const gameData: GameData = new Map()
  const group = await adventure('인증 대상', [77000], gameData)
  const source = await adventure('분리 대상', [78000, 74000], gameData)
  const [target] = group.characters
  const [anchor, pending] = source.characters
  const owner = await account(new Date())
  const applicant = await account(new Date())
  await client.adventureOwner.create({
    data: {
      accountId: owner.id,
      adventureId: source.id,
      anchorServerId: anchor.serverId,
      anchorCharacterId: anchor.characterId,
      verifiedAt: new Date(1000)
    }
  })
  await client.adventurePendingMembership.create({
    data: {
      adventureId: source.id,
      serverId: pending.serverId,
      characterId: pending.characterId,
      observedName: group.name,
      observedAt: new Date(2000)
    }
  })
  const repository = createDatabaseAdventureVerificationStore(client)
  const [expected] = await repository.findAdventures(group.name)
  const id = randomUUID()
  const issued = await repository.issue(id, applicant.id, expected, [
    {
      ...target,
      jobName: '검신',
      slots: ['WEAPON'],
      equipmentSnapshot: { WEAPON: 'fixture-WEAPON' }
    }
  ])
  assert.equal(issued.kind, 'issued')
  assert.equal((await repository.reserveAttempt(id, applicant.id)).kind, 'reserved')

  async function blockedBy(pid: number) {
    const [row] = await client.$queryRaw<{ pid: number }[]>`
      SELECT pid FROM pg_stat_activity WHERE ${pid} = ANY(pg_blocking_pids(pid))
    `

    return row
  }
  // 인증이 동명 개수를 읽은 다음 후보 캐릭터를 잠그는 지점에서 기다리게 한다.
  const { claim, split, waiting } = await client.$transaction(async (transaction) => {
    const [holder] = await transaction.$queryRaw<{ pid: number }[]>`
      SELECT pg_backend_pid() AS pid FROM characters WHERE server_id=${target.serverId} AND character_id=${target.characterId} FOR UPDATE
    `
    const claim = repository.claim({
      id,
      accountId: applicant.id,
      adventureId: group.id,
      attemptCount: 1,
      observedAdventureName: group.name
    })
    let claimant = await blockedBy(holder.pid)
    while (claimant === undefined) {
      await delay(5, undefined, { signal: t.signal })
      claimant = await blockedBy(holder.pid)
    }
    let completed = false
    const split = recordCharacter(client, { ...anchor, adventureName: randomUUID() }).finally(
      () => {
        completed = true
      }
    )
    while (!completed && (await blockedBy(claimant.pid)) === undefined) {
      await delay(5, undefined, { signal: t.signal })
    }
    const waiting = !completed

    return { claim, split, waiting }
  })
  const [result] = await Promise.all([claim, split])
  assert.equal(waiting, true)
  assert.equal(result.kind, 'claimed')
  assert.equal(await client.adventure.count({ where: { name: group.name } }), 1)
  const moved = await client.character.findUniqueOrThrow({
    where: {
      serverId_characterId: { serverId: pending.serverId, characterId: pending.characterId }
    },
    include: { pendingMembership: true }
  })
  assert.equal(moved.adventureId, group.id)
  assert.equal(moved.pendingMembership?.adventureId, source.id)
})
