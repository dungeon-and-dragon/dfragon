import { BUFFER_MAIN_BUFF_SKILLS, DEALER_BUFF_LEVEL_SPAN } from '@dfragon/lib/buff-switching'
import { UNIQUE_SWITCHING_EQUIPMENT_PREFIXES } from '@dfragon/lib/equipment-variants'
import type { CharacterDetailView } from '#entities/character'

type Buff = CharacterDetailView['buff']
type Equipment = NonNullable<Buff['equipment']>['equipment'][number]
type Avatar = NonNullable<Buff['avatar']>['avatar'][number]
type Bonus = NonNullable<Equipment['enchant']>['reinforceSkill']
type Skill = {
  name: string
  id: string | null
  jobId: string | null
  jobName: string | null
  requiredLevel: number | null
}

const BUFFER_TARGET_LEVEL = 30
const DEFAULT_DEALER_LEARNED_LEVEL = 10
const TITLE_LEVEL_TARGET = 3
const AVATAR_JACKET_LEVEL_TARGET = 2
const AVATAR_PANTS_LEVEL_TARGET = 1
const CREATURE_LEVEL_TARGET = 1

export const BUFF_GROUPS = [
  { label: '무기', slots: [['WEAPON', '무기']] },
  {
    label: '방어구',
    slots: [
      ['JACKET', '상의'],
      ['SHOULDER', '어깨'],
      ['PANTS', '하의'],
      ['SHOES', '신발'],
      ['WAIST', '벨트']
    ]
  },
  {
    label: '악세서리',
    slots: [
      ['AMULET', '목걸이'],
      ['WRIST', '팔찌'],
      ['RING', '반지']
    ]
  },
  {
    label: '특수장비',
    slots: [
      ['SUPPORT', '보조장비'],
      ['MAGIC_STON', '마법석'],
      ['EARRING', '귀걸이']
    ]
  }
] as const

export type SwitchingGrade = 'legendary' | 'unique' | 'empty'

export interface BuffView {
  readonly skillName: string
  readonly level: number
  readonly maxLevel: number
  readonly switching: readonly { slot: string; grade: SwitchingGrade; itemName: string }[] | null
  readonly leveling: readonly {
    slot: string
    gain: number | null
    target: number
    itemName: string
    detail: string
  }[]
}

function switchingGrade(item: Equipment | undefined): SwitchingGrade {
  const name = item?.itemName

  if (!name) {
    return 'empty'
  }

  if (
    item.itemRarity === '유니크' &&
    UNIQUE_SWITCHING_EQUIPMENT_PREFIXES.some((prefix) => name.startsWith(prefix))
  ) {
    return 'unique'
  }

  if (item.itemRarity === '레전더리' && name.includes('심연의 ')) {
    return 'legendary'
  }

  return 'empty'
}

function switchingOf(equipment: Equipment[]) {
  const registered = new Map(equipment.map((item) => [item.slotId, item]))

  return BUFF_GROUPS.flatMap(({ slots }) =>
    slots.map(([id, slot]) => {
      const item = registered.get(id)
      const grade = switchingGrade(item)
      const itemName = grade === 'empty' ? '미장착' : (item?.itemName ?? '미장착')

      return { slot, grade, itemName }
    })
  )
}

function positiveLevel(value: string | number | null): number {
  const level = Number(value)

  if (!Number.isInteger(level) || level <= 0) {
    return 0
  }

  return level
}

function skillGain(bonuses: Bonus | undefined, skill: Skill): number {
  let gain = 0

  for (const group of bonuses ?? []) {
    if (group.jobId && skill.jobId && group.jobId !== skill.jobId) {
      continue
    }

    if (
      group.jobName &&
      group.jobName !== '공통' &&
      skill.jobName &&
      group.jobName !== skill.jobName
    ) {
      continue
    }

    for (const { skillId, name, value } of group.skills) {
      const matches = skillId && skill.id ? skillId === skill.id : name === skill.name

      if (matches) {
        gain += positiveLevel(value)
      }
    }

    for (const { minLevel, maxLevel, value } of group.levelRange) {
      if (
        skill.requiredLevel !== null &&
        minLevel !== null &&
        maxLevel !== null &&
        minLevel <= skill.requiredLevel &&
        skill.requiredLevel <= maxLevel
      ) {
        gain += positiveLevel(value)
      }
    }
  }

  return gain
}

