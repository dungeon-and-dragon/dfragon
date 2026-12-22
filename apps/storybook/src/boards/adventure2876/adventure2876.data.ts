import type { ClearName, WeeklyCharacter } from '#entities/adventure-guild'
import { storyAdventureWeekly } from '#pages/weekly/api/adventure.fixture'

export type Page =
  | 'guest'
  | 'terms'
  | 'account'
  | 'unlinked'
  | 'verification'
  | 'error'
  | 'combined'
  | 'grouped'
  | 'manage'
  | 'settings'
  | 'public'
  | 'preview'

export type GuildColorId = (typeof guildColors)[number]['id']

export type GuildColorOption = Readonly<{
  id: GuildColorId
  label: string
  swatchClass: string
}>

const guildColors = [
  { id: 'blue', label: '파랑', swatchClass: 'adv2876-swatch-blue' },
  { id: 'green', label: '초록', swatchClass: 'adv2876-swatch-green' },
  { id: 'yellow', label: '노랑', swatchClass: 'adv2876-swatch-yellow' },
  { id: 'pink', label: '분홍', swatchClass: 'adv2876-swatch-pink' },
  { id: 'purple', label: '보라', swatchClass: 'adv2876-swatch-purple' },
  { id: 'gray', label: '회색', swatchClass: 'adv2876-swatch-gray' }
] as const

export const GUILD_COLORS: readonly GuildColorOption[] = guildColors

export type GuildId = (typeof initialGuilds)[number]['id']

export type GuildConfig = {
  id: GuildId
  name: string
  alias: string
  color: GuildColorId
  defaultVisible: boolean
  defaultWeekly: boolean
}

const initialGuilds = [
  {
    id: 'guild-1',
    name: '모험단1',
    alias: '본계정',
    color: 'blue',
    defaultVisible: true,
    defaultWeekly: true
  },
  {
    id: 'guild-2',
    name: '모험단2',
    alias: '부계정',
    color: 'green',
    defaultVisible: true,
    defaultWeekly: false
  }
] as const

export const INITIAL_GUILDS: readonly GuildConfig[] = initialGuilds

export type WeeklyColumn = Readonly<{
  clear: ClearName
  label: string
}>

const [firstClear, secondClear, thirdClear] = storyAdventureWeekly.clearNames

export const WEEKLY_COLUMNS: readonly WeeklyColumn[] = [
  ...(firstClear !== undefined ? [{ clear: firstClear, label: '미카엘라' }] : []),
  ...(secondClear !== undefined ? [{ clear: secondClear, label: '디레지에' }] : []),
  ...(thirdClear !== undefined ? [{ clear: thirdClear, label: '베누스' }] : [])
]

export type BoardMember = WeeklyCharacter & {
  guildId: GuildId
  visible: boolean
  weekly: boolean
}

const FIRST_GUILD_MEMBER_COUNT = 5

export const INITIAL_MEMBERS: readonly BoardMember[] = storyAdventureWeekly.characters.map(
  (character, index) => {
    const guild = index < FIRST_GUILD_MEMBER_COUNT ? initialGuilds[0] : initialGuilds[1]
    const visible = index !== 1 && index !== 6
    const weekly = index !== 2 && index !== 6

    return { ...character, guildId: guild.id, adventureName: guild.name, visible, weekly }
  }
)

export const ACCOUNT_PROFILE = {
  name: '프로필1',
  initial: '1',
  maxGuilds: 10
} as const

export const VERIFICATION_CHALLENGE = {
  guildName: '모험단1',
  serverId: 'cain',
  jobName: '眞 웨펀마스터',
  fame: 136647,
  slot: '상의',
  remainingNormal: '08:42',
  remainingError: '07:15',
  maxAttempts: 10,
  wrongInput: '캐릭터2'
} as const

export function guildColorClass(color: GuildColorId): string {
  const found = GUILD_COLORS.find((item) => item.id === color)

  if (found !== undefined) {
    return found.swatchClass
  }

  return 'adv2876-swatch-blue'
}

export function guildDisplayName(guild: GuildConfig): string {
  const trimmed = guild.alias.trim()

  if (trimmed.length > 0) {
    return trimmed
  }

  return guild.name
}

export function isClearedColumn(member: BoardMember, column: WeeklyColumn): boolean {
  return member.weeklyClears.some(
    (item) => item.kind === column.clear.kind && item.name === column.clear.name
  )
}
