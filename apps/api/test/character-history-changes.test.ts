import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import type { StoredCharacterSection } from '@dfragon/database'
import type { CharacterPayloads } from '@dfragon/server-core/domain/character-detail/index.js'
import { projectCharacterChanges } from '../src/domain/character-history/changes.js'
import { toSectionBodies } from '@dfragon/server-core/domain/character-history/index.js'

type Body = Record<string, unknown>
type Item = Record<string, unknown>

function readBodies() {
  const url = new URL(
    '../../../../packages/server-core/test/fixtures/character-card-dealer.json',
    import.meta.url
  )
  const { sections } = JSON.parse(readFileSync(url, 'utf8')) as { sections: CharacterPayloads }

  return toSectionBodies(sections)
}

const bodies = readBodies()
const firstAt = new Date('2026-11-05T13:00:00Z')
const secondAt = new Date('2026-11-08T06:31:00Z')
const thirdAt = new Date('2026-11-13T11:40:00Z')

function row(section: string, observedAt: Date, data: Body): StoredCharacterSection {
  return { section, observedAt, data }
}

// 실응답 fixture의 장비 섹션에서 고른 슬롯의 칸만 바꾼 합성 본문이다.
function equipmentWith(change: (slotId: string, item: Item) => Item, setItemInfo?: unknown): Body {
  const equipment = bodies.equipment.equipment as Item[]
  const changed = equipment.map((item) => change(String(item.slotId), item))
  const sets = setItemInfo ?? bodies.equipment.setItemInfo

  return {
    ...bodies.equipment,
    equipment: changed,
    setItemInfo: sets
  }
}

function creatureWith(change: (artifact: Item) => Item): Body {
  const creature = bodies.creature.creature as { artifact: Item[] }
  const artifact = creature.artifact.map(change)

  return { creature: { ...creature, artifact } }
}

const firstTime = firstAt.toISOString()
const secondTime = secondAt.toISOString()
const thirdTime = thirdAt.toISOString()

const first = {
  observedAt: firstTime,
  first: true,
  setPoint: 2615,
  mistLevel: null,
  items: [],
  skillCode: null,
  avatarChanges: [],
  oathChanges: []
}

test('장비 하나의 재련만 바뀐 두 저장 사이에서 그 부위와 재련 이전, 이후가 한 줄 나온다', () => {
  const refined = equipmentWith((slotId, item) =>
    slotId === 'WEAPON' ? { ...item, refine: 1 } : item
  )

  const changes = projectCharacterChanges(firstAt, [
    row('equipment', firstAt, bodies.equipment),
    row('equipment', secondAt, refined)
  ])

  assert.deepEqual(changes, [
    first,
    {
      ...first,
      observedAt: secondTime,
      first: false,
      setPoint: 2615,
      mistLevel: null,
      items: [
        {
          kind: 'equipment',
          slotId: 'WEAPON',
          slotName: '무기',
          itemId: '89c42c1d02e6749244ce518e9b34e1c7',
          itemName: '재앙의 송곳니',
          itemRarity: '태초',
          replaced: null,
          fields: [{ field: 'refine', name: null, before: 0, after: 1 }]
        }
      ]
    }
  ])
})

