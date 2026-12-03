import assert from 'node:assert/strict'
import {
  createDatabaseClient,
  readCharacterStats,
  readDatabaseConfiguration,
  readFameRanking,
  recordCharacterBasic,
  recordCharacterScore,
  recordCharacterSets,
  recordCharacterSkillStyle,
  recordItemDictionary
} from '@dfragon/database'
import {
  StatsJobService,
  createCharacterStatsJob
} from './dist/application/ranking-stats/stats-jobs.js'
import { DatabaseStatsJobRepository } from './dist/infrastructure/database/stats-jobs.js'

// 합성 캐릭터다. 앞 단계가 넣은 행이 있어 통계는 넣기 전후의 차이로 확인한다.
const jobId = 'synthetic-rank-job'
const limitJobId = 'synthetic-limit-job'
const bucketJobId = 'synthetic-bucket-job'
const basic = (serverId, characterId, jobGrowId, fame, job = jobId) => ({
  serverId,
  characterId,
  characterName: `합성${characterId}`,
  adventureName: '합성랭킹모험단',
  level: 115,
  jobId: job,
  jobGrowId,
  jobName: '합성직업',
  jobGrowName: `眞 합성${jobGrowId}`,
  fame,
  guildId: null,
  guildName: null
})
const ids = (rows) => rows.map(({ serverId, characterId }) => `${serverId}/${characterId}`)
const bucketCounts = ({ fameDistribution }) =>
  new Map(fameDistribution.map(({ from, to, count }) => [from, { to, count }]))
const serverCounts = ({ servers }) =>
  new Map(servers.map(({ serverId, count }) => [serverId, count]))

