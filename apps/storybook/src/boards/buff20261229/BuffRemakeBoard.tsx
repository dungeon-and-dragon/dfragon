import { DataTable, Tabs, useDataTable } from '@dfragon/ui'
import { BuffButton, BUFF_GROUPS, type BuffView, type SwitchingGrade } from '#pages/character'
import { SiteFrame } from '#app/SiteFrame'
import { AccountSessionProvider } from '#entities/account'
import type { SkillIconImage } from '#entities/catalog'
import {
  type CharacterDetailView,
  characterImageUrl,
  displayJobName,
  EnchantLines,
  type EquipmentRow,
  enhancementTextClasses,
  formatPoint,
  ItemIcon,
  ItemName,
  itemPartClasses,
  Portrait,
  RarityBadge,
  SCORE_TONES,
  ServerBadge,
  toEquipmentView,
  toOathView
} from '#entities/character'
import { storyCharacterDetail } from '#pages/character/api/character.fixture'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import './buff20261229.css'

const SKILL_ICONS: Record<string, SkillIconImage> = {
  '러블리 템포': { sprite: './boards/web2811/skills-archer.png', x: 364, y: 56 },
  '광적인 믿음': { sprite: './boards/skills-priest.png', x: 224, y: 56 },
  '셰이크 다운': {
    sprite: './boards/skills-thief.png',
    x: 28,
    y: 196
  }
}

export interface BuffRemakeScenario extends BuffView {
  readonly role: 'dealer' | 'buffer'
}

const CHARACTER_TAB_LABELS = [
  { id: 'equipment', label: '장비' },
  { id: 'oath', label: '서약' },
  { id: 'skill', label: '스킬' },
  { id: 'avatar', label: '아바타' },
  { id: 'status', label: '스탯' },
  { id: 'history', label: '이력' }
] as const

const FIRST_SPECIAL_SLOT_INDEX = 9

function switchingItemName(
  skillName: string,
  slot: string,
  grade: SwitchingGrade,
  isSpecial: boolean
): string {
  if (grade === 'legendary') {
    if (isSpecial) {
      return `극한의 심연의 ${slot} : ${skillName}`
    }

    return `극한의 심연의 편린 ${slot} : ${skillName}`
  }

  if (grade === 'unique') {
    if (isSpecial) {
      return `짙은 뒤틀린 심연의 ${slot} : ${skillName}`
    }

    return `짙은 심연의 편린 ${slot} : ${skillName}`
  }

  return '미장착'
}

function makeSwitching(
  skillName: string,
  grades: readonly SwitchingGrade[]
): NonNullable<BuffView['switching']> {
  const flatSlots = BUFF_GROUPS.flatMap((group) => group.slots.map(([, slot]) => slot))

  return flatSlots.map((slot, index) => {
    const grade = grades[index] ?? 'empty'
    const isSpecial = index >= FIRST_SPECIAL_SLOT_INDEX
    const itemName = switchingItemName(skillName, slot, grade, isSpecial)

    return { slot, grade, itemName }
  })
}

const nextSeasonSwitching = makeSwitching('셰이크 다운', [
  'legendary',
  'legendary',
  'legendary',
  'legendary',
  'unique',
  'unique',
  'unique',
  'unique',
  'unique',
  'unique',
  'unique',
  'unique'
])
const fullSwitching = makeSwitching('셰이크 다운', [
  'unique',
  'unique',
  'unique',
  'unique',
  'unique',
  'unique',
  'unique',
  'unique',
  'unique',
  'unique',
  'unique',
  'unique'
])
const incompleteSwitching = makeSwitching('광적인 믿음', [
  'unique',
  'unique',
  'unique',
  'unique',
  'unique',
  'unique',
  'unique',
  'unique',
  'empty',
  'unique',
  'empty',
  'empty'
])

