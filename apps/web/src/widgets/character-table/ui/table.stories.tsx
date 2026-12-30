import { DataTable, TableScroll, useDataTable } from '@dfragon/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import {
  rankingPortrait,
  worldBossRankingsFixture
} from '#entities/ranking/api/world-boss-rankings.handlers'
import { WorldBossRankingRow } from './WorldBossRankingRow'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { StoryScreen } from '#testing/story-support/StoryScreen'
import { storyRankedCharacters } from '#entities/ranking/api/ranked-characters.fixture'
import { CharacterTable, SkeletonRow } from './CharacterTable'
import { CharacterCell } from './CharacterCell'
import { CharacterComparisonTable } from './CharacterComparisonTable'
import { CharacterMetric } from './CharacterMetric'
import { ScoreValue } from './ScoreValue'
import { ListBox } from '#shared/ui/ListBox'
import { TitleBox, TitleStat } from '#shared/ui/TitleBox'

const meta = {
  title: 'Patterns/표',
  decorators: [
    (Story) => (
      <StoryFrame>
        <StoryScreen>
          <Story />
        </StoryScreen>
      </StoryFrame>
    )
  ]
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

const rows = storyRankedCharacters(10)

const CHARACTER_METRICS = [
  {
    id: 'current',
    buffCell: (
      <ScoreValue
        score={{
          calculator: 'buff',
          value: 321_000,
          approximate: { source: 'input_gate_diagnostic' }
        }}
      />
    )
  },
  {
    id: 'simulated',
    simulatedFame: 136_658,
    simulatedEquipment: 1_392_932,
    buffCell: (
      <CharacterMetric
        kind="buff"
        value={321_000}
        simulated={322_250}
        approximateNote="이전 시즌 융합석을 빼고 계산한 값"
      />
    )
  }
]

function CharacterMetricsTable(): React.JSX.Element {
  const table = useDataTable({
    data: CHARACTER_METRICS,
    getRowId: (row) => row.id,
    columns: [
      {
        id: 'fame',
        header: (
          <th scope="col" className="table-num">
            명성
          </th>
        ),
        cell: (row) => (
          <td className="table-num">
            <CharacterMetric kind="fame" value={136_647} simulated={row.simulatedFame} />
          </td>
        )
      },
      {
        id: 'equipment',
        header: (
          <th scope="col" className="table-num">
            장비 점수
          </th>
        ),
        cell: (row) => (
          <td className="table-num">
            <CharacterMetric
              kind="equipment"
              value={1_388_832}
              simulated={row.simulatedEquipment}
            />
          </td>
        )
      },
      {
        id: 'buff',
        header: (
          <th scope="col" className="table-num">
            버프 점수
          </th>
        ),
        cell: (row) => <td className="table-num">{row.buffCell}</td>
      }
    ]
  })

  return <DataTable table={table} fixed />
}

export const 캐릭터수치: Story = {
  tags: ['ui-example-character-metrics'],
  render: () => <CharacterMetricsTable />
}

export const 캐릭터표: Story = {
  render: () => (
    <ListBox name="명성 랭킹">
      <CharacterTable rows={rows} scorePlacement="column" />
    </ListBox>
  )
}

export const 캐릭터비교표: Story = {
  tags: ['ui-example-character-comparison'],
  render: () => (
    <CharacterComparisonTable
      role="dealer"
      rows={[rows[0]!, { ...rows[1]!, score: null }].map((character) => {
        const baseline = character.score?.value ?? null
        const simulated = baseline !== null ? baseline + 4_100 : null

        return {
          id: character.characterId,
          character: <CharacterCell character={character} stackOnCompact />,
          enchant: '미부여',
          fame: { baseline: character.fame, simulated: null },
          score: { baseline, simulated }
        }
      })}
    />
  )
}

export const 명성아래점수: Story = {
  render: () => (
    <div className="w-[400px] max-w-full">
      <ListBox name="명성 랭킹">
        <CharacterTable rows={rows.slice(3, 6)} scorePlacement="belowFame" affiliations={[]} />
      </ListBox>
    </div>
  )
}

export const 순위없음: Story = {
  render: () => (
    <ListBox name="길드원">
      <CharacterTable rows={rows.slice(0, 5)} ranked={false} affiliations={['adventure']} />
    </ListBox>
  )
}

export const 받는중: Story = {
  render: () => (
    <ListBox name="명성 랭킹">
      <CharacterTable
        rows={[]}
        scorePlacement="column"
        trailing={Array.from({ length: 5 }, (_, index) => (
          <SkeletonRow key={index} scorePlacement="column" />
        ))}
      />
    </ListBox>
  )
}

export const 제목상자: Story = {
  render: () => (
    <TitleBox title="길드1">
      <TitleStat label="길드원" value="48" />
      <TitleStat label="평균 명성" value="128,512" />
    </TitleBox>
  )
}

const longNameRows = [
  { ...rows[0]!, characterName: '캐릭터이름이아주길어서칸을넘기는경우'.repeat(3) },
  ...rows.slice(1, 4)
]

export const 말줄임: Story = {
  tags: ['ui-example-name-overflow'],
  render: () => (
    <ListBox name="명성 랭킹">
      <CharacterTable rows={longNameRows} />
    </ListBox>
  )
}

// 이름은 게임의 12바이트 제한에서 가장 넓은 한글 6자와 영문 12자, 순위는 cursor로 끝까지 넘긴 여섯 자리까지 둔다.
const widestRows = [
  { ...rows[0]!, rank: 1 },
  {
    ...rows[1]!,
    rank: 100,
    characterName: '뛟뛟뛟뛟뛟뛟',
    adventureName: '뛟뛟뛟뛟뛟뛟',
    guildName: '뛟뛟뛟뛟뛟뛟'
  },
  {
    ...rows[2]!,
    rank: 123_456,
    characterName: 'WWWWWWWWWWWW',
    adventureName: 'WWWWWWWWWWWW',
    guildName: 'WWWWWWWWWWWW'
  }
]

export const 열폭: Story = {
  render: () => (
    <ListBox name="명성 랭킹">
      <CharacterTable rows={widestRows} />
    </ListBox>
  )
}

export const 좁은폭열폭: Story = {
  render: () => (
    <div className="w-[390px] max-w-full">
      <ListBox name="명성 랭킹">
        <CharacterTable rows={widestRows} affiliations={[]} />
      </ListBox>
    </div>
  )
}

const ITEMS = [
  [
    '머리 아바타',
    '레어 머리 아바타',
    '시전 속도 14% 증가',
    '찬란한 붉은빛 엠블렘[힘], 빛나는 붉은빛 엠블렘[힘]'
  ],
  [
    '상의 아바타',
    '레어 상의 아바타',
    '힘 55 증가',
    '찬란한 푸른빛 엠블렘[이동속도], 화려한 녹색빛 엠블렘[물리크리티컬]'
  ],
  ['무기 아바타', '레어 무기 아바타', '-', '플래티넘 엠블렘[센세이션]']
] as const

function ItemTable({ wrap, selected }: { wrap: boolean; selected?: number }): React.JSX.Element {
  const table = useDataTable({
    data: ITEMS,
    getRowId: ([slot]) => slot,
    columns: [
      {
        id: 'slot',
        header: (
          <th scope="col" className="w-[96px]">
            부위
          </th>
        ),
        cell: ([slot]) => <td className="text-xs text-fg-subtle">{slot}</td>
      },
      {
        id: 'name',
        header: <th scope="col">아바타</th>,
        cell: ([, name]) => <td className="font-semibold text-rarity-rare">{name}</td>
      },
      {
        id: 'option',
        header: (
          <th scope="col" className="w-[200px]">
            옵션
          </th>
        ),
        cell: ([, , option]) => <td className="text-fg-muted">{option}</td>
      },
      {
        id: 'emblem',
        header: (
          <th scope="col" className="w-[240px]">
            엠블렘
          </th>
        ),
        cell: ([, , , emblem]) => <td>{emblem}</td>
      },
      {
        id: 'points',
        header: (
          <th scope="col" className="table-num w-[96px]">
            포인트
          </th>
        ),
        cell: (_row, index) => <td className="table-num">{(index + 1) * 120}</td>
      }
    ]
  })

  return (
    <TableScroll>
      <table className={`table min-w-[800px]${wrap ? ' table-wrap' : ''}`}>
        <thead>{table.header}</thead>
        <tbody>
          {table.rows.map((row, index) => (
            <tr key={row.id} aria-selected={index === selected || undefined}>
              {row.cells}
            </tr>
          ))}
        </tbody>
      </table>
    </TableScroll>
  )
}

// hover한 행과 고른 행은 같은 면 색이라 고른 행으로 둘 다 보인다.
export const hover와선택: Story = {
  render: () => (
    <ListBox name="아바타">
      <ItemTable wrap={false} selected={1} />
    </ListBox>
  )
}

export const 줄바꿈: Story = {
  render: () => (
    <ListBox name="아바타">
      <ItemTable wrap />
    </ListBox>
  )
}

export const 좁은폭가로스크롤: Story = {
  render: () => (
    <div className="w-[390px] max-w-full">
      <ListBox name="명성 랭킹">
        <CharacterTable rows={rows.slice(0, 4)} />
      </ListBox>
    </div>
  )
}

export const 월드보스캐릭터선택: Story = {
  name: '월드보스 Top 10',
  parameters: { publicWebTheme: true, msw: [rankingPortrait] },
  render: function RankingPicker() {
    const [name, setName] = useState('')

    function select({ characterName }: { characterName: string }): void {
      setName(characterName)
    }

    return (
      <div className="max-w-[640px]">
        <output>{name}</output>
        <ol className="m-0 list-none p-0">
          {worldBossRankingsFixture.entries.map((entry, index) => (
            <WorldBossRankingRow
              key={entry.characterName}
              entry={entry}
              rank={index + 1}
              onSelect={select}
            />
          ))}
        </ol>
      </div>
    )
  }
}