test('강화, 증폭, 조율, 마법부여, 칭호 교체, 세트 등급과 포인트, 크리쳐 아티팩트 교체를 같은 시점 아래에 모두 준다', () => {
  const grown = equipmentWith(
    (slotId, item) => {
      if (slotId === 'TITLE') {
        return { ...item, itemId: 'synthetic-title', itemName: '순백의 눈꽃 결정[30Lv]' }
      }

      if (slotId === 'WEAPON') {
        return { ...item, reinforce: 11 }
      }

      if (slotId === 'EARRING') {
        return { ...item, reinforce: 9 }
      }

      if (slotId === 'JACKET') {
        const enchant = {
          status: [
            { name: '최종 데미지 증가', value: '3%' },
            { name: '물리 공격력', value: 110 },
            { name: '마법 공격력', value: 110 },
            { name: '독립 공격력', value: 110 },
            { name: '힘', value: 90 },
            { name: '지능', value: 90 }
          ]
        }

        return { ...item, enchant, tune: [{ level: 3, setPoint: 265 }] }
      }

      return item
    },
    [
      {
        setItemId: '4ee7bd5912cda6e2a24c1f36d5202b46',
        setItemName: '소울 페어리 세트',
        setItemRarityName: '에픽 Ⅴ',
        active: { setPoint: { current: 2495 } }
      }
    ]
  )
  const artifactChanged = creatureWith((artifact) =>
    artifact.slotColor === 'BLUE'
      ? {
          ...artifact,
          itemId: 'synthetic-artifact',
          itemName: '눈부신 영원의 달빛',
          itemRarity: '유니크'
        }
      : artifact
  )

  const earring = (bodies.equipment.equipment as Item[]).at(-1)
  const earringName = String(earring?.itemName)
  const earringRarity = String(earring?.itemRarity)

  const changes = projectCharacterChanges(firstAt, [
    row('equipment', firstAt, bodies.equipment),
    row('creature', firstAt, bodies.creature),
    row('creature', secondAt, artifactChanged),
    row('equipment', secondAt, grown)
  ])

  assert.equal(changes.length, 2)
  assert.equal(changes[1]?.setPoint, 2495)
  assert.deepEqual(changes[1]?.items, [
    {
      kind: 'equipment',
      slotId: 'WEAPON',
      slotName: '무기',
      itemId: '89c42c1d02e6749244ce518e9b34e1c7',
      itemName: '재앙의 송곳니',
      itemRarity: '태초',
      replaced: null,
      fields: [{ field: 'reinforce', name: null, before: 10, after: 11 }]
    },
    {
      kind: 'equipment',
      slotId: 'TITLE',
      slotName: '칭호',
      itemId: 'synthetic-title',
      itemName: '순백의 눈꽃 결정[30Lv]',
      itemRarity: '레어',
      replaced: {
        itemId: '6f008c0c92c0346b114d2ffdafb92292',
        itemName: '프로스트의 전설 플래티넘[35Lv]',
        itemRarity: '레어'
      },
      fields: []
    },
    {
      kind: 'equipment',
      slotId: 'JACKET',
      slotName: '상의',
      itemId: '11f55a9437e514d46ee55c8a8ae82b7e',
      itemName: '긍휼 속 자비의 상의',
      itemRarity: '에픽',
      replaced: null,
      fields: [
        { field: 'tune', name: null, before: 0, after: 3 },
        { field: 'enchant', name: '최종 데미지 증가', before: '1%', after: '3%' }
      ]
    },
    {
      kind: 'equipment',
      slotId: 'EARRING',
      slotName: '귀걸이',
      itemId: earring?.itemId,
      itemName: earringName,
      itemRarity: earringRarity,
      replaced: null,
      fields: [{ field: 'amplify', name: null, before: 8, after: 9 }]
    },
    {
      kind: 'set',
      setItemId: '4ee7bd5912cda6e2a24c1f36d5202b46',
      setItemName: '소울 페어리 세트',
      fields: [
        { field: 'rarity', name: null, before: '태초', after: '에픽 Ⅴ' },
        { field: 'point', name: null, before: 2615, after: 2495 }
      ]
    },
    {
      kind: 'artifact',
      slotColor: 'BLUE',
      itemId: 'synthetic-artifact',
      itemName: '눈부신 영원의 달빛',
      itemRarity: '유니크',
      replaced: {
        itemId: 'fb865a74ed0f7d8b9d43f46bfe68d552',
        itemName: '기민한 적룡의 날개',
        itemRarity: '레어'
      }
    }
  ])
})

test('스탯처럼 변경점을 만들지 않는 섹션만 바뀐 시점은 목록에 나오지 않고, 한 시점뿐이면 첫 기록 하나만 나온다', () => {
  const changedStatus = { ...bodies.status, status: [] }

  assert.deepEqual(
    projectCharacterChanges(firstAt, [
      row('equipment', firstAt, bodies.equipment),
      row('status', firstAt, bodies.status),
      row('status', thirdAt, changedStatus)
    ]),
    [first]
  )
  assert.deepEqual(
    projectCharacterChanges(firstAt, [row('equipment', firstAt, bodies.equipment)]),
    [first]
  )
  assert.deepEqual(projectCharacterChanges(null, []), [])
})

