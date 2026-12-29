import { formatNumber } from '@dfragon/lib/number-format'
import { Button } from './button'
import { ChevronLeftIcon, ChevronRightIcon } from './icons'

const VISIBLE_PAGES = 5

export type PaginationProps = {
  page: number
  pageCount: number
  onPageChange: (page: number) => void
  disabled?: boolean
  'aria-label'?: string
}

export function Pagination({
  page,
  pageCount,
  onPageChange,
  disabled = false,
  'aria-label': label = '페이지'
}: PaginationProps): React.JSX.Element {
  const safePageCount = normalizePageCount(pageCount)
  const currentPage = clampPage(page, safePageCount)
  const canGoPrevious = !disabled && safePageCount > 0 && currentPage > 1
  const canGoNext = !disabled && safePageCount > 0 && currentPage < safePageCount

  function showPrevious(): void {
    if (!canGoPrevious) {
      return
    }

    onPageChange(currentPage - 1)
  }

  function showNext(): void {
    if (!canGoNext) {
      return
    }

    onPageChange(currentPage + 1)
  }

  function showClickedPage(event: React.MouseEvent<HTMLButtonElement>): void {
    if (disabled || safePageCount === 0) {
      return
    }

    const next = Number(event.currentTarget.value)

    if (!Number.isInteger(next) || next < 1 || next > safePageCount || next === currentPage) {
      return
    }

    onPageChange(next)
  }

  return (
    <nav aria-label={label} className="pagination">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={!canGoPrevious}
        onClick={showPrevious}
      >
        <ChevronLeftIcon className="size-icon-sm" />
        <span className="pagination-label">이전</span>
      </Button>
      {visiblePages(currentPage, safePageCount).map((number) =>
        number === currentPage ? (
          <span key={number} aria-current="page" className="pagination-page num">
            {formatNumber(number)}
          </span>
        ) : (
          <button
            key={number}
            type="button"
            className="pagination-page num"
            value={number}
            disabled={disabled}
            onClick={showClickedPage}
          >
            {formatNumber(number)}
          </button>
        )
      )}
      <Button type="button" variant="ghost" size="sm" disabled={!canGoNext} onClick={showNext}>
        <span className="pagination-label">다음</span>
        <ChevronRightIcon className="size-icon-sm" />
      </Button>
    </nav>
  )
}

function normalizePageCount(pageCount: number): number {
  if (!Number.isFinite(pageCount)) {
    return 0
  }

  return Math.max(0, Math.floor(pageCount))
}

function clampPage(page: number, pageCount: number): number {
  if (pageCount === 0) {
    return 0
  }

  const normalized = Number.isFinite(page) ? Math.floor(page) : 1

  return Math.min(Math.max(1, normalized), pageCount)
}

function visiblePages(page: number, pageCount: number): number[] {
  if (pageCount === 0) {
    return []
  }

  const safePage = clampPage(page, pageCount)
  const count = Math.min(VISIBLE_PAGES, pageCount)
  const centeredFirst = Math.max(safePage - Math.floor(VISIBLE_PAGES / 2), 1)
  const first = Math.min(centeredFirst, pageCount - count + 1)

  return Array.from({ length: count }, (_, index) => first + index)
}
