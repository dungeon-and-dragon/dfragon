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

export type GuildId = (typeof initialGuilds)[number]['id']

export type GuildConfig = {
  id: GuildId
  name: string
  colorClass: (typeof initialGuilds)[number]['colorClass']
  defaultVisible: boolean
  defaultWeekly: boolean
}

const initialGuilds = [
  {
    id: 'guild-1',
    name: '모험단1',
    colorClass: 'bg-chart-1',
    defaultVisible: true,
    defaultWeekly: true
  },
  {
    id: 'guild-2',
    name: '모험단2',
    colorClass: 'bg-chart-3',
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

export function isClearedColumn(member: BoardMember, column: WeeklyColumn): boolean {
  return member.weeklyClears.some(
    (item) => item.kind === column.clear.kind && item.name === column.clear.name
  )
}