export const BUFF_REMAKE_SCENARIOS = {
  dealerNextMix: {
    role: 'dealer',
    skillName: '셰이크 다운',
    level: 19,
    maxLevel: 20,
    switching: nextSeasonSwitching,
    leveling: [
      {
        slot: '칭호',
        gain: 2,
        target: 3,
        itemName: '봉인의 수호자[어둠]',
        detail: '셰이크 다운 스킬 Lv +2'
      },
      {
        slot: '아바타 상의',
        gain: 2,
        target: 2,
        itemName: '레어 상의 아바타',
        detail: '옵션 +1, 플래티넘 +1'
      },
      {
        slot: '아바타 하의',
        gain: 1,
        target: 1,
        itemName: '레어 하의 아바타',
        detail: '플래티넘 +1'
      },
      {
        slot: '크리쳐',
        gain: 1,
        target: 1,
        itemName: '쁘띠 크리쳐',
        detail: '스킬 Lv +1'
      }
    ]
  },
  dealerUniqueFull: {
    role: 'dealer',
    skillName: '셰이크 다운',
    level: 20,
    maxLevel: 20,
    switching: fullSwitching,
    leveling: [
      {
        slot: '칭호',
        gain: 3,
        target: 3,
        itemName: '진정한 각성을 이룬 자',
        detail: '셰이크 다운 스킬 Lv +3'
      },
      {
        slot: '아바타 상의',
        gain: 2,
        target: 2,
        itemName: '레어 상의 아바타',
        detail: '옵션 +1, 플래티넘 +1'
      },
      {
        slot: '아바타 하의',
        gain: 1,
        target: 1,
        itemName: '레어 하의 아바타',
        detail: '플래티넘 +1'
      },
      {
        slot: '크리쳐',
        gain: 1,
        target: 1,
        itemName: '쁘띠 크리쳐',
        detail: '스킬 Lv +1'
      }
    ]
  },
  dealerIncomplete: {
    role: 'dealer',
    skillName: '광적인 믿음',
    level: 17,
    maxLevel: 20,
    switching: incompleteSwitching,
    leveling: [
      {
        slot: '칭호',
        gain: 2,
        target: 3,
        itemName: '모험가의 의지[어둠]',
        detail: '광적인 믿음 스킬 Lv +2'
      },
      {
        slot: '아바타 상의',
        gain: 1,
        target: 2,
        itemName: '레어 상의 아바타',
        detail: '옵션 +1, 플래티넘 미장착'
      },
      {
        slot: '아바타 하의',
        gain: 0,
        target: 1,
        itemName: '미장착',
        detail: '스킬 Lv 상승 없음'
      },
      {
        slot: '크리쳐',
        gain: 1,
        target: 1,
        itemName: '2026 쁘띠 발키리',
        detail: '스킬 Lv +1'
      }
    ]
  },
  buffer: {
    role: 'buffer',
    skillName: '러블리 템포',
    level: 30,
    maxLevel: 30,
    switching: null,
    leveling: [
      {
        slot: '칭호',
        gain: 3,
        target: 3,
        itemName: '모험가의 의지[빛]',
        detail: '러블리 템포 스킬 Lv +3'
      },
      {
        slot: '아바타 상의',
        gain: 2,
        target: 2,
        itemName: '레어 상의 아바타',
        detail: '옵션 +1, 플래티넘 +1'
      },
      {
        slot: '아바타 하의',
        gain: 1,
        target: 1,
        itemName: '레어 하의 아바타',
        detail: '플래티넘 +1'
      },
      {
        slot: '크리쳐',
        gain: 1,
        target: 1,
        itemName: '쁘띠 뮤즈',
        detail: '스킬 Lv +1'
      }
    ]
  }
} as const satisfies Record<string, BuffRemakeScenario>

function CharacterSummaryHeader({ detail }: { detail: CharacterDetailView }): React.JSX.Element {
  const { character } = detail
  const role = detail.card?.role === 'buffer' ? 'buffer' : 'dealer'
  const scoreValue = role === 'dealer' ? '1,365,155' : '6,248,910'
  const scoreLabel = role === 'dealer' ? '장비' : '버프'
  const scoreColor = SCORE_TONES[role]

  return (
    <div className="site-panel flex items-center justify-between gap-4 p-4 max-sm:p-3">
      <div className="flex min-w-0 items-center gap-3">
        <div className="portrait portrait-md shrink-0">
          <Portrait src={characterImageUrl(character)} jobName={character.jobName} />
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <ServerBadge serverId={character.serverId} />
            <span className="text-xl font-semibold tracking-heading text-fg">
              {character.characterName}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-fg-subtle">
            <span>{displayJobName(character, detail.card?.role)}</span>
            <span>{character.adventureName}</span>
            <span>{character.guildName}</span>
          </div>
        </div>
      </div>
      <div className="flex shrink-0 items-baseline gap-4 max-sm:flex-col max-sm:items-end max-sm:gap-1">
        <span className="num text-sm font-semibold text-game-fame">
          {character.fame?.toLocaleString('ko-KR') ?? '136,251'}
        </span>
        <span className={`num text-sm font-semibold ${scoreColor}`}>
          <span className="mr-1 font-sans text-xs font-normal text-fg-subtle">{scoreLabel}</span>
          {scoreValue}
        </span>
      </div>
    </div>
  )
}

