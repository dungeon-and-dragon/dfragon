import type { Meta, StoryObj } from '@storybook/react-vite'
import {
  skillRatesCatalogFixture,
  skillRatesFixture
} from '#pages/character-simulator/api/skill-rates.fixture'
import type {
  SkillRateBreakdown,
  SkillRateRow
} from '#pages/character-simulator/api/useSkillRatesSimulation'
import { SkillRateReceipt } from './SkillRateReceipt'

const meta = {
  title: 'Screens/스킬 퍼쿨/영수증',
  parameters: { layout: 'fullscreen' }
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

const { sprite, skills } = skillRatesCatalogFixture.job
const icon = { sprite, ...skills[3]!.icon }

function receiptStory(row: SkillRateRow, breakdown: SkillRateBreakdown): Story {
  return {
    render: () => (
      <div className="flex min-h-screen justify-center bg-canvas p-6 font-sans">
        <div className="tooltip self-start">
          <SkillRateReceipt row={row} icon={icon} breakdown={breakdown} />
        </div>
      </div>
    )
  }
}

const [uncooled, baptism] = skillRatesFixture.rows

export const 기본: Story = receiptStory(baptism!, baptism!.breakdown!)

export const 쿨타임없음: Story = receiptStory(uncooled!, uncooled!.breakdown!)

// 줄이 많고 이름이 길 때의 모양을 보는 합성 값이다. 반복 공격이 있어 식이 두 줄이다.
export const 긴내역: Story = receiptStory(
  {
    ...baptism!,
    name: '이름이 아주 긴 합성 스킬 : 심판의 불길',
    learnedLevel: 38,
    level: 51,
    coefficient: 1_843_200,
    perCooldown: 92_160
  },
  {
    attacks: [
      { coefficient: 20_000, hits: 1 },
      { coefficient: 4_000, hits: 10 },
      { coefficient: 30_000, hits: 2, repeatSeconds: 15 }
    ],
    multipliers: [
      { kind: 'skill', name: '스킬 강화', rate: 1.6 },
      { kind: 'skill', name: '스킬 개화', rate: 1.2 },
      { kind: 'equipment', name: '합성 융합석', rate: 1.25 },
      { kind: 'equipment', name: '이름이 아주 긴 합성 장비 세트 옵션', rate: 2 },
      { kind: 'passive', name: '합성 패시브 1', rate: 1.6 },
      { kind: 'passive', name: '합성 패시브 2', rate: 2 }
    ],
    cooldown: {
      baseName: '기본 쿨타임',
      base: 50,
      steps: [
        { name: '정보창 쿨타임 감소', change: -0.25, seconds: 37.5 },
        { name: '합성 무기 마스터리', change: -0.2, seconds: 30 }
      ],
      seconds: 30,
      divisor: 30
    }
  }
)