test('부위에 장비가 새로 생기거나 빠지면 그 부위의 교체로 나온다', () => {
  const equipment = bodies.equipment.equipment as Item[]
  const remaining = equipment.filter((item) => item.slotId !== 'SUPPORT')
  const withoutSupport = { ...bodies.equipment, equipment: remaining }

  const changes = projectCharacterChanges(firstAt, [
    row('equipment', firstAt, bodies.equipment),
    row('equipment', secondAt, withoutSupport),
    row('equipment', thirdAt, bodies.equipment)
  ])
  const support = equipment.find((item) => item.slotId === 'SUPPORT')
  const supportName = String(support?.itemName)
  const supportRarity = String(support?.itemRarity)
  const supportItem = { itemId: support?.itemId, itemName: supportName, itemRarity: supportRarity }

  assert.deepEqual(
    changes.slice(1).map(({ items }) => items),
    [
      [
        {
          kind: 'equipment',
          slotId: 'SUPPORT',
          slotName: '보조장비',
          itemId: null,
          itemName: null,
          itemRarity: null,
          replaced: supportItem,
          fields: []
        }
      ],
      [
        {
          kind: 'equipment',
          slotId: 'SUPPORT',
          slotName: '보조장비',
          ...supportItem,
          replaced: null,
          fields: []
        }
      ]
    ]
  )
})

test('강화 수치가 같아도 증폭 속성이 생기면 증폭 한 줄로 나온다', () => {
  const amplified = equipmentWith((slotId, item) =>
    slotId === 'WEAPON' ? { ...item, amplificationName: '차원의 힘' } : item
  )

  const changes = projectCharacterChanges(firstAt, [
    row('equipment', firstAt, bodies.equipment),
    row('equipment', secondAt, amplified)
  ])
  const fields = changes[1]?.items.map((item) => (item.kind === 'equipment' ? item.fields : []))

  assert.deepEqual(fields, [[{ field: 'amplify', name: null, before: 10, after: 10 }]])
})

test('첫 기록 시각에 생긴 변경점은 그 시점을 첫 기록으로만 두고 줄을 내지 않는다', () => {
  const refined = equipmentWith((slotId, item) =>
    slotId === 'WEAPON' ? { ...item, refine: 1 } : item
  )

  const changes = projectCharacterChanges(secondAt, [
    row('equipment', firstAt, bodies.equipment),
    row('equipment', secondAt, refined)
  ])

  assert.deepEqual(changes, [{ ...first, observedAt: secondTime }])
})

test('아티팩트를 장착하고 해제하면 그 시각까지의 세트 포인트와 안개 융화 레벨을 준다', () => {
  const item = { itemId: 'red', itemName: '붉은 날개', itemRarity: '레어' }
  const empty = { creature: { artifact: [] } }
  const equipped = { creature: { artifact: [{ slotColor: 'RED', ...item }] } }
  const equipment = {
    setItemInfo: [
      { setItemId: 'a', setItemName: '세트 A', active: { setPoint: { current: null } } },
      { setItemId: 'b', setItemName: '세트 B', active: { setPoint: { current: 0 } } },
      { setItemId: 'c', setItemName: '세트 C', active: { setPoint: { current: 200 } } }
    ]
  }

  const changes = projectCharacterChanges(firstAt, [
    row('creature', thirdAt, empty),
    row('equipment', firstAt, equipment),
    row('creature', firstAt, empty),
    row('creature', secondAt, equipped),
    row('mist_assimilation', secondAt, { mistAssimilation: { level: 0 } }),
    row('mist_assimilation', thirdAt, { mistAssimilation: null })
  ])

  assert.deepEqual(changes, [
    { ...first, setPoint: 0 },
    {
      ...first,
      observedAt: secondTime,
      first: false,
      setPoint: 0,
      mistLevel: 0,
      items: [{ kind: 'artifact', slotColor: 'RED', ...item, replaced: null }]
    },
    {
      ...first,
      observedAt: thirdTime,
      first: false,
      setPoint: 0,
      mistLevel: null,
      items: [
        {
          kind: 'artifact',
          slotColor: 'RED',
          itemId: null,
          itemName: null,
          itemRarity: null,
          replaced: item
        }
      ]
    }
  ])
})

