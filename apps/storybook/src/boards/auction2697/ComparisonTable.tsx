import { enchantLabelsForDisplay, EnchantLines } from '#entities/character'
import {
  CharacterCell,
  CharacterComparisonTable,
  type CharacterTableRow
} from '#widgets/character-table'

type Category = 'recommended' | 'same' | 'unknown'
type Character = {
  name: string
  server: CharacterTableRow['serverId']
  job: string
  sprite: readonly [number, number]
  fame: number
  score: number
  approximateSource?: string
  fameGain: number
  scoreGain: number
}

const dealerRows: readonly Character[] = [
  {
    name: '캐릭터1',
    server: 'cain',
    job: '웨펀마스터',
    sprite: [0, 0],
    fame: 136_647,
    score: 1_388_832,
    fameGain: 11,
    scoreGain: 4_100
  },
  {
    name: '캐릭터2',
    server: 'bakal',
    job: '버서커',
    sprite: [290, 0],
    fame: 136_610,
    score: 1_388_219,
    approximateSource: 'legacy_fusion_policy_a',
    fameGain: 11,
    scoreGain: 8_200
  },
  {
    name: '캐릭터3',
    server: 'diregie',
    job: '레인저(여)',
    sprite: [725, 291],
    fame: 136_573,
    score: 1_387_606,
    fameGain: 221,
    scoreGain: 21_700
  },
  {
    name: '캐릭터5',
    server: 'prey',
    job: '블레이드',
    sprite: [435, 97],
    fame: 136_498,
    score: 1_386_497,
    fameGain: 11,
    scoreGain: 0
  }
]

const bufferRow: Character = {
  name: '캐릭터4',
  server: 'siroco',
  job: '뮤즈',
  sprite: [435, 1020],
  fame: 136_536,
  score: 1_387_280,
  fameGain: 11,
  scoreGain: 1_250
}

type WornEnchant = {
  display: readonly { name: string; value: number | string }[]
  skillLevel?: number
}

const necklace = {
  display: [
    { name: '모든 속성 강화', value: 35 },
    { name: '최종 데미지 증가', value: '1.5%' }
  ]
}
const bufferNecklace = { display: [{ name: '올스탯', value: 110 }], skillLevel: 1 }
const wornByOrb: Readonly<Record<number, WornEnchant | undefined>> = {
  1: necklace,
  2: bufferNecklace,
  3: {
    display: [
      { name: '모든 속성 강화', value: 25 },
      { name: '올스탯', value: 80 }
    ]
  },
  4: { display: [{ name: '올스탯', value: 200 }] },
  5: {
    display: [
      { name: '공격력', value: 110 },
      { name: '올스탯', value: 90 },
      { name: '최종 데미지 증가', value: '1%' }
    ]
  },
  6: { display: [{ name: '올스탯', value: 100 }], skillLevel: 3 },
  7: { display: [{ name: '올스탯', value: 160 }] },
  8: {
    display: [
      { name: '공격력', value: 110 },
      { name: '올스탯', value: 90 },
      { name: '최종 데미지 증가', value: '2%' }
    ]
  },
  9: { display: [{ name: '올스탯', value: 125 }], skillLevel: 4 },
  10: necklace,
  11: bufferNecklace,
  12: {
    display: [
      { name: '올스탯', value: 50 },
      { name: '최종 데미지 증가', value: '2%' }
    ]
  },
  13: { display: [{ name: '올스탯', value: 150 }] },
  14: {
    display: [
      { name: '모든 속성 강화', value: 25 },
      { name: '올스탯', value: 100 }
    ]
  },
  15: { display: [{ name: '올스탯', value: 250 }] }
}

function currentEnchant(orbId: number, character: Character): WornEnchant | undefined {
  if (character.name === '캐릭터3') {
    return undefined
  }

  if (orbId === 1 && character.name === '캐릭터2') {
    return {
      display: [
        { name: '모든 속성 강화', value: 35 },
        { name: '최종 데미지 증가', value: '1%' }
      ]
    }
  }

  return wornByOrb[orbId]
}

function PortraitSprite({ sprite: [x, y] }: { sprite: Character['sprite'] }): React.JSX.Element {
  return (
    <span
      aria-hidden="true"
      className="absolute inset-0 bg-no-repeat"
      style={{
        backgroundImage: 'url(./ranking-jobs/grows.webp)',
        backgroundSize: '839px auto',
        backgroundPosition: `-${x + 30}px -${y + 1}px`
      }}
    />
  )
}

export function ComparisonTable({
  orbId,
  role,
  category
}: {
  orbId: number
  role: 'dealer' | 'buffer'
  category: Category
}): React.JSX.Element {
  const recommended = role === 'buffer' ? [bufferRow] : dealerRows
  const characters = category === 'recommended' ? recommended : recommended.slice(0, 1)
  const rows = characters.map((character) => {
    const { name, server, job, sprite, fame, score, fameGain, scoreGain } = character
    const enchant = currentEnchant(orbId, character)
    const options = enchant
      ? enchantLabelsForDisplay(enchant.display, enchant.skillLevel ?? null, role)
      : []

    return {
      id: name,
      character: (
        <CharacterCell
          character={{
            serverId: server,
            characterId: name,
            characterName: name,
            jobName: null,
            jobGrowName: job,
            level: null,
            role
          }}
          portrait={<PortraitSprite sprite={sprite} />}
          stackOnCompact
        />
      ),
      enchant: (
        <EnchantLines options={options} empty={<span className="text-fg-subtle">미부여</span>} />
      ),
      fame: {
        baseline: fame,
        simulated: category === 'unknown' ? null : fame + (category === 'same' ? 0 : fameGain)
      },
      score: {
        ...(character.approximateSource && {
          baselineSource: character.approximateSource,
          simulatedSource: character.approximateSource
        }),
        baseline: score,
        simulated: category === 'unknown' ? null : score + (category === 'same' ? 0 : scoreGain)
      }
    }
  })

  return <CharacterComparisonTable role={role} rows={rows} />
}
