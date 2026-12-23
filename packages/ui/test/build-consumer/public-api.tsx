import { createRef } from 'react'
import {
  Button,
  Checkbox,
  Chip,
  ChipGroup,
  DataTable,
  IconButton,
  Select,
  StatusChip,
  Switch,
  Tabs,
  TextField,
  TextFieldDescription,
  TextFieldError,
  TextFieldInput,
  TextFieldLabel,
  Tooltip,
  useDataTable
} from '@dfragon/ui'
import type {
  ButtonProps,
  DataTableOptions,
  DataTableProps,
  DataTableResult,
  IconButtonProps,
  SelectPopupProps,
  StatusChipProps,
  TableColumnFilter,
  TableColumnOrder,
  TableColumnPinning,
  TableColumnSizing,
  TableColumnState,
  TableExpanded,
  TableHeaderState,
  TablePaginationState,
  TableRowSelection,
  TableRowState,
  TableSort,
  TextFieldDescriptionProps,
  TextFieldErrorProps,
  TextFieldInputProps,
  TextFieldLabelProps,
  TextFieldProps
} from '@dfragon/ui'

export const components = [
  Button,
  Checkbox,
  Chip,
  ChipGroup,
  DataTable,
  IconButton,
  StatusChip,
  Switch,
  TextField,
  TextFieldDescription,
  TextFieldError,
  TextFieldInput,
  TextFieldLabel,
  Select.Trigger,
  Tabs.List,
  Tooltip.Popup
]

export type PublicProps = {
  button: ButtonProps
  table: DataTableProps
  tableOptions: DataTableOptions<{ job: string; clears: number }>
  tableResult: DataTableResult<{ job: string; clears: number }>
  tableColumnState: TableColumnState
  tableColumnFilter: TableColumnFilter
  tableRowSelection: TableRowSelection
  tableExpanded: TableExpanded
  tableRowState: TableRowState
  tableHeaderState: TableHeaderState
  tablePagination: TablePaginationState
  tableOrder: TableColumnOrder
  tableSizing: TableColumnSizing
  tablePinning: TableColumnPinning
  tableSort: TableSort
  field: TextFieldProps
  fieldLabel: TextFieldLabelProps
  input: TextFieldInputProps
  fieldDescription: TextFieldDescriptionProps
  fieldError: TextFieldErrorProps
  iconButton: IconButtonProps
  selectPopup: SelectPopupProps
  statusChip: StatusChipProps
}

export const button = (
  <Button variant="primary" ref={createRef<HTMLButtonElement>()}>
    산출물 소비자
  </Button>
)
export const input = <TextFieldInput ref={createRef<HTMLInputElement>()} placeholder="입력" />
export const iconButton = (
  <IconButton
    aria-label="설정"
    ref={createRef<HTMLButtonElement>()}
    icon={<svg aria-hidden="true" />}
  />
)
export const select = (
  <Select.Root defaultValue="siroco">
    <Select.Trigger size="xs" aria-label="서버">
      <Select.Value />
    </Select.Trigger>
    <Select.Popup aria-label="서버">
      <Select.Item value="siroco">
        <Select.ItemText>시로코</Select.ItemText>
      </Select.Item>
    </Select.Popup>
  </Select.Root>
)
export const statusChip = (
  <StatusChip tone="success" role="status">
    연결됨
  </StatusChip>
)

export function ClearCounts() {
  const table = useDataTable({
    data: [{ job: '뮤즈', clears: 128 }],
    getRowId: (row) => row.job,
    columns: [
      {
        id: 'job',
        header: <th scope="col">전직</th>,
        cell: (row) => <th scope="row">{row.job}</th>
      },
      {
        id: 'clears',
        header: <th scope="col">클리어</th>,
        cell: (row) => <td>{row.clears}</td>
      }
    ]
  })

  return <DataTable table={table} aria-label="전직별 클리어" fixed empty={<p>없음</p>} />
}

// @ts-expect-error 공개 Button은 화면별 className override를 허용하지 않는다.
export const unsupportedAppearance = <Button className="override" />
export const unsupportedTableClassName = (
  // @ts-expect-error 공개 DataTable은 화면별 className override를 허용하지 않는다.
  <DataTable table={{} as DataTableResult<unknown>} className="override" />
)
export const unsupportedTableStyle = (
  // @ts-expect-error 공개 DataTable은 화면별 inline style override를 허용하지 않는다.
  <DataTable table={{} as DataTableResult<unknown>} style={{ minWidth: 120 }} />
)
// @ts-expect-error 내부 source는 package export가 아니다.
export type InternalSourceEntry = typeof import('@dfragon/ui/src/button')
