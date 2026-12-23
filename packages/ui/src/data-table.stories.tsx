import type { Meta, StoryObj } from '@storybook/react-vite'
import { DataTable, type DataTableProps } from './data-table'
import { useDataTable, type TableColumn } from './use-data-table'

const ROWS = [
  { id: 'muse', job: '뮤즈', clears: 128 },
  { id: 'witch', job: '마도학자', clears: 96 },
  { id: 'mechanic', job: '메카닉', clears: 72 }
]

const COLUMNS: TableColumn<(typeof ROWS)[number]>[] = [
  {
    id: 'job',
    header: <th scope="col">전직</th>,
    cell: (row) => <th scope="row">{row.job}</th>
  },
  {
    id: 'clears',
    col: <col className="w-[112px]" />,
    header: (
      <th scope="col" className="table-num">
        클리어
      </th>
    ),
    cell: (row) => <td className="table-num">{row.clears}</td>
  }
]

type StoryProps = Omit<DataTableProps, 'table'>

function ClearCounts(props: StoryProps) {
  const table = useDataTable({ data: ROWS, columns: COLUMNS, getRowId: (row) => row.id })

  return <DataTable {...props} table={table} />
}

const meta = {
  title: 'Components/DataTable',
  component: ClearCounts,
  args: { 'aria-label': '전직별 클리어', fixed: true, wrap: false },
  argTypes: {
    fixed: { control: 'boolean' },
    wrap: { control: 'boolean' }
  }
} satisfies Meta<typeof ClearCounts>

export default meta

type Story = StoryObj<typeof meta>

export const Playground: Story = {}
