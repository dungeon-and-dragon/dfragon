import { formatNumber } from '@dfragon/lib/number-format'
import { Tabs } from '@dfragon/ui'
import { SiteFrame } from '#app/SiteFrame'
import { AccountSessionProvider } from '#entities/account'
import {
  type CHARACTER_SERVER_NAMES,
  type CharacterDetailView,
  characterImageUrl,
  displayJobName,
  Portrait,
  SCORE_TONES,
  type StatusLayout,
  ServerBadge
} from '#entities/character'
import { CharacterSummaryEnhancements, StatusTabContent } from '#pages/character'
import { storyCharacterDetail, storyElementGains } from '#pages/character/api/character.fixture'
import { StoryFrame } from '#testing/story-support/StoryFrame'

const CHARACTER_TAB_LABELS = [
  { id: 'equipment', label: '장비' },
  { id: 'skill', label: '스킬' },
  { id: 'avatar', label: '아바타' },
  { id: 'status', label: '스탯' },
  { id: 'history', label: '이력' },
  { id: 'simulator', label: '장비 시뮬레이터' }
] as const

export type StatusRemakeScenario = Readonly<{
  role: 'dealer' | 'buffer'
  characterName: string
  serverId: keyof typeof CHARACTER_SERVER_NAMES
  jobLabel: string
  fame: number
  scoreLabel: string
  scoreValue: string
  mistLevel: number
}> &
  StatusLayout

