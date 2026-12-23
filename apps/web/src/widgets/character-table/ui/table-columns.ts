import type { TableColumnPinning } from '@dfragon/ui'

// 순위는 여섯 자리(123456), 명성과 점수는 일곱 자리(1,999,999)까지 표시한다.
export const RANK_COLUMN = 'w-[76px]'
export const FAME_COLUMN = 'w-[96px]'
export const SCORE_COLUMN = 'w-[136px]'

export type CharacterTableColumnLayout = {
  columnVisibility: Record<string, boolean>
  columnOrder: string[]
  columnSizing: Record<string, number>
  columnPinning: Required<TableColumnPinning>
}

export const RANKING_COLUMN_ORDER: readonly string[] = [
  'character',
  'detail',
  'fame',
  'score',
  'adventure'
]

export function defaultCharacterColumnLayout(
  defaultOrder: readonly string[] = RANKING_COLUMN_ORDER,
  pinLeft: readonly string[] = ['character']
): CharacterTableColumnLayout {
  return {
    columnVisibility: {},
    columnOrder: [...defaultOrder],
    columnSizing: {},
    columnPinning: { left: [...pinLeft], right: [] }
  }
}

export function hasCharacterColumnLayoutChanges(
  layout: CharacterTableColumnLayout,
  defaultOrder: readonly string[] = RANKING_COLUMN_ORDER,
  defaultPinLeft: readonly string[] = ['character']
): boolean {
  const hasHidden = Object.values(layout.columnVisibility).some((visible) => !visible)
  const hasMoved = layout.columnOrder.some((id, index) => id !== defaultOrder[index])
  const hasResized = Object.keys(layout.columnSizing).length > 0
  const hasPinChange =
    layout.columnPinning.left.length !== defaultPinLeft.length ||
    layout.columnPinning.left.some((id, index) => id !== defaultPinLeft[index]) ||
    layout.columnPinning.right.length > 0

  return hasHidden || hasMoved || hasResized || hasPinChange
}
