import type { Meta, StoryObj } from '@storybook/react-vite'
import { storyItemStats } from '#entities/ranking/api/item-stats.fixture'
import { OathUpgradeRates } from './OathUpgradeRates'

function Preview() {
  const stats = storyItemStats('2026-12-14T00:00:00Z')

  return (
    <main className="mx-auto max-w-[1120px] border-b border-line">
      <OathUpgradeRates rows={stats.oathCombinations} />
    </main>
  )
}

const meta = {
  title: 'Boards/묵언의 진의',
  id: 'oath-combinations',
  parameters: { layout: 'fullscreen' }
} satisfies Meta
export default meta
export const CombinationsPreview: StoryObj<typeof meta> = {
  name: '조합별 채택률',
  render: () => <Preview />
}