export const STATUS_REMAKE_SCENARIOS = {
  dealerPhysicalPercent: {
    role: 'dealer',
    solo: null,
    characterName: '캐릭터1',
    serverId: 'cain',
    jobLabel: '이단심판관',
    fame: 123_633,
    scoreLabel: '장비 점수',
    scoreValue: '1,365,155',
    mistLevel: 100,
    hero: [
      {
        label: '힘',
        value: '5,451',
        gain: { solo: 1.56, party: 0.083 }
      },
      {
        label: '물리 공격',
        value: '3,318',
        gain: { solo: 2.93, party: 0.289 }
      },
      {
        label: '화, 명속성 강화',
        value: '306',
        dungeonElement: 436,
        elementGains: storyElementGains[436]
      }
    ],
    crits: [{ label: '물리 크리티컬', value: 105.5, cap: 100 }],
    cooldown: { label: '최종 쿨타임 감소율', value: 46.1, cap: 70 },
    speeds: [
      { label: '공격 속도', value: 122, normal: 137.4, awakening: 189.8, cap: 200 },
      { label: '캐스팅 속도', value: 105.5, normal: 120.9, awakening: 173.3, cap: 300 },
      { label: '이동 속도', value: 137, normal: 152.4, awakening: 204.8, cap: 300 }
    ],
    details: [
      { label: '공격력 증가', value: '71,104.5%' },
      { label: '공격력 증폭', value: '73%' },
      { label: '화, 명속성 피해', value: '201.20%', dungeon: true },
      { label: '특수 오브젝트 데미지', value: '12%' },
      { label: '최종 데미지 증가', value: '122,134,200%' }
    ]
  },
  dealerPhysicalFixed: {
    role: 'dealer',
    solo: null,
    characterName: '캐릭터2',
    serverId: 'diregie',
    jobLabel: '블레이드',
    fame: 77_045,
    scoreLabel: '장비 점수',
    scoreValue: '812,440',
    mistLevel: 85,
    hero: [
      {
        label: '힘',
        value: '4,542',
        gain: { solo: 1.82, party: 0.083 }
      },
      {
        label: '독립 공격',
        value: '4,218',
        gain: { solo: 2.32, party: 0.281 }
      },
      {
        label: '암속성 강화',
        value: '172',
        dungeonElement: 302,
        elementGains: storyElementGains[302]
      }
    ],
    crits: [{ label: '물리 크리티컬', value: 95.3, cap: 100 }],
    cooldown: { label: '최종 쿨타임 감소율', value: 15, cap: 70 },
    speeds: [
      { label: '공격 속도', value: 95.8, normal: 111.2, awakening: 163.6, cap: 200 },
      { label: '캐스팅 속도', value: 75.5, normal: 90.9, awakening: 143.3, cap: 300 },
      { label: '이동 속도', value: 87.6, normal: 103, awakening: 155.4, cap: 300 }
    ],
    details: [
      { label: '공격력 증가', value: '63,790.5%' },
      { label: '공격력 증폭', value: '31%' },
      { label: '암속성 피해', value: '140.90%', dungeon: true },
      { label: '특수 오브젝트 데미지', value: '15%' },
      { label: '최종 데미지 증가', value: '1,912,304.1%' }
    ]
  },
  dealerConversion: {
    role: 'dealer',
    solo: null,
    characterName: '캐릭터3',
    serverId: 'cain',
    jobLabel: '배틀메이지',
    fame: 118_420,
    scoreLabel: '장비 점수',
    scoreValue: '1,194,800',
    mistLevel: 100,
    hero: [
      {
        label: '힘 / 지능',
        value: '5,240 / 5,180',
        gain: { solo: 1.61, party: 0.083 }
      },
      {
        label: '물리 / 마법 공격',
        value: '3,120 / 3,080',
        gain: { solo: 3.11, party: 0.29 }
      },
      {
        label: '수속성 강화',
        value: '312',
        dungeonElement: 442,
        elementGains: storyElementGains[442]
      }
    ],
    crits: [
      { label: '물리 크리티컬', value: 102.5, cap: 100 },
      { label: '마법 크리티컬', value: 96.5, cap: 100 }
    ],
    cooldown: {
      label: '최종 쿨타임 감소율',
      value: 70,
      cap: 70,
      detail: '쿨타임 감소 66%, 회복속도 15%'
    },
    speeds: [
      { label: '공격 속도', value: 148.5, normal: 163.9, awakening: 216.3, cap: 200 },
      { label: '캐스팅 속도', value: 132, normal: 147.4, awakening: 199.8, cap: 300 },
      { label: '이동 속도', value: 144, normal: 159.4, awakening: 211.8, cap: 300 }
    ],
    details: [
      { label: '공격력 증가', value: '71,644.5%' },
      { label: '공격력 증폭', value: '71%' },
      { label: '수속성 피해', value: '203.90%', dungeon: true },
      { label: '특수 오브젝트 데미지', value: '18%' },
      { label: '최종 데미지 증가', value: '148,920,000%' }
    ]
  },
  bufferMaleCrusader: {
    solo: {
      crits: [{ label: '마법 크리티컬', value: 105.5, cap: 100 }],
      speeds: [
        { label: '공격 속도', value: 120.4, cap: 200 },
        { label: '캐스팅 속도', value: 119.9, cap: 300 },
        { label: '이동 속도', value: 123.4, cap: 300 }
      ],
      cooldown: { label: '최종 쿨타임 감소율', value: 72, cap: 70 }
    },
    role: 'buffer',
    characterName: '캐릭터4',
    serverId: 'siroco',
    jobLabel: '크루세이더(남, 버퍼)',
    fame: 100_448,
    scoreLabel: '버프 점수',
    scoreValue: '67,860',
    mistLevel: 100,
    hero: [
      { label: '체력', value: '6,594' },
      {
        label: '정신력',
        value: '7,184',
        buffScoreDelta: 638
      }
    ],
    crits: [{ label: '마법 크리티컬', value: 98.5, cap: 100 }],
    cooldown: { label: '최종 쿨타임 감소율', value: 65, cap: 70 },
    speeds: [
      { label: '공격 속도', value: 105, normal: 120.4, awakening: 172.8, cap: 200 },
      { label: '캐스팅 속도', value: 111.5, normal: 126.9, awakening: 179.3, cap: 300 },
      { label: '이동 속도', value: 108, normal: 123.4, awakening: 175.8, cap: 300 }
    ],
    details: []
  },
  bufferMuse: {
    solo: {
      crits: [{ label: '마법 크리티컬', value: 130.5, cap: 100 }],
      speeds: [
        { label: '공격 속도', value: 126.4, cap: 200 },
        { label: '캐스팅 속도', value: 134.7, cap: 300 },
        { label: '이동 속도', value: 123.4, cap: 300 }
      ],
      cooldown: { label: '최종 쿨타임 감소율', value: 32, cap: 70 }
    },
    role: 'buffer',
    characterName: '캐릭터5',
    serverId: 'cain',
    jobLabel: '뮤즈',
    fame: 80_521,
    scoreLabel: '버프 점수',
    scoreValue: '58,420',
    mistLevel: 96,
    hero: [
      {
        label: '정신력',
        value: '7,692',
        buffScoreDelta: 532
      }
    ],
    crits: [{ label: '마법 크리티컬', value: 125.5, cap: 100 }],
    cooldown: { label: '최종 쿨타임 감소율', value: 15, cap: 70 },
    speeds: [
      { label: '공격 속도', value: 111, normal: 126.4, awakening: 178.8, cap: 200 },
      { label: '캐스팅 속도', value: 126.3, normal: 141.7, awakening: 194.1, cap: 300 },
      { label: '이동 속도', value: 108, normal: 123.4, awakening: 175.8, cap: 300 }
    ],
    details: []
  }
} satisfies Record<string, StatusRemakeScenario>

