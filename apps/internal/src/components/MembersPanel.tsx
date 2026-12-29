import { formatNumber } from '@dfragon/lib/number-format'
import { DataTable, Pagination, TableScroll, type TableColumn, useDataTable } from '@dfragon/ui'
import { useState } from 'react'
import type { MemberList } from '#ops-api/ops-schemas'
import { EMPTY_VALUE, formatDate } from '#ops-app/format'
import { useMembers } from '#ops-app/ops-queries'
import { panelClasses } from './panel-classes'

const PAGE_SIZE = 50

type Member = MemberList['members'][number]

const columns: TableColumn<Member>[] = [
  {
    id: 'id',
    header: <th className="table-num">회원 번호</th>,
    cell: ({ id }) => <td className="table-num whitespace-nowrap">{id}</td>
  },
  {
    id: 'displayName',
    header: <th className="min-w-[10rem]">Discord 표시 이름</th>,
    cell: ({ displayName }) => <td className="wrap-anywhere">{displayName}</td>
  },
  {
    id: 'username',
    header: <th className="min-w-[8rem]">사용자명</th>,
    cell: ({ username }) => <td className="wrap-anywhere">{username}</td>
  },
  {
    id: 'adventureCount',
    header: <th className="table-num">연동 모험단 수</th>,
    cell: ({ adventureCount }) => <td className="table-num">{formatNumber(adventureCount)}</td>
  },
  {
    id: 'adventureNames',
    header: <th className="min-w-[8rem]">연동 모험단</th>,
    cell: ({ adventureNames }) => (
      <td className="wrap-anywhere">
        {adventureNames.length === 0 ? EMPTY_VALUE : adventureNames.join(', ')}
      </td>
    )
  },
  {
    id: 'joinedAt',
    header: <th>가입일 (KST)</th>,
    cell: ({ joinedAt }) => (
      <td className="num whitespace-nowrap">
        <time dateTime={joinedAt.toISOString()}>{formatDate(joinedAt)}</time>
      </td>
    )
  }
]

function MemberTable({ members }: { members: Member[] }): React.JSX.Element {
  const table = useDataTable({ data: members, getRowId: ({ id }) => id, columns })

  return (
    <TableScroll
      render={
        <div
          role="region"
          aria-label="가입 회원 표"
          tabIndex={0}
          className="ops-members-table focus-ring-inset"
        />
      }
    >
      <DataTable table={table} wrap aria-label="가입 회원" />
    </TableScroll>
  )
}

export function MembersPanel(): React.JSX.Element {
  const [pagination, setPagination] = useState<{ page: number; total?: number }>({ page: 1 })
  const { page } = pagination
  const { data, fetchStatus, isError, isSuccess } = useMembers(page)
  const refreshedTotal = isSuccess && fetchStatus === 'idle' ? data.total : undefined
  const total = refreshedTotal ?? pagination.total
  const pageCount = total !== undefined ? Math.ceil(total / PAGE_SIZE) : 0

  if (refreshedTotal !== undefined && refreshedTotal !== pagination.total) {
    const lastPage = Math.max(1, pageCount)
    const nextPage = Math.min(page, lastPage)
    setPagination({ page: nextPage, total: refreshedTotal })
  }

  function changePage(nextPage: number): void {
    setPagination({ page: nextPage, total })
  }

  function content(): React.JSX.Element {
    if (isError) {
      return (
        <p role="alert" className="state state-error">
          가입 회원 목록을 읽지 못했습니다.
        </p>
      )
    }

    if (data === undefined || (data.members.length === 0 && fetchStatus !== 'idle')) {
      return (
        <div role="status" aria-label="가입 회원 목록 읽는 중" className="state state-pending">
          <span aria-hidden="true" className="loading-line">
            <span />
          </span>
        </div>
      )
    }

    if (data.members.length === 0) {
      return <p className="state">가입 회원이 없습니다.</p>
    }

    return <MemberTable members={data.members} />
  }

  return (
    <section aria-label="가입 회원" className={panelClasses.box}>
      <div className="section-title">
        <h1>가입 회원</h1>
        {total !== undefined && (
          <span className="section-title-count">총 {formatNumber(total)}명</span>
        )}
      </div>
      {content()}
      {pageCount > 1 && (
        <Pagination
          page={page}
          pageCount={pageCount}
          onPageChange={changePage}
          aria-label="가입 회원 페이지"
        />
      )}
    </section>
  )
}
