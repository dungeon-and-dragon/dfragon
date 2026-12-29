import { formatNumber } from '@dfragon/lib/number-format'
import { Tooltip, TableScroll, useDataTable } from '@dfragon/ui'
import type { Job } from '#ops-api/ops-schemas'
import {
  EMPTY_VALUE,
  formatDateMinute,
  formatDateSecond,
  formatDuration,
  runDuration
} from '#ops-app/format'
import { panelClasses, textClasses } from './panel-classes'
import { PauseSwitch } from './PauseSwitch'
import { RunJobButton } from './RunJobButton'
import { RunProgress } from './RunProgress'
import { PausedTag, RunStatusTag } from './RunStatusTag'
import { ScheduleText } from './ScheduleText'

const NAME = 'text-left text-sm font-semibold text-fg focus-ring'
const COLUMN_COUNT = 8
const NO_NEOPLE_GROUP = 'Neople 안 부름'

type JobTableRow = ReturnType<typeof useDataTable<Job>>['rows'][number]

type JobGroup = {
  label: string
  endpoints: string[]
  rows: JobTableRow[]
}

function groupByNeopleApi(rows: readonly JobTableRow[]): JobGroup[] {
  const groups = new Map<string, JobGroup>()
  const idle: JobTableRow[] = []

  for (const row of rows) {
    const { neopleApi } = row.original

    if (neopleApi === null) {
      idle.push(row)
      continue
    }

    const { group, endpoints } = neopleApi
    const current = groups.get(group) ?? { label: group, endpoints: [], rows: [] }
    current.endpoints = [...new Set([...current.endpoints, ...endpoints])]
    current.rows.push(row)
    groups.set(group, current)
  }

  const sorted = [...groups.values()].sort((left, right) =>
    left.label.localeCompare(right.label, 'ko')
  )

  if (idle.length > 0) {
    sorted.push({ label: NO_NEOPLE_GROUP, endpoints: [], rows: idle })
  }

  return sorted
}

function GroupHeader({ group }: { group: JobGroup }): React.JSX.Element {
  return (
    <tr className="bg-surface">
      <th scope="colgroup" colSpan={COLUMN_COUNT} className="whitespace-normal">
        <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-xs font-semibold text-fg-muted">{group.label}</span>
          {group.endpoints.map((endpoint) => (
            <code key={endpoint} className="text-xs text-fg-subtle">
              {endpoint}
            </code>
          ))}
        </span>
      </th>
    </tr>
  )
}

type JobTableProps = {
  jobs: readonly Job[]
  now: Date
}

function NextRun({ job }: { job: Job }): React.JSX.Element {
  if (job.paused) {
    return <PausedTag />
  }

  if (job.nextRunAt === null) {
    return <span className={textClasses.subtle}>{EMPTY_VALUE}</span>
  }

  return <span className="num">{formatDateMinute(job.nextRunAt)}</span>
}

function JobName({ job }: { job: Job }): React.JSX.Element {
  const hasDescription = job.description !== ''

  return (
    <Tooltip.Root disabled={!hasDescription}>
      <Tooltip.Trigger
        render={
          <span className={textClasses.twoLine}>
            <span tabIndex={hasDescription ? 0 : undefined} className={NAME}>
              {job.displayName}
            </span>
            <small className={textClasses.small}>{job.name}</small>
          </span>
        }
      />
      <Tooltip.Popup align="start">{job.description}</Tooltip.Popup>
    </Tooltip.Root>
  )
}

export function JobTable({ jobs, now }: JobTableProps): React.JSX.Element {
  const table = useDataTable({
    data: jobs,
    getRowId: (job) => job.name,
    columns: [
      {
        id: 'name',
        header: <th>이름</th>,
        cell: (job) => (
          <td>
            <JobName job={job} />
          </td>
        )
      },
      {
        id: 'schedule',
        header: <th>스케줄</th>,
        cell: ({ schedule }) => (
          <td>
            <ScheduleText schedule={schedule} stacked />
          </td>
        )
      },
      {
        id: 'nextRun',
        header: <th>다음 실행</th>,
        cell: (job) => (
          <td>
            <NextRun job={job} />
          </td>
        )
      },
      {
        id: 'activeRun',
        header: <th>진행</th>,
        cell: ({ activeRun }) => (
          <td>
            {activeRun !== null && (
              <span className={textClasses.inline}>
                <RunStatusTag status={activeRun.status} />
                {activeRun.progress !== null && <RunProgress progress={activeRun.progress} />}
              </span>
            )}
          </td>
        )
      },
      {
        id: 'lastRun',
        header: <th>마지막 실행</th>,
        cell: ({ lastFinishedRun }) => (
          <td>
            {lastFinishedRun?.finishedAt != null && (
              <span className={textClasses.inline}>
                <RunStatusTag status={lastFinishedRun.status} />
                <span className={`${textClasses.muted} num`}>
                  {formatDateSecond(lastFinishedRun.finishedAt)}
                </span>
              </span>
            )}
          </td>
        )
      },
      {
        id: 'duration',
        header: <th className="table-num">걸린 시간</th>,
        cell: ({ lastFinishedRun }) => {
          const duration = lastFinishedRun !== null ? runDuration(lastFinishedRun, now) : undefined

          return <td className="table-num">{duration !== undefined && formatDuration(duration)}</td>
        }
      },
      {
        id: 'paused',
        header: <th>정기 실행</th>,
        cell: (job) => (
          <td>
            {job.schedule !== null ? (
              <PauseSwitch job={job} />
            ) : (
              <span className={textClasses.subtle}>{EMPTY_VALUE}</span>
            )}
          </td>
        )
      },
      {
        id: 'run',
        header: <th className="table-num" />,
        cell: (job) => (
          <td className="text-right">
            <RunJobButton job={job} variant="secondary" />
          </td>
        )
      }
    ]
  })

  return (
    <section aria-label="job" className={panelClasses.box}>
      <h2 className="section-title">
        Job
        {jobs.length > 0 && (
          <span className="section-title-count">{formatNumber(jobs.length)}</span>
        )}
      </h2>
      {jobs.length > 0 ? (
        <TableScroll>
          <table className="table">
            <thead>{table.header}</thead>
            {groupByNeopleApi(table.rows).map((group) => (
              <tbody key={group.label}>
                <GroupHeader group={group} />
                {group.rows.map((row) => (
                  <tr key={row.id}>{row.cells}</tr>
                ))}
              </tbody>
            ))}
          </table>
        </TableScroll>
      ) : (
        <p className="state">등록된 job이 없습니다.</p>
      )}
    </section>
  )
}