function CharacterSummaryHeader({
  detail,
  scenario
}: {
  detail: CharacterDetailView
  scenario: StatusRemakeScenario
}): React.JSX.Element {
  const { character } = detail
  const scoreColor = SCORE_TONES[scenario.role]

  return (
    <section
      aria-label="캐릭터 요약"
      className="site-panel section grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 px-4 md:grid-cols-[auto_minmax(0,320px)_1fr_auto] md:gap-6 md:px-3"
    >
      <div className="portrait portrait-lg">
        <Portrait src={characterImageUrl(character)} jobName={character.jobName} />
      </div>
      <div className="flex min-w-0 flex-col gap-2 max-md:col-span-2">
        <h1 className="screen-title min-w-0">{scenario.characterName}</h1>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <ServerBadge serverId={scenario.serverId} />
          <span className="text-fg-adventure">모험단1</span>
          <span aria-hidden="true" className="h-[10px] w-px bg-line-strong" />
          <span className="text-fg-guild">길드1</span>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="text-fg-muted">
            {scenario.jobLabel || displayJobName(character, scenario.role)}
          </span>
          <span className="num text-fg-subtle">Lv 115</span>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-3 max-md:col-span-2">
        <div className="flex flex-wrap gap-6 max-md:gap-3">
          <div className="stat min-w-[104px] items-start whitespace-nowrap max-md:min-w-0 max-md:[&_.stat-value]:text-sm">
            <span className="stat-label">명성</span>
            <span className="stat-value text-game-fame">
              {formatNumber(scenario.fame, { maximumFractionDigits: 3 })}
            </span>
          </div>
          <div className="stat min-w-[104px] items-start whitespace-nowrap max-md:min-w-0 max-md:[&_.stat-value]:text-sm">
            <span className="stat-label">{scenario.scoreLabel}</span>
            <span className={`stat-value ${scoreColor}`}>{scenario.scoreValue}</span>
          </div>
        </div>
        <CharacterSummaryEnhancements mistLevel={scenario.mistLevel}>
          {null}
        </CharacterSummaryEnhancements>
      </div>
    </section>
  )
}

export function StatusRemakeBoard({
  scenario
}: {
  scenario: StatusRemakeScenario
}): React.JSX.Element {
  const detail = storyCharacterDetail(scenario.role)

  return (
    <StoryFrame path="/c/cain/story-dealer">
      <AccountSessionProvider>
        <SiteFrame blogPosts={[]}>
          <div className="site-panels">
            <CharacterSummaryHeader detail={detail} scenario={scenario} />

            <Tabs.Root value="status" className="site-panel section flex flex-col py-0">
              <Tabs.List aria-label="캐릭터 정보">
                {CHARACTER_TAB_LABELS.map(({ id, label }) => (
                  <Tabs.Tab key={id} value={id}>
                    {label}
                  </Tabs.Tab>
                ))}
              </Tabs.List>

              <Tabs.Panel value="status" className="min-h-[360px] text-sm">
                <StatusTabContent stats={scenario} />
              </Tabs.Panel>
            </Tabs.Root>
          </div>
        </SiteFrame>
      </AccountSessionProvider>
    </StoryFrame>
  )
}
