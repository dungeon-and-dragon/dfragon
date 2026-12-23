import { Button, DataTable, useDataTable } from '@dfragon/ui'
import { formatDateSecond } from '#ops-app/format'
import { useIncludeLabCandidate, useLabCandidateExclusions } from '#ops-app/ops-queries'
import { panelClasses } from './panel-classes'

function IncludeButton({
  itemName,
  locked,
  onInclude
}: {
  itemName: string
  locked: boolean
  onInclude: (itemName: string) => void
}): React.JSX.Element {
  function handleClick(): void {
    onInclude(itemName)
  }

  return (
    <Button size="sm" disabled={locked} aria-label={`${itemName} 해제`} onClick={handleClick}>
      해제
    </Button>
  )
}

export function LabCandidateExclusionPanel(): React.JSX.Element {
  const exclusions = useLabCandidateExclusions()
  const include = useIncludeLabCandidate()

  function handleInclude(itemName: string): void {
    include.mutate(itemName)
  }

  const table = useDataTable({
    data: exclusions.data?.exclusions ?? [],
    getRowId: (exclusion) => exclusion.itemName,
    columns: [
      {
        id: 'name',
        header: <th scope="col">이름</th>,
        cell: ({ itemName }) => <td className="font-semibold">{itemName}</td>
      },
      {
        id: 'excludedAt',
        header: <th scope="col">제외 시각</th>,
        cell: ({ excludedAt }) => (
          <td className="num text-fg-muted">{formatDateSecond(excludedAt)}</td>
        )
      },
      {
        id: 'include',
        header: <th scope="col" className="table-num" />,
        cell: ({ itemName }) => (
          <td className="table-num">
            <IncludeButton
              itemName={itemName}
              locked={include.isPending}
              onInclude={handleInclude}
            />
          </td>
        )
      }
    ]
  })

  function body(): React.JSX.Element {
    if (exclusions.isError) {
      return (
        <p role="alert" className="state state-error">
          제외한 후보를 읽지 못했습니다.
        </p>
      )
    }

    if (exclusions.data === undefined) {
      return (
        <div role="status" className="state state-pending">
          <span aria-hidden="true" className="loading-line">
            <span />
          </span>
        </div>
      )
    }

    if (exclusions.data.exclusions.length === 0) {
      return <p className="state">제외한 후보가 없습니다.</p>
    }

    return <DataTable table={table} />
  }

  return (
    <section aria-label="제외한 후보" className={panelClasses.box}>
      <h2 className="section-title">제외한 후보</h2>
      {include.isError && (
        <p role="alert" className="state state-error">
          해제하지 못했습니다.
        </p>
      )}
      {body()}
    </section>
  )
}
