import type { Meta, StoryObj } from '@storybook/react-vite'
import { skillAdoptionOf } from '#entities/ranking'
import { storyCharacterDetail } from '#pages/character/api/character.fixture'
import { skillLevelingJobSkillsFixture } from '#pages/character-simulator/api/skill-rates.fixture'
import { skillDescriptionsRoute } from '#pages/character-simulator/api/skill-rates.handlers'
import { SkillDescriptionSource } from '#pages/character-simulator/api/useSkillDescriptions'
import { SkillDescriptionContent } from '#pages/character-simulator/components/SkillDescriptionTooltip'
import { skillStatsCatalogFixture, skillStatsFixture } from '#pages/stats/api/skill-stats.fixture'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { SkillAdoptionTooltip } from '#widgets/skill-window/ui/SkillAdoptionTooltip'
import { boardParameters, boardViewport } from '../board-viewport'
import './skillTooltip.css'

const detail = storyCharacterDetail('dealer')
const source = {
  identity: detail.character,
  skillIdsByName: new Map(skillLevelingJobSkillsFixture.map(({ name, skillId }) => [name, skillId]))
}
const marks: typeof skillStatsCatalogFixture.marks = {
  evolution: ['./boards/ffe62b7353da.png', './boards/8cb1d43db5cb.png'],
  enhancement: ['./boards/b6bca15d7bf1.png', './boards/4e92cb625f55.png']
}
const skill = skillStatsCatalogFixture.job.skills[2]!
const adoption = skillAdoptionOf(skillStatsFixture, {
  name: skill.name,
  level: 20,
  maxLevel: skill.maxLevel,
  hasEnhancement: true,
  evolutionNames: [skill.evolution![0].name, skill.evolution![1].name]
})

function Comparison() {
  const examples = [
    { label: '스킬 설명', content: <SkillDescriptionContent name="세례의 불길" level={46} /> },
    {
      label: '스킬 채택률',
      content: adoption && (
        <SkillAdoptionTooltip
          name={skill.name}
          adoption={adoption}
          role={null}
          marks={marks}
          now={Date.parse('2026-11-25T08:00:00Z')}
        />
      )
    }
  ]

  return (
    <StoryFrame>
      <SkillDescriptionSource value={source}>
        <main className="skill-tip-board min-h-screen bg-surface p-4">
          <div className="mx-auto flex max-w-[52rem] flex-col gap-4">
            <h1 className="text-base font-semibold">스킬창 툴팁</h1>
            {examples.map(({ label, content }) => (
              <section key={label} className="rounded-panel bg-canvas p-4">
                <h2 className="mt-0 mb-3 text-sm font-semibold">{label}</h2>
                <div className="flex flex-wrap items-start gap-6">
                  <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
                    <span className="text-xs text-fg-muted">기존</span>
                    <div className="tooltip">
                      <div className="tooltip-card skill-tip-original">{content}</div>
                    </div>
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
                    <span className="text-xs font-semibold">변경 후</span>
                    <div className="tooltip">{content}</div>
                  </div>
                </div>
              </section>
            ))}
          </div>
        </main>
      </SkillDescriptionSource>
    </StoryFrame>
  )
}

const meta = {
  title: 'Boards/스킬창 툴팁',
  id: 'boards-skill-tooltip',
  component: Comparison,
  parameters: { ...boardParameters, publicWebTheme: true, msw: [skillDescriptionsRoute(detail)] },
  globals: boardViewport(1440)
} satisfies Meta<typeof Comparison>
export default meta
type Story = StoryObj<typeof meta>
export const Desktop: Story = { name: '스킬 설명과 채택률' }
export const Mobile: Story = { name: '스킬 설명과 채택률 모바일', globals: boardViewport(390) }