function EquipmentPreviewTable({ items }: { items: readonly EquipmentRow[] }): React.JSX.Element {
  const table = useDataTable({
    data: [...items],
    getRowId: (row, index) => `${row.slotId ?? 'slot'}-${index}`,
    columns: [
      {
        id: 'slot',
        header: <th scope="col">부위</th>,
        cell: (row) => <td className="text-xs whitespace-nowrap text-fg-subtle">{row.slotName}</td>
      },
      {
        id: 'item',
        header: <th scope="col">아이템</th>,
        cell: (row) => (
          <td>
            <div className="flex min-w-0 items-center gap-3">
              <ItemIcon itemId={row.itemId} rarity={row.rarity} />
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                {row.reinforce !== null ? (
                  <span
                    className={`num text-xs font-semibold ${enhancementTextClasses[row.reinforce.kind]}`}
                  >
                    +{row.reinforce.value}
                  </span>
                ) : null}
                <ItemName name={row.itemName} rarity={row.rarity} />
              </div>
            </div>
          </td>
        )
      },
      {
        id: 'enchant',
        header: <th scope="col">마법부여</th>,
        cell: (row) => (
          <td>
            <EnchantLines options={row.enchants} />
          </td>
        )
      }
    ]
  })

  return <DataTable table={table} wrap />
}

export function BuffRemakeBoard({
  scenario,
  defaultPopoverOpen = false
}: {
  scenario: BuffRemakeScenario
  defaultPopoverOpen?: boolean
}): React.JSX.Element {
  const detail = storyCharacterDetail(scenario.role)
  const equipmentView = toEquipmentView(detail)
  const oathSet = detail.oath !== null ? toOathView(detail.oath).set : null

  return (
    <StoryFrame path="/c/cain/story-dealer">
      <AccountSessionProvider>
        <SiteFrame blogPosts={[]}>
          <div className="site-panels">
            <CharacterSummaryHeader detail={detail} />

            <Tabs.Root value="equipment" className="site-panel section flex flex-col py-0">
              <Tabs.List aria-label="캐릭터 정보">
                {CHARACTER_TAB_LABELS.map(({ id, label }) => (
                  <Tabs.Tab key={id} value={id}>
                    {label}
                  </Tabs.Tab>
                ))}
              </Tabs.List>

              <Tabs.Panel value="equipment" className="min-h-[360px] text-sm">
                <div className="buff-remake-strip-group">
                  {equipmentView.set !== null ? (
                    <div className="buff-remake-strip-row max-sm:contents">
                      <span className="label">장비</span>
                      <ItemName name={equipmentView.set.name} rarity={equipmentView.set.rarity} />
                      {equipmentView.set.rarityName !== null ? (
                        <RarityBadge rarity={equipmentView.set.rarity}>
                          {equipmentView.set.rarityName}
                        </RarityBadge>
                      ) : null}
                      {equipmentView.set.point !== null ? (
                        <span className="num text-fg-muted">
                          {formatPoint(equipmentView.set.point)}
                        </span>
                      ) : null}
                      {detail.mistAssimilation?.level != null ? (
                        <span className="flex items-center gap-2 justify-self-end max-sm:col-span-full sm:col-start-6">
                          <span className="label">안개 융화</span>
                          <b className={`${itemPartClasses.name} num`}>
                            {`Lv ${detail.mistAssimilation.level}`}
                          </b>
                        </span>
                      ) : null}
                    </div>
                  ) : null}

                  {oathSet !== null ? (
                    <div className="buff-remake-strip-row">
                      <span className="label">서약</span>
                      <ItemName name={oathSet.name} rarity={oathSet.rarity} />
                      {oathSet.rarityName !== null ? (
                        <RarityBadge rarity={oathSet.rarity}>{oathSet.rarityName}</RarityBadge>
                      ) : null}
                      {oathSet.point !== null ? (
                        <span className="num text-fg-muted">{formatPoint(oathSet.point)}</span>
                      ) : null}
                    </div>
                  ) : null}

                  <BuffButton
                    view={scenario}
                    defaultOpen={defaultPopoverOpen}
                    icon={SKILL_ICONS[scenario.skillName]}
                  />
                </div>

                <EquipmentPreviewTable items={equipmentView.items} />
              </Tabs.Panel>
            </Tabs.Root>
          </div>
        </SiteFrame>
      </AccountSessionProvider>
    </StoryFrame>
  )
}
