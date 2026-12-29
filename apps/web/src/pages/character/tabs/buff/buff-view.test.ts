import { expect, it } from 'vitest'
import { characterDetailViewSchema } from '#entities/character'
import {
  characterDetailResponse,
  characterDetailFixture
} from '#entities/character/api/character-detail.fixture'
import { buffViewOf } from './buff-view'

it('버퍼는 칭호의 레벨 구간과 마법부여, 아바타 옵션과 플래티넘을 더하고 스킬 크리쳐를 뺀다', () => {
  const body = characterDetailResponse('buffer')
  const { buff } = characterDetailFixture('buffer')
  const info = buff.equipment!.skillInfo!
  const skill = { name: info.name, skillId: info.skillId, value: '1' }
  const platinum = { itemName: '플래티넘 엠블렘[러블리 템포]' }
  const title = {
    ...buff.equipment!.equipment[0],
    itemDetail: {
      data: {
        itemReinforceSkill: [
          {
            jobName: '공통',
            levelRange: [
              { minLevel: 25, maxLevel: 30, value: 1 },
              { minLevel: 31, maxLevel: 40, value: 2 }
            ]
          }
        ]
      }
    }
  }
  const creature = {
    itemName: '크리쳐1',
    itemDetail: {
      data: {
        itemReinforceSkill: [{ skills: [skill] }]
      }
    }
  }

  const avatar = [
    { slotId: 'PANTS', optionAbility: '러블리 템포 스킬Lv +1', emblems: [platinum] },
    {
      slotId: 'JACKET',
      optionAbility: '러블리 템포 스킬 Lv +1',
      emblems: [platinum, { itemName: '플래티넘 엠블렘[센세이션]' }]
    }
  ]

  const detail = characterDetailViewSchema.parse({
    ...body,
    buff: {
      equipment: { skillInfo: info, equipment: [title] },
      avatar: { avatar },
      creature: { creature: [creature] }
    }
  })

  const view = buffViewOf(detail)!

  expect(view.switching).toBeNull()
  expect(view.leveling.map(({ slot, gain, target }) => [slot, gain, target])).toEqual([
    ['칭호', 3, 3],
    ['아바타 상의', 2, 2],
    ['아바타 하의', 1, 1]
  ])
  expect(view.leveling[0].detail).toBe('옵션 +1, 마법부여 +2')
  expect(view.leveling[1].detail).toBe('옵션 +1, 플래티넘 +1')
})

it('딜러는 자신의 버프 강화 스킬과 일치하는 크리쳐 옵션만 더한다', () => {
  const body = characterDetailResponse('dealer')
  const { buff, character } = characterDetailFixture('dealer')
  const info = buff.equipment!.skillInfo!
  const skill = { name: info.name, skillId: info.skillId, value: '1' }
  const creature = {
    itemName: '2026 쁘띠 발키리',
    itemDetail: {
      data: {
        itemReinforceSkill: [
          { jobId: 'other', skills: [skill] },
          {
            jobId: character.jobId,
            skills: [skill, { skillId: 'other', name: '다른 스킬', value: 2 }]
          }
        ]
      }
    }
  }

  const detail = characterDetailViewSchema.parse({
    ...body,
    buff: { ...buff, creature: { creature: [creature] } }
  })

  expect(buffViewOf(detail)?.leveling.at(-1)).toMatchObject({ slot: '크리쳐', gain: 1, target: 1 })
})

it('다른 스킬의 옵션과 엠블렘, 스킬 보너스가 없는 크리쳐는 장착해도 오르지 않는다', () => {
  const detail = characterDetailFixture('dealer')
  const avatar = detail.buff.avatar!.avatar[0]

  avatar.optionAbility = '다른 광적인 믿음 스킬Lv +1'
  avatar.emblems[0].itemName = '플래티넘 엠블렘[다른 스킬]'
  expect(buffViewOf(detail)?.leveling.map(({ gain }) => gain)).toEqual([0, 0, 0, 0])
})

it('장비 순서와 관계없이 짙편린 12부위를 한 번씩 집계하고 레어, 일반 장비, 칭호와 보조무기는 뺀다', () => {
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
  ]

  function uniquePrefix(index: number) {
    if (index < 9) {
      return '짙은 심연의 편린'
    }

    return '짙은 뒤틀린 심연의'
  }
  const equipment = slots.map((slotId, index) => {
    const itemName = `${index < 4 ? '극한의 심연의 편린' : uniquePrefix(index)} ${slotId}`
    const itemRarity = index < 4 ? '레전더리' : '유니크'

    return { slotId, itemName, itemRarity }
  })

  const detail = characterDetailFixture('dealer')

  function switching() {
    const reversedEquipment = [...equipment].reverse()
    const input = characterDetailViewSchema.parse({
      ...detail,
      buff: {
        ...detail.buff,
        equipment: { ...detail.buff.equipment, equipment: reversedEquipment }
      }
    })

    return buffViewOf(input)!.switching!
  }

  expect(switching().map((item) => item.slot)).toEqual([
    '무기',
    '상의',
    '어깨',
    '하의',
    '신발',
    '벨트',
    '목걸이',
    '팔찌',
    '반지',
    '보조장비',
    '마법석',
    '귀걸이'
  ])
  expect(switching().map((item) => item.grade)).toEqual([
    ...Array(4).fill('legendary'),
    ...Array(8).fill('unique')
  ])
  equipment[0].itemRarity = '레어'
  equipment[4].itemName = '일반 신발'
  equipment.push(
    { ...equipment[1], slotId: 'TITLE' },
    { ...equipment[1], slotId: 'SUPPORT_WEAPON' },
    equipment[1]
  )
  expect(
    switching()
      .filter((item) => item.grade === 'empty')
      .map((item) => item.slot)
  ).toEqual(['무기', '신발'])
})

it('다른 묶음의 스킬 정보로 보완하고 배운 레벨이 다른 딜러와 응답이 지정한 상한을 구분한다', () => {
  const detail = characterDetailFixture('dealer')
  detail.buff.equipment = null
  const skill = detail.buff.avatar!.skillInfo!
  const learned = detail.skillStyle!.style!.active.find((entry) => entry.skillId === skill.skillId)!
  learned.level = 5
  expect(buffViewOf(detail)).toMatchObject({ skillName: '광적인 믿음', level: 16, maxLevel: 15 })
  skill.option!.maxLevel = 25
  expect(buffViewOf(detail)?.maxLevel).toBe(25)
  detail.buff.avatar = null
  expect(buffViewOf(detail)?.skillName).toBe('광적인 믿음')
  detail.buff.creature = null
  expect(buffViewOf(detail)).toBeNull()
})

it.each([null, 30])(
  '버퍼는 카드 없이 보완한 스킬의 현재 레벨만 표시한다 (응답 상한 %s)',
  (maxLevel) => {
    const detail = characterDetailFixture('buffer')

    detail.card = null
    detail.buff.equipment = null
    detail.buff.avatar = null

    const option = detail.buff.creature!.skillInfo!.option!

    option.level = 32
    option.maxLevel = maxLevel

    const view = buffViewOf(detail)

    expect(view).toMatchObject({
      skillName: '러블리 템포',
      level: 32,
      maxLevel: null,
      switching: null
    })
    expect(view?.leveling.map(({ slot }) => slot)).toEqual(['칭호', '아바타 상의', '아바타 하의'])
  }
)