test('첫 기록과 같은 시각에 섹션이 없으면 이전 값만 쓰고 안개 융화만 바뀐 시각은 건너뛴다', () => {
  const changes = projectCharacterChanges(secondAt, [
    row('equipment', firstAt, bodies.equipment),
    row('mist_assimilation', firstAt, { mistAssimilation: { level: 12 } }),
    row('mist_assimilation', thirdAt, { mistAssimilation: { level: 13 } })
  ])

  assert.deepEqual(changes, [{ ...first, observedAt: secondTime, mistLevel: 12 }])
})

test('최신 장비에서 세트가 사라지면 이전 포인트를 남기지 않는다', () => {
  const changes = projectCharacterChanges(firstAt, [
    row('equipment', firstAt, bodies.equipment),
    row('equipment', secondAt, { ...bodies.equipment, setItemInfo: [] })
  ])

  assert.equal(changes[1]?.setPoint, null)
})

test('스킬만 바뀐 시점에도 세트와 안개를 유지하고 빈 스킬 코드는 지운다', () => {
  const changes = projectCharacterChanges(firstAt, [
    row('skill_style', thirdAt, { skill: { hash: '  ' } }),
    row('equipment', firstAt, bodies.equipment),
    row('mist_assimilation', firstAt, { mistAssimilation: { level: 0 } }),
    row('skill_style', firstAt, { skill: { hash: 'first' } }),
    row('skill_style', secondAt, { skill: { hash: 'second' } })
  ])
  const initial = { ...first, mistLevel: 0 }
  assert.deepEqual(changes, [
    { ...initial, skillCode: 'first' },
    { ...initial, observedAt: secondTime, first: false, skillCode: 'second' },
    { ...initial, observedAt: thirdTime, first: false }
  ])
})

test('아바타만 바뀌면 같은 슬롯의 클론, 선택 옵션, 엠블렘을 비교하고 직전 스킬 코드를 유지한다', () => {
  const slot = { slotId: 'HEADGEAR', slotName: '모자 아바타' }
  const base = { ...slot, itemId: 'hat', itemName: '모자', itemRarity: '레어' }
  const clone = { itemId: 'clone', itemName: '장식핀' }
  const emblem = { itemId: 'red', itemName: '붉은빛 엠블렘', itemRarity: '유니크' }
  const other = { slotNo: 1, ...emblem }
  const before = { ...base, clone, optionAbility: '힘', emblems: [other, { slotNo: 2, ...emblem }] }
  const after = {
    ...base,
    clone: { itemId: null, itemName: null },
    optionAbility: '지능',
    emblems: [{ slotNo: 2, ...emblem, itemId: 'blue', itemName: '푸른빛 엠블렘' }, other]
  }
  const changes = projectCharacterChanges(firstAt, [
    row('skill_style', firstAt, { skill: { hash: 'code' } }),
    row('avatar', firstAt, { avatar: [before] }),
    row('avatar', secondAt, { avatar: [after] }),
    row('avatar', thirdAt, { avatar: [{ ...after, emblems: after.emblems.toReversed() }] })
  ])
  assert.equal(changes.length, 2)
  assert.deepEqual(changes[1], {
    ...first,
    first: false,
    setPoint: null,
    observedAt: secondTime,
    skillCode: 'code',
    avatarChanges: [
      { ...slot, kind: 'clone', before: { ...clone, itemRarity: null }, after: null },
      { ...slot, kind: 'option', before: '힘', after: '지능' },
      {
        ...slot,
        kind: 'emblem',
        slotNo: 2,
        before: emblem,
        after: { ...emblem, itemId: 'blue', itemName: '푸른빛 엠블렘' }
      }
    ]
  })
})

test('아바타 교체, 장착과 해제는 슬롯별로 이전과 이후의 아이템만 준다', () => {
  const slot = { slotId: 'HAIR', slotName: '머리 아바타' }
  const other = { slotId: 'FACE', slotName: '얼굴 아바타' }
  const hair = { itemId: 'hair', itemName: '머리', itemRarity: '레어' }
  const ponytail = { ...hair, itemId: 'ponytail', itemName: '포니테일' }
  const face = { ...hair, itemId: 'face', itemName: '안경' }
  const changes = projectCharacterChanges(firstAt, [
    row('avatar', firstAt, { avatar: [{ ...slot, ...hair }] }),
    row('avatar', secondAt, {
      avatar: [
        { ...slot, ...ponytail },
        { ...other, ...face }
      ]
    }),
    row('avatar', thirdAt, { avatar: [{ ...slot, ...ponytail }] })
  ])
  assert.deepEqual(
    changes.map((change) => change.avatarChanges),
    [
      [],
      [
        { ...slot, kind: 'avatar', before: hair, after: ponytail },
        { ...other, kind: 'avatar', before: null, after: face }
      ],
      [{ ...other, kind: 'avatar', before: face, after: null }]
    ]
  )
})

