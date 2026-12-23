import { DataTable, useDataTable } from '@dfragon/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { ValueWithDelta } from './ValueWithDelta'

const meta = {
  title: 'Patterns/값과 증감',
  component: ValueWithDelta,
  args: { baseline: 136_647, simulated: 136_658, display: 'simulated' },
  decorators: [
    (Story) => (
      <div className="font-sans text-sm text-fg">
        <Story />
      </div>
    )
  ]
} satisfies Meta<typeof ValueWithDelta>

export default meta
type Story = StoryObj<typeof meta>

const CURRENT_VALUES = [
  { label: '명성', baseline: 136_647, simulated: 136_658 },
  { label: '장비 점수', baseline: 1_388_832, simulated: 1_392_932 }
]

function CurrentValuesTable(): React.JSX.Element {
  const table = useDataTable({
    data: CURRENT_VALUES,
    getRowId: (row) => row.label,
    columns: [
      { id: 'label', header: <th>항목</th>, cell: (row) => <td>{row.label}</td> },
      {
        id: 'value',
        header: <th className="table-num">현재 값 / 변화</th>,
        cell: (row) => (
          <td className="table-num">
            <ValueWithDelta
              display="baseline"
              variant="table"
              baseline={row.baseline}
              simulated={row.simulated}
            />
          </td>
        )
      }
    ]
  })

  return <DataTable table={table} />
}

export const Simulation: Story = { name: '변경 후 값' }
export const Current: Story = {
  name: '현재 값과 증감',
  render: () => <CurrentValuesTable />
}
export const Decrease: Story = { name: '감소', args: { simulated: 136_487 } }
export const Unchanged: Story = { name: '변화 없음', args: { simulated: 136_647 } }
export const Missing: Story = { name: '계산 불가', args: { simulated: null } }
export const Approximate: Story = {
  name: '근사값',
  args: { approximate: true, approximateDelta: true }
}