const client = createDatabaseClient(readDatabaseConfiguration(process.env))
try {
  const before = await readCharacterStats(client)
  // 1천 단위 구간 경계 앞뒤의 명성(69999, 70000, 79999, 80000, 124999, 125000)과 명성이 없는 캐릭터를 둔다.
  for (const character of [
    basic('cain', 'rank-a1', 'grow-a', 80000),
    basic('siroco', 'rank-a2', 'grow-a', 79999),
    basic('cain', 'rank-b1', 'grow-b', 70000),
    basic('cain', 'rank-b2', 'grow-b', 69999),
    basic('bakal', 'rank-no-fame', 'grow-b', null),
    basic('bakal', 'bucket-1', 'grow-bucket', 124500, bucketJobId),
    basic('bakal', 'bucket-2', 'grow-bucket', 124999, bucketJobId),
    basic('bakal', 'bucket-3', 'grow-bucket', 125000, bucketJobId)
  ]) {
    await recordCharacterBasic(client, character)
  }
  await recordCharacterBasic(client, {
    ...basic('bakal', 'bucket-not-awakened', 'grow-bucket', 124700, bucketJobId),
    jobGrowName: '합성grow-bucket'
  })
  const scoreEngine = {
    package: 'dnfscore-native 0.4.2',
    rulesRev: 'rev14',
    bundleId: 'phase32-rev14d'
  }
  for (const [characterId, kind, score] of [
    ['rank-a1', 'equipment', 1234567],
    ['rank-b2', 'buff', 4321000]
  ]) {
    await recordCharacterScore(client, {
      serverId: 'cain',
      characterId,
      job: null,
      kind,
      score,
      calculatedAt: new Date(),
      engine: scoreEngine
    })
  }
  for (let index = 1; index <= 101; index++) {
    await recordCharacterBasic(
      client,
      basic('prey', `limit-${index}`, 'grow-limit', 200000 + index, limitJobId)
    )
  }

  const ranking = await readFameRanking(client, { jobId }, 100)
  assert.deepEqual(ids(ranking), ['cain/rank-a1', 'siroco/rank-a2', 'cain/rank-b1', 'cain/rank-b2'])
  const [top] = ranking
  assert.ok(top.fetchedAt instanceof Date)
  assert.deepEqual(
    { ...top, fetchedAt: undefined },
    {
      ...basic('cain', 'rank-a1', 'grow-a', 80000),
      fetchedAt: undefined,
      dealerSkillLearned: null,
      score: { kind: 'equipment', value: 1234567, approximateSource: null },
      equipmentSet: null,
      oathSet: null
    }
  )
  assert.deepEqual(
    ranking.map(({ characterId, score }) => [characterId, score]),
    [
      ['rank-a1', { kind: 'equipment', value: 1234567, approximateSource: null }],
      ['rank-a2', null],
      ['rank-b1', null],
      ['rank-b2', { kind: 'buff', value: 4321000, approximateSource: null }]
    ]
  )
  assert.deepEqual(ids(await readFameRanking(client, { jobId, jobGrowId: 'grow-b' }, 100)), [
    'cain/rank-b1',
    'cain/rank-b2'
  ])
  assert.deepEqual(
    ids(await readFameRanking(client, { jobId, fameFrom: 69999, fameTo: 79999 }, 100)),
    ['siroco/rank-a2', 'cain/rank-b1', 'cain/rank-b2']
  )
  const limited = await readFameRanking(client, { jobId: limitJobId }, 100)
  assert.equal(limited.length, 100)
  assert.deepEqual([limited[0].fame, limited.at(-1).fame], [200101, 200002])
  const overall = await readFameRanking(client, {}, 100)
  assert.equal(overall.length, 100)
  assert.equal(overall[0].fame, 200101)

  const after = await readCharacterStats(client)
  assert.equal(after.total - before.total, 109)
  const serversBefore = serverCounts(before)
  assert.deepEqual(
    [...serverCounts(after)]
      .map(([serverId, count]) => [serverId, count - (serversBefore.get(serverId) ?? 0)])
      .filter(([, added]) => added > 0)
      .sort(),
    [
      ['bakal', 4],
      ['cain', 3],
      ['prey', 101],
      ['siroco', 1]
    ]
  )
  const bucketsBefore = bucketCounts(before)
  assert.deepEqual(
    [...bucketCounts(after)]
      .map(([from, { to, count }]) => [from, to, count - (bucketsBefore.get(from)?.count ?? 0)])
      .filter(([, , added]) => added > 0),
    [
      [69000, 70000, 1],
      [70000, 71000, 1],
      [79000, 80000, 1],
      [80000, 81000, 1],
      [124000, 125000, 2],
      [125000, 126000, 1],
      [200000, 201000, 101]
    ]
  )
  assert.deepEqual(
    after.jobs.filter((job) => job.jobId === bucketJobId),
    [
      {
        jobId: bucketJobId,
        jobGrowId: 'grow-bucket',
        jobName: '합성직업',
        jobGrowName: '眞 합성grow-bucket',
        count: 3,
        averageFame: 124833,
        fameBuckets: [{ from: 120000, to: 130000, count: 3 }]
      }
    ]
  )
  assert.deepEqual(
    after.jobs.filter((job) => job.jobId === jobId),
    [
      {
        jobId,
        jobGrowId: 'grow-b',
        jobName: '합성직업',
        jobGrowName: '眞 합성grow-b',
        count: 3,
        averageFame: 69999.5,
        fameBuckets: [
          { from: 60000, to: 70000, count: 1 },
          { from: 70000, to: 80000, count: 1 }
        ]
      },
      {
        jobId,
        jobGrowId: 'grow-a',
        jobName: '합성직업',
        jobGrowName: '眞 합성grow-a',
        count: 2,
        averageFame: 79999.5,
        fameBuckets: [
          { from: 70000, to: 80000, count: 1 },
          { from: 80000, to: 90000, count: 1 }
        ]
      }
    ]
  )

  // network namespace를 함께 쓰는 API 컨테이너를 불러 runtime 연결과 저장분 읽기까지 확인한다.
  const get = async (path) => {
    const response = await fetch(new URL(path, 'http://127.0.0.1:3000'))
    assert.equal(response.status, 200, path)

    return response.json()
  }
  const rankingAnswer = await get(`/rankings/fame?jobId=${jobId}&jobGrowId=grow-b`)
  assert.deepEqual(
    rankingAnswer.characters.map(({ characterId, score }) => [characterId, score]),
    [
      ['rank-b1', null],
      ['rank-b2', { calculator: 'buff', value: 4321000, approximate: null }]
    ]
  )
  assert.equal(
    rankingAnswer.characters.some((row) => Object.hasOwn(row, 'rank')),
    false
  )
  assert.deepEqual(await get('/stats'), {
    total: 0,
    servers: [],
    jobs: [],
    fameDistribution: [],
    computedAt: null
  })
  const statsJob = createCharacterStatsJob(
    new StatsJobService(new DatabaseStatsJobRepository(client))
  )
  await statsJob.run({}, { reportProgress: () => {} })
  const { computedAt } = await client.characterStatsSnapshot.findUniqueOrThrow({
    where: { id: 1 }
  })
  const statsAnswer = await get('/stats')
  assert.equal(statsAnswer.computedAt, computedAt.toISOString())
  assert.equal(statsAnswer.total, after.total)
  assert.deepEqual(
    statsAnswer.jobs
      .filter((job) => job.jobId === jobId)
      .map(({ jobGrowId, averageFame }) => [jobGrowId, averageFame]),
    [
      ['grow-b', 70000],
      ['grow-a', 80000]
    ]
  )
  // 요청은 계산하지 않으므로 저장 뒤 더한 캐릭터는 다음 job 실행 전까지 응답에 들지 않는다.
  await recordCharacterBasic(client, basic('cain', 'rank-after-snapshot', 'grow-a', 90000))
  assert.deepEqual(await get('/stats'), statsAnswer)

  // 직업별 명성 구간을 저장하기 전에 만든 스냅샷도 구간을 빈 배열로 채워 내려준다.
  const savedStats = await client.characterStatsSnapshot.findUniqueOrThrow({ where: { id: 1 } })
  const jobsWithoutBuckets = savedStats.jobs.map(({ fameBuckets: _fameBuckets, ...job }) => job)
  await client.characterStatsSnapshot.update({
    where: { id: 1 },
    data: { jobs: jobsWithoutBuckets }
  })
  assert.deepEqual(
    (await get('/stats')).jobs.map(({ fameBuckets }) => fameBuckets),
    savedStats.jobs.map(() => [])
  )
  await client.characterStatsSnapshot.update({ where: { id: 1 }, data: { jobs: savedStats.jobs } })

  // 두 세트를 낀 캐릭터 105명이다. 99~102위가 같은 명성이고 서버가 번갈아, 5쪽과 6쪽 사이인 100위와 101위 경계가 같은 명성의 서버 순서에 걸린다.
  const fairy = { id: 'set-rank-fairy', name: '소울 페어리 세트' }
  const golden = { id: 'set-rank-golden', name: '영원히 이어지는 황금향 세트' }
  const dragon = (option) => ({ id: 16204, name: '야망의 용투 서약', option })
  const setCharacters = Array.from({ length: 105 }, (_, index) => {
    const serverId = index % 2 === 0 ? 'cain' : 'siroco'
    const characterId = `set-rank-${String(index).padStart(3, '0')}`
    const fame = 160000 - (index >= 98 && index <= 101 ? 98 : index)
    const jobGrowId = index === 0 ? 'grow-set-other' : 'grow-set'
    const option = index % 3 === 0 ? '용투 : 세계를 태우는 불꽃' : '용투 : 합성 선택지'

    // 모두 같은 무기를 끼고, 짝수 번째만 같은 유일 장비 반지를 낀다.
    const items = [
      {
        slotId: 'WEAPON',
        itemId: 'item-rank-weapon',
        itemName: '합성 랭킹 무기',
        typeDetail: '도'
      },
      ...(index % 2 === 0
        ? [
            {
              slotId: 'RING',
              itemId: 'item-rank-ring',
              itemName: '합성 랭킹 반지',
              typeDetail: '반지'
            }
          ]
        : [])
    ]

    return { serverId, characterId, fame, jobGrowId, option, items }
  })
  const setFilteredJob = 'synthetic-set-rank-job'

  for (const { serverId, characterId, fame, jobGrowId, option, items } of setCharacters) {
    await recordCharacterBasic(
      client,
      basic(serverId, characterId, jobGrowId, fame, setFilteredJob)
    )
    await recordCharacterSets(client, {
      serverId,
      characterId,
      equipmentSet: fairy,
      oathSet: dragon(option),
      oathUpgrade: [],
      items,
      fetchedAt: new Date()
    })
  }

  for (const [characterId, equipmentSet, oathSet] of [
    ['set-rank-fairy-only', fairy, null],
    ['set-rank-golden', golden, dragon('용투 : 세계를 태우는 불꽃')]
  ]) {
    await recordCharacterBasic(
      client,
      basic('cain', characterId, 'grow-set', 170000, setFilteredJob)
    )
    await recordCharacterSets(client, {
      serverId: 'cain',
      characterId,
      equipmentSet,
      oathSet,
      oathUpgrade: [],
      items: [],
      fetchedAt: new Date()
    })
  }

  const expectedOrder = setCharacters
    .toSorted(
      (left, right) =>
        right.fame - left.fame ||
        left.serverId.localeCompare(right.serverId) ||
        left.characterId.localeCompare(right.characterId)
    )
    .map(({ characterId }) => characterId)
  const readAllPages = async (query) => {
    const first = await get(`/rankings/fame?${query}`)
    const rest = []

    for (let page = 2; page <= first.pageCount; page += 1) {
      rest.push(await get(`/rankings/fame?${query}&page=${page}`))
    }

    return [first, ...rest]
  }
  const bothSetsQuery = `jobId=${setFilteredJob}&equipmentSetId=${fairy.id}&oathSetId=16204`
  const bothSetsPages = await readAllPages(bothSetsQuery)
  const bothSetsRows = bothSetsPages.flatMap(({ characters }) => characters)
  assert.deepEqual(
    bothSetsPages.map(({ characters }) => characters.length),
    [20, 20, 20, 20, 20, 5]
  )
  assert.deepEqual(
    bothSetsRows.map(({ characterId }) => characterId),
    expectedOrder
  )
  const [lastOfFirstPage, firstOfSecondPage] = bothSetsRows.slice(99, 101)
  assert.equal(lastOfFirstPage.fame, firstOfSecondPage.fame)
  assert.notEqual(lastOfFirstPage.serverId, firstOfSecondPage.serverId)
  assert.deepEqual(bothSetsRows[0].equipmentSet, fairy)
  assert.deepEqual(bothSetsRows[0].oathSet, dragon('용투 : 세계를 태우는 불꽃'))

  const growPages = await readAllPages(`${bothSetsQuery}&jobGrowId=grow-set-other`)
  assert.deepEqual(
    growPages.flatMap(({ characters }) => characters.map(({ characterId }) => characterId)),
    ['set-rank-000']
  )
  const optionRows = (
    await readAllPages(
      `${bothSetsQuery}&oathSetOption=${encodeURIComponent('용투 : 세계를 태우는 불꽃')}`
    )
  ).flatMap(({ characters }) => characters)
  assert.equal(optionRows.length, 35)
  assert.ok(optionRows.every(({ oathSet }) => oathSet.option === '용투 : 세계를 태우는 불꽃'))
  const equipmentRows = (
    await readAllPages(`jobId=${setFilteredJob}&equipmentSetId=${fairy.id}`)
  ).flatMap(({ characters }) => characters)
  assert.deepEqual(
    equipmentRows.slice(0, 2).map(({ characterId, oathSet }) => [characterId, oathSet]),
    [
      ['set-rank-fairy-only', null],
      ['set-rank-000', dragon('용투 : 세계를 태우는 불꽃')]
    ]
  )
  assert.equal(equipmentRows.length, 106)

  const weaponPages = await readAllPages(`jobId=${setFilteredJob}&itemIds=item-rank-weapon`)
  const weaponRows = weaponPages.flatMap(({ characters }) => characters)
  assert.deepEqual(
    weaponPages.map(({ characters }) => characters.length),
    [20, 20, 20, 20, 20, 5]
  )
  assert.deepEqual(
    weaponRows.map(({ characterId }) => characterId),
    expectedOrder
  )

  const ringHolders = setCharacters
    .filter((_, index) => index % 2 === 0)
    .map(({ characterId }) => characterId)
  const bothItemRows = (
    await readAllPages(`jobId=${setFilteredJob}&itemIds=item-rank-weapon,item-rank-ring`)
  ).flatMap(({ characters }) => characters)
  assert.deepEqual(
    bothItemRows.map(({ characterId }) => characterId),
    expectedOrder.filter((characterId) => ringHolders.includes(characterId))
  )

  const filteredItemRows = (
    await readAllPages(`${bothSetsQuery}&jobGrowId=grow-set-other&itemIds=item-rank-ring`)
  ).flatMap(({ characters }) => characters)
  assert.deepEqual(
    filteredItemRows.map(({ characterId }) => characterId),
    ['set-rank-000']
  )
  assert.deepEqual(await get(`/rankings/fame?itemIds=item-rank-nobody`), {
    characters: [],
    pageCount: 0
  })

  // 접두사만 다른 무기는 저장분의 이름, 종류와 사전의 등급이 같을 때 묶는다. 이름만 같은 에픽과 낫은 묶지 않고,
  // 저장분에 없는 item-rank-variant-new는 고른 itemId로만 찾는다.
  const variantJob = 'synthetic-variant-rank-job'
  const variantWearers = [
    ['variant-rank-plain', 'item-rank-variant', '합성 변형 무기', '도', '태초'],
    ['variant-rank-sick', 'item-rank-variant-sick', '검은 질병의 합성 변형 무기', '도', '태초'],
    [
      'variant-rank-repressed',
      'item-rank-variant-repressed',
      '억압 - 합성 변형 무기',
      '도',
      '태초'
    ],
    ['variant-rank-other', 'item-rank-variant-other', '합성 다른 변형 무기', '도', '태초'],
    ['variant-rank-epic', 'item-rank-variant-epic', '합성 변형 무기', '도', '에픽'],
    ['variant-rank-scythe', 'item-rank-variant-scythe', '합성 변형 무기', '낫', '태초'],
    ['variant-rank-new', 'item-rank-variant-new', '검은 질병의 합성 변형 무기', '도', '태초']
  ]

  for (const [index, [characterId, itemId, itemName, typeDetail]] of variantWearers.entries()) {
    await recordCharacterBasic(
      client,
      basic('cain', characterId, 'grow-variant', 90000 - index, variantJob)
    )
    await recordCharacterSets(client, {
      serverId: 'cain',
      characterId,
      equipmentSet: null,
      oathSet: null,
      oathUpgrade: [],
      items: [
        { slotId: 'WEAPON', itemId, itemName, typeDetail },
        ...(characterId === 'variant-rank-sick'
          ? [
              {
                slotId: 'RING',
                itemId: 'item-rank-variant-ring',
                itemName: '합성 변형 반지',
                typeDetail: '반지'
              }
            ]
          : [])
      ],
      fetchedAt: new Date()
    })
  }

  const adoptedVariants = variantWearers.slice(0, -1)

  for (const [, itemId, itemName, typeDetail] of adoptedVariants) {
    await client.$executeRaw`
      INSERT INTO item_adoption
        (sample, job_id, job_grow_id, role, slot_id, item_id, item_name, item_type_detail, count, computed_at)
      VALUES ('all', ${variantJob}, 'grow-variant', 'all', 'WEAPON', ${itemId}, ${itemName}, ${typeDetail}, 1, now())`
  }

  await recordItemDictionary(
    client,
    variantWearers.map(([, itemId, , typeDetail, itemRarity]) => ({
      itemId,
      availableLevel: 115,
      itemType: '무기',
      itemTypeDetail: typeDetail,
      itemRarity,
      setItemId: null,
      setItemName: null
    }))
  )

  const variantRows = async (itemIds) =>
    (await readAllPages(`jobId=${variantJob}&itemIds=${itemIds}`)).flatMap(({ characters }) =>
      characters.map(({ characterId }) => characterId)
    )

  assert.deepEqual(await variantRows('item-rank-variant'), [
    'variant-rank-plain',
    'variant-rank-sick',
    'variant-rank-repressed'
  ])
  assert.deepEqual(await variantRows('item-rank-variant-sick'), [
    'variant-rank-plain',
    'variant-rank-sick',
    'variant-rank-repressed'
  ])
  assert.deepEqual(await variantRows('item-rank-variant-new'), ['variant-rank-new'])
  assert.deepEqual(await variantRows('item-rank-variant-epic'), ['variant-rank-epic'])
  assert.deepEqual(await variantRows('item-rank-variant-scythe'), ['variant-rank-scythe'])
  // 반지를 낀 캐릭터가 더 적어 반지로 먼저 모으고, 무기 묶음은 나머지 조건으로 거른다.
  assert.deepEqual(await variantRows('item-rank-variant,item-rank-variant-ring'), [
    'variant-rank-sick'
  ])

  const evolutionSkill = '합성 랭킹 스킬 (각성)'
  const styledCharacters = setCharacters.slice(0, -1)

  for (const [index, { serverId, characterId, jobGrowId }] of styledCharacters.entries()) {
    await recordCharacterSkillStyle(client, {
      serverId,
      characterId,
      jobId: setFilteredJob,
      jobGrowId,
      skills: [],
      evolutions: [
        { name: evolutionSkill, type: index % 3 === 0 ? 1 : 2 },
        { name: '합성 랭킹 보조 스킬', type: 1 }
      ],
      enhancements: [],
      chain: null,
      fetchedAt: new Date()
    })
  }

  const evolutionQuery = (type) =>
    `jobId=${setFilteredJob}&jobGrowId=grow-set&evolutions=${encodeURIComponent(`${evolutionSkill}~${type}`)}`
  const typeOneQuery = evolutionQuery(1)
  const typeTwoQuery = evolutionQuery(2)
  const withAuxiliaryAndRingQuery = `${typeOneQuery}${encodeURIComponent(',합성 랭킹 보조 스킬~1')}&itemIds=item-rank-ring&equipmentSetId=${fairy.id}`
  const unselectedAuxiliaryQuery = `${typeOneQuery}${encodeURIComponent(',합성 랭킹 보조 스킬~2')}`
  const styledInGrow = styledCharacters
    .map(({ characterId, jobGrowId }, index) => ({ characterId, jobGrowId, index }))
    .filter(({ jobGrowId }) => jobGrowId === 'grow-set')
  const styledInGrowIds = styledInGrow.map(({ characterId }) => characterId)
  const typeOne = styledInGrow
    .filter(({ index }) => index % 3 === 0)
    .map(({ characterId }) => characterId)
  const typeTwo = styledInGrow
    .filter(({ index }) => index % 3 !== 0)
    .map(({ characterId }) => characterId)
  const inOrder = (characterIds) =>
    expectedOrder.filter((characterId) => characterIds.includes(characterId))
  const evolutionIds = async (query) =>
    (await readAllPages(query)).flatMap(({ characters }) =>
      characters.map(({ characterId }) => characterId)
    )
  // 보조 스킬은 스킬 스타일이 있는 103명이 모두 골라 여러 page에 걸친다.
  const auxiliaryQuery = `jobId=${setFilteredJob}&jobGrowId=grow-set&evolutions=${encodeURIComponent('합성 랭킹 보조 스킬~1')}`
  const auxiliaryPages = await readAllPages(auxiliaryQuery)
  assert.deepEqual(
    auxiliaryPages.map(({ characters }) => characters.length),
    [20, 20, 20, 20, 20, 3]
  )
  assert.deepEqual(
    auxiliaryPages.flatMap(({ characters }) => characters.map(({ characterId }) => characterId)),
    inOrder(styledInGrowIds)
  )
  assert.deepEqual(await evolutionIds(typeOneQuery), inOrder(typeOne))
  assert.deepEqual(await evolutionIds(typeTwoQuery), inOrder(typeTwo))
  assert.deepEqual(
    await evolutionIds(withAuxiliaryAndRingQuery),
    inOrder(typeOne).filter((characterId) => ringHolders.includes(characterId))
  )
  assert.deepEqual(await evolutionIds(unselectedAuxiliaryQuery), [])
  const missingGrowResponse = await fetch(
    new URL(`/rankings/fame?jobId=${setFilteredJob}&evolutions=a~1`, 'http://127.0.0.1:3000')
  )
  assert.equal(missingGrowResponse.status, 400)
  // 다음 단계의 스킬 스타일 점검이 테이블 전체를 비교하므로 여기서 넣은 행을 지운다.
  await client.$executeRaw`DELETE FROM character_skill_styles WHERE job_id = ${setFilteredJob}`

  // 1만 명이 낀 아이템은 먼저 모으지 않고 명성 index를 따라 읽는 분기를 탄다. 행을 SQL로 한 번에 넣는다.
  const commonJob = 'synthetic-common-item-job'
  await client.$executeRaw`
    INSERT INTO characters
      (server_id, character_id, character_name, adventure_id, level, job_id, job_grow_id, job_name, job_grow_name, fame, sets_fetched_at)
    SELECT 'cain', 'common-' || g, '합성common' || g, (SELECT id FROM adventures ORDER BY id LIMIT 1), 115,
      ${commonJob}, 'grow-common', '합성직업', '眞 합성전직', 10000 + g / 2, now()
    FROM generate_series(1, 10000) g`
  await client.$executeRaw`
    INSERT INTO character_items (server_id, character_id, slot_id, item_id, item_name)
    SELECT 'cain', 'common-' || g, 'WEAPON', 'item-rank-common', '합성 흔한 무기'
    FROM generate_series(1, 10000) g`
  const commonExpected = (
    await client.$queryRaw`
      SELECT character_id AS "characterId" FROM characters
      WHERE job_id = ${commonJob}
      ORDER BY fame DESC, server_id, character_id
      LIMIT 200`
  ).map(({ characterId }) => characterId)
  const commonPages = await Promise.all(
    [1, 2, 10].map((page) =>
      get(`/rankings/fame?jobId=${commonJob}&itemIds=item-rank-common&page=${page}`)
    )
  )
  assert.deepEqual(
    commonPages.map(({ characters }) => characters.map(({ characterId }) => characterId)),
    [commonExpected.slice(0, 20), commonExpected.slice(20, 40), commonExpected.slice(180, 200)]
  )
  assert.deepEqual(
    commonPages.map(({ pageCount }) => pageCount),
    [500, 500, 500]
  )

  // 흔한 무기 캐릭터 1만 명 가운데 10의 배수 번째는 버프점수, 7의 배수 번째는 점수 없음, 나머지는 장비점수다.
  // 장비점수는 서른 명씩 같아, 위 조건으로 빠지는 캐릭터를 빼도 page 경계가 같은 점수 사이에 걸린다. 13의 배수 번째는 점수를 계산한 전직이 지금과 다르다.
  await client.$executeRaw`
    INSERT INTO character_scores
      (server_id, character_id, kind, score, calculated_at, engine_package, engine_rules_rev, engine_bundle_id, job_id, job_grow_id)
    SELECT 'cain', 'common-' || g,
      CASE WHEN g % 10 = 0 THEN 'buff' ELSE 'equipment' END,
      3000000 - g / 30, now(), 'p', 'r', 'b',
      ${commonJob}, CASE WHEN g % 13 = 0 THEN 'grow-before' ELSE 'grow-common' END
    FROM generate_series(1, 10000) g
    WHERE g % 7 <> 0`
  const scoreExpected = (kind, from = 0, to = 2147483647) =>
    client.$queryRaw`
      SELECT c.character_id AS "characterId", s.score
      FROM characters c
      JOIN character_scores s ON s.server_id = c.server_id AND s.character_id = c.character_id
      WHERE c.job_id = ${commonJob} AND s.kind = ${kind} AND s.job_grow_id = c.job_grow_id
        AND s.score BETWEEN ${from}::int AND ${to}::int
      ORDER BY s.score DESC, c.server_id, c.character_id
      LIMIT 200`
  const scoreQuery = `sort=equipmentScore&jobId=${commonJob}&jobGrowId=grow-common`
  const scorePages = await Promise.all(
    [5, 6].map((page) => get(`/rankings/fame?${scoreQuery}&page=${page}`))
  )
  const scoreRows = scorePages.flatMap(({ characters }) => characters)
  const equipmentExpected = (await scoreExpected('equipment')).slice(80, 120)
  assert.deepEqual(
    scoreRows.map(({ characterId, score }) => [characterId, score]),
    equipmentExpected.map(({ characterId, score }) => [
      characterId,
      { calculator: 'equipment', value: score, approximate: null }
    ])
  )
  assert.equal(scoreRows[19].score.value, scoreRows[20].score.value)
  assert.equal(
    scoreRows.some(({ characterId }) => Number(characterId.slice('common-'.length)) % 13 === 0),
    false
  )
  const buffRows = (
    await get(`/rankings/fame?sort=buffScore&jobId=${commonJob}&jobGrowId=grow-common`)
  ).characters
  assert.deepEqual(
    buffRows.map(({ characterId }) => characterId),
    (await scoreExpected('buff')).slice(0, 20).map(({ characterId }) => characterId)
  )
  // 범위에 드는 캐릭터가 한 쪽(20명)보다 많아 세 쪽을 이어 붙여 비교한다.
  const rangePages = await Promise.all(
    [1, 2, 3].map((page) =>
      get(
        `/rankings/fame?${scoreQuery}&scoreFrom=2999905&scoreTo=2999906&itemIds=item-rank-common&page=${page}`
      )
    )
  )
  const rangeRows = rangePages.flatMap(({ characters }) => characters)
  assert.deepEqual(
    rangeRows.map(({ characterId }) => characterId),
    (await scoreExpected('equipment', 2999905, 2999906)).map(({ characterId }) => characterId)
  )
  assert.ok(rangeRows.length > 40)
  for (const path of [
    `/rankings/fame?jobId=${commonJob}&page=0`,
    `/rankings/fame?${scoreQuery}&fameFrom=1`,
    `/rankings/fame?jobId=${commonJob}&scoreFrom=1`
  ]) {
    const response = await fetch(new URL(path, 'http://127.0.0.1:3000'))
    assert.equal(response.status, 400, path)
  }
} finally {
  await client.$disconnect()
}