test('서약 세트와 결정, 진의에서 달라진 값만 슬롯과 단계별로 비교한다', () => {
  const item = { itemId: 'oath', itemName: '영겁의 안개 서약', itemRarity: '에픽' }
  const crystal = { itemId: 'crystal', itemName: '광휘 결정', itemRarity: '에픽' }
  const replaced = { ...crystal, itemId: 'new', itemName: '새 결정' }
  const stepName = '<묵언의 진의> - 첫 번째 진의'
  const unchanged = { stepName: '두 번째 진의', optionName: '자애의 마음' }
  const before = {
    info: {
      ...item,
      oathUpgrade: { options: [{ stepName, optionName: '고요한 호흡' }, unchanged] }
    },
    setInfo: {
      setName: '세트 A',
      setOptionName: '선택 A',
      setRarityName: '에픽',
      active: { setPoint: { current: 0 } }
    },
    crystal: [
      { ...crystal, slotNo: 0, tune: { level: 0 } },
      { ...crystal, slotNo: 10, tune: { level: 1 } },
      { ...crystal, slotNo: 3 }
    ]
  }
  const after = {
    info: {
      ...item,
      itemRarity: '태초',
      oathUpgrade: { options: [unchanged, { stepName, optionName: '내면의 조율' }] }
    },
    setInfo: {
      setName: '세트 B',
      setOptionName: '선택 B',
      setRarityName: '태초',
      active: { setPoint: { current: 2780 } }
    },
    crystal: [
      { ...replaced, slotNo: 10, tune: { level: 3 } },
      { ...crystal, slotNo: 0, tune: { level: 2 } },
      { ...crystal, slotNo: 4 },
      { ...crystal, slotNo: 11 }
    ]
  }
  const changes = projectCharacterChanges(firstAt, [
    row('oath', firstAt, { oath: before }),
    row('oath', secondAt, { oath: after }),
    row('oath', thirdAt, {
      oath: { ...after, crystal: after.crystal.toReversed(), blessing: { status: [] } }
    })
  ])
  assert.equal(changes.length, 2)
  assert.deepEqual(changes[1]?.items, [])
  assert.deepEqual(changes[1]?.oathChanges, [
    { kind: 'info', before: item, after: { ...item, itemRarity: '태초' } },
    { kind: 'setName', before: '세트 A', after: '세트 B' },
    { kind: 'setOptionName', before: '선택 A', after: '선택 B' },
    { kind: 'setRarityName', before: '에픽', after: '태초' },
    { kind: 'point', before: 0, after: 2780 },
    { kind: 'tune', slotNo: 0, item: crystal, before: 0, after: 2 },
    { kind: 'crystal', slotNo: 3, before: { ...crystal, tune: null }, after: null },
    { kind: 'crystal', slotNo: 4, before: null, after: { ...crystal, tune: null } },
    {
      kind: 'crystal',
      slotNo: 10,
      before: { ...crystal, tune: 1 },
      after: { ...replaced, tune: 3 }
    },
    { kind: 'upgrade', stepName, before: '고요한 호흡', after: '내면의 조율' }
  ])
})

test('서약 본체가 없던 시점과 장착, 해제한 시점을 구분한다', () => {
  const item = { itemId: 'oath', itemName: '영겁의 안개 서약', itemRarity: '에픽' }
  const changes = projectCharacterChanges(firstAt, [
    row('oath', firstAt, { oath: null }),
    row('oath', secondAt, { oath: { info: item } }),
    row('oath', thirdAt, { oath: null })
  ])
  assert.deepEqual(
    changes.map((change) => change.oathChanges),
    [
      [],
      [{ kind: 'info', before: null, after: item }],
      [{ kind: 'info', before: item, after: null }]
    ]
  )
})