type BuffItem = Pick<Equipment, 'itemDetail' | 'itemName' | 'enchant'>

function itemLevel(slot: string, target: number, item: BuffItem | undefined, skill: Skill) {
  const itemName = item?.itemName ?? '미장착'
  if (item?.itemDetail?.status === 'unavailable') {
    return { slot, target, gain: null, itemName, detail: '' }
  }

  const base = skillGain(item?.itemDetail?.data?.itemReinforceSkill, skill)
  const enchant = skillGain(item?.enchant?.reinforceSkill, skill)
  const detail = enchant > 0 ? `옵션 +${base}, 마법부여 +${enchant}` : `${skill.name} +${base}`
  const gain = base + enchant

  return { slot, target, gain, itemName, detail }
}

const OPTION_SPACES = /\s+/g

function avatarLevel(slotId: 'JACKET' | 'PANTS', avatars: Avatar[], skill: Skill) {
  const item = avatars.find((avatar) => avatar.slotId === slotId)
  const jacket = slotId === 'JACKET'
  const option = item?.optionAbility?.replace(OPTION_SPACES, '')
  const expected = `${skill.name}스킬Lv+1`.replace(OPTION_SPACES, '')
  const ability = jacket && option === expected ? 1 : 0
  const platinum = item?.emblems.some(
    ({ itemName }) => itemName === `플래티넘 엠블렘[${skill.name}]`
  )
    ? 1
    : 0
  const emblem = `플래티넘 +${platinum}`

  const slot = jacket ? '아바타 상의' : '아바타 하의'
  const target = jacket ? AVATAR_JACKET_LEVEL_TARGET : AVATAR_PANTS_LEVEL_TARGET
  const itemName = item?.itemName ?? '미장착'
  const detail = jacket ? `옵션 +${ability}, ${emblem}` : emblem
  const gain = ability + platinum

  return { slot, target, gain, itemName, detail }
}

export function buffViewOf({
  buff,
  card,
  character,
  skillStyle
}: CharacterDetailView): BuffView | null {
  const info = [buff.equipment, buff.avatar, buff.creature]
    .map((section) => section?.skillInfo)
    .find((candidate) => candidate?.name && candidate.option?.level != null)

  if (!info?.name || info.option?.level == null) {
    return null
  }

  const { jobName, jobId } = character
  const buffer =
    card?.role === 'buffer' ||
    (card?.role == null && jobName !== null && BUFFER_MAIN_BUFF_SKILLS[jobName] === info.name)
  const style = skillStyle?.style
  const learned = [...(style?.active ?? []), ...(style?.passive ?? [])].find(
    (entry) => entry.name === info.name && (!info.skillId || entry.skillId === info.skillId)
  )
  const skill: Skill = {
    name: info.name,
    id: info.skillId,
    jobId,
    jobName,
    requiredLevel: learned?.requiredLevel ?? null
  }
  const equipment = buff.equipment?.equipment ?? []
  const avatars = buff.avatar?.avatar ?? []
  const title = equipment.find((item) => item.slotId === 'TITLE')
  // 버퍼의 표시 기준은 30이고 이벤트 등으로 더 오른 현재 레벨은 그대로 둔다.
  const target = buffer
    ? BUFFER_TARGET_LEVEL
    : (learned?.level ?? DEFAULT_DEALER_LEARNED_LEVEL) + DEALER_BUFF_LEVEL_SPAN

  const maxLevel = info.maxLevel ?? info.option.maxLevel ?? target
  const switching = buffer ? null : switchingOf(equipment)
  const leveling = [
    itemLevel('칭호', TITLE_LEVEL_TARGET, title, skill),
    avatarLevel('JACKET', avatars, skill),
    avatarLevel('PANTS', avatars, skill)
  ]

  if (!buffer) {
    const creature = buff.creature?.creature.find((item) => item.itemId || item.itemName)
    leveling.push(itemLevel('크리쳐', CREATURE_LEVEL_TARGET, creature, skill))
  }

  return {
    skillName: info.name,
    level: info.option.level,
    maxLevel,
    switching,
    leveling
  }
}
