import { formatNumber } from '@dfragon/lib/number-format'
import { RANKING_JOBS, type RankingGrow, type RankingJob } from '@dfragon/lib/ranking-jobs'
import {
  Button,
  DataTable,
  NumericInput,
  Select,
  Switch,
  TableScroll,
  useDataTable
} from '@dfragon/ui'
import { type FormEvent, useState } from 'react'
import type { PatchSkillQuery } from '#ops-api/ops-client'
import {
  usePatchSkills,
  useSetPatchSkillLevelCap,
  useSetPatchSkillVisibility,
  useSkillWindow
} from '#ops-app/ops-queries'
import {
  changeTenthsOf,
  comparePatchSkillChanges,
  type PatchSkillRow,
  patchSkillRowsOf,
  type SkillArt,
  skillArtsOf
} from '#ops-app/patch-skill-rows'
import { FIELD_INPUT, panelClasses } from './panel-classes'

const ROLE_LABELS = { dealer: '딜러', buffer: '버퍼' } as const

const SKILL_ICON = 'relative size-game-icon shrink-0 select-none'
const EMPTY_ICON = `${SKILL_ICON} box-border rounded-icon border border-line-strong bg-inset`
// 웹 표와 같이 습득 레벨을 아이콘 왼쪽 위에 바탕색 테두리를 두른 글자로 얹는다.
const REQUIRED_LEVEL =
  'pointer-events-none absolute -top-1 -left-1 z-raised num whitespace-nowrap text-2xs font-semibold leading-none text-fg [-webkit-text-stroke:3px_var(--color-canvas)] [paint-order:stroke_fill]'
const NO_SKILL_ARTS: ReadonlyMap<string, SkillArt> = new Map()

const JOB_ITEMS = RANKING_JOBS.map(({ jobId, name }) => ({ value: jobId, label: name }))

function growKeyOf({ jobGrowId, role }: RankingGrow): string {
  if (role === undefined) {
    return jobGrowId
  }

  return `${jobGrowId}:${role}`
}

function growLabelOf({ name, role }: RankingGrow): string {
  if (role === undefined) {
    return name
  }

  return `${name}(${ROLE_LABELS[role]})`
}

function firstGrowOf(job: RankingJob): RankingGrow {
  const [grow] = job.grows

  if (grow === undefined) {
    throw new Error(`${job.name}에 전직이 없습니다.`)
  }

  return grow
}

function queryOf(job: RankingJob, grow: RankingGrow): PatchSkillQuery {
  const { jobId } = job
  const { jobGrowId, role } = grow

  if (role === undefined) {
    return { jobId, jobGrowId }
  }

  return { jobId, jobGrowId, role }
}

function formatRate(rate: number): string {
  return `${formatNumber(rate, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
}

function formatChange(before: number, after: number): string {
  const tenths = changeTenthsOf({ before, after })
  const points = formatNumber(tenths / 10, { minimumFractionDigits: 1, maximumFractionDigits: 1 })

  if (tenths > 0) {
    return `+${points}%p`
  }

  return `${points}%p`
}

function SkillIcon({ name, art }: { name: string; art: SkillArt | null }): React.JSX.Element {
  if (art === null) {
    return <span aria-hidden="true" className={EMPTY_ICON} />
  }

  const { icon, requiredLevel } = art

  return (
    <span className={SKILL_ICON}>
      <span
        role="img"
        aria-label={name}
        className="block size-game-icon rounded-icon bg-no-repeat"
        style={{
          backgroundImage: `url("${icon.sprite}")`,
          backgroundPosition: `${-icon.x}px ${-icon.y}px`
        }}
      />
      {requiredLevel !== null && (
        <span className={REQUIRED_LEVEL}>{formatNumber(requiredLevel)}</span>
      )}
    </span>
  )
}

// 빈 칸으로 저장하면 고른 끝 레벨을 지워 스킬의 최대 레벨까지 그린다.
function LevelCapForm({
  name,
  levelCap,
  locked,
  onLevelCapChange
}: {
  name: string
  levelCap: number | null
  locked: boolean
  onLevelCapChange: (skillName: string, maxLevel: number | null) => void
}): React.JSX.Element {
  const [value, setValue] = useState(levelCap !== null ? String(levelCap) : '')

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    const maxLevel = value === '' ? null : Number(value)

    event.preventDefault()
    onLevelCapChange(name, maxLevel)
  }

  return (
    <form onSubmit={handleSubmit} className="m-0 flex items-center gap-2">
      <div className="w-16 shrink-0">
        <NumericInput
          min={1}
          step={1}
          placeholder="최대"
          aria-label={`${name} 차트 끝 레벨`}
          value={value}
          onValueChange={setValue}
          render={<input className={`${FIELD_INPUT} field-box-sm`} />}
        />
      </div>
      <Button type="submit" size="sm" disabled={locked} aria-label={`${name} 차트 끝 레벨 저장`}>
        저장
      </Button>
    </form>
  )
}

function SkillVisibilitySwitch({
  name,
  shown,
  locked,
  onShownChange
}: {
  name: string
  shown: boolean
  locked: boolean
  onShownChange: (skillName: string, shown: boolean) => void
}): React.JSX.Element {
  function handleCheckedChange(checked: boolean): void {
    onShownChange(name, checked)
  }

  return (
    <Switch
      checked={shown}
      disabled={locked}
      onCheckedChange={handleCheckedChange}
      aria-label={`${name} 노출`}
    />
  )
}

function PatchSkillTable({
  label,
  rows,
  rowKeyOf,
  locked,
  onShownChange,
  onLevelCapChange
}: {
  label: string
  rows: readonly PatchSkillRow[]
  rowKeyOf: (skill: PatchSkillRow) => string
  locked: boolean
  onShownChange: (skillName: string, shown: boolean) => void
  onLevelCapChange: (skillName: string, maxLevel: number | null) => void
}): React.JSX.Element {
  const table = useDataTable({
    data: rows,
    getRowId: rowKeyOf,
    sort: { id: 'change', desc: true },
    columns: [
      {
        id: 'skill',
        header: <th scope="col">스킬</th>,
        cell: ({ name, art }) => (
          <td>
            <span className="flex items-center gap-3">
              <SkillIcon name={name} art={art} />
              <span className="font-semibold">{name}</span>
            </span>
          </td>
        )
      },
      {
        id: 'before',
        header: (
          <th scope="col" className="table-num">
            패치 전
          </th>
        ),
        cell: ({ before }) => <td className="table-num">{formatRate(before)}</td>
      },
      {
        id: 'after',
        header: (
          <th scope="col" className="table-num">
            패치 후
          </th>
        ),
        cell: ({ after }) => <td className="table-num">{formatRate(after)}</td>
      },
      {
        id: 'change',
        compare: comparePatchSkillChanges,
        header: (
          <th scope="col" className="table-num">
            증감
          </th>
        ),
        cell: ({ before, after }) => <td className="table-num">{formatChange(before, after)}</td>
      },
      {
        id: 'defaultShown',
        header: <th scope="col">기본</th>,
        cell: ({ shown, defaultShown }) => (
          <td
            className={shown !== defaultShown ? 'font-semibold text-fg-warning' : 'text-fg-muted'}
          >
            {defaultShown ? '보임' : '숨김'}
          </td>
        )
      },
      {
        id: 'shown',
        header: <th scope="col">노출</th>,
        cell: ({ name, shown }) => (
          <td>
            <SkillVisibilitySwitch
              name={name}
              shown={shown}
              locked={locked}
              onShownChange={onShownChange}
            />
          </td>
        )
      },
      {
        id: 'highestLevel',
        header: (
          <th scope="col" className="table-num">
            표본 최고 레벨
          </th>
        ),
        cell: ({ highestLevel }) => <td className="table-num">{formatNumber(highestLevel)}</td>
      },
      {
        id: 'levelCap',
        header: <th scope="col">차트 끝 레벨</th>,
        cell: ({ name, levelCap }) => (
          <td>
            <LevelCapForm
              name={name}
              levelCap={levelCap}
              locked={locked}
              onLevelCapChange={onLevelCapChange}
            />
          </td>
        )
      }
    ]
  })

  return (
    <TableScroll>
      <DataTable table={table} aria-label={label} />
    </TableScroll>
  )
}

function GrowFilters({
  job,
  grow,
  onJobChange,
  onGrowChange
}: {
  job: RankingJob
  grow: RankingGrow
  onJobChange: (job: RankingJob) => void
  onGrowChange: (grow: RankingGrow) => void
}): React.JSX.Element {
  const growItems = job.grows.map((candidate) => {
    const value = growKeyOf(candidate)
    const label = growLabelOf(candidate)

    return { value, label }
  })

  function handleJobChange(value: string | null): void {
    const next = RANKING_JOBS.find((candidate) => candidate.jobId === value)

    if (next !== undefined) {
      onJobChange(next)
    }
  }

  function handleGrowChange(value: string | null): void {
    const next = job.grows.find((candidate) => growKeyOf(candidate) === value)

    if (next !== undefined) {
      onGrowChange(next)
    }
  }

  return (
    <>
      <div className="field">
        <span className="field-label">직업</span>
        <Select.Root value={job.jobId} onValueChange={handleJobChange} items={JOB_ITEMS}>
          <Select.Trigger size="sm" aria-label="직업">
            <Select.Value />
          </Select.Trigger>
          <Select.Popup aria-label="직업">
            {JOB_ITEMS.map((item) => (
              <Select.Item key={item.value} value={item.value}>
                <Select.ItemText>{item.label}</Select.ItemText>
              </Select.Item>
            ))}
          </Select.Popup>
        </Select.Root>
      </div>
      <div className="field">
        <span className="field-label">전직</span>
        <Select.Root value={growKeyOf(grow)} onValueChange={handleGrowChange} items={growItems}>
          <Select.Trigger size="sm" aria-label="전직">
            <Select.Value />
          </Select.Trigger>
          <Select.Popup aria-label="전직">
            {growItems.map((item) => (
              <Select.Item key={item.value} value={item.value}>
                <Select.ItemText>{item.label}</Select.ItemText>
              </Select.Item>
            ))}
          </Select.Popup>
        </Select.Root>
      </div>
    </>
  )
}

function firstJob(): RankingJob {
  const [job] = RANKING_JOBS

  if (job === undefined) {
    throw new Error('랭킹 직업 목록이 비어 있습니다.')
  }

  return job
}

export function PatchSkillPanel(): React.JSX.Element {
  const [job, setJob] = useState(firstJob)
  const [grow, setGrow] = useState(() => firstGrowOf(job))
  const query = queryOf(job, grow)
  const skills = usePatchSkills(query)
  const skillWindow = useSkillWindow(job.name)
  const setVisibility = useSetPatchSkillVisibility()
  const setLevelCap = useSetPatchSkillLevelCap()

  function handleJobChange(next: RankingJob): void {
    setJob(next)
    setGrow(firstGrowOf(next))
  }

  function handleShownChange(skillName: string, shown: boolean): void {
    const { jobId, jobGrowId } = query
    setVisibility.mutate({ jobId, jobGrowId, skillName, shown })
  }

  function handleLevelCapChange(skillName: string, maxLevel: number | null): void {
    const { jobId, jobGrowId } = query
    setLevelCap.mutate({ jobId, jobGrowId, skillName, maxLevel })
  }

  function body(): React.JSX.Element {
    if (skills.isError) {
      return (
        <p role="alert" className="state state-error">
          패치 스킬 채택률을 읽지 못했습니다.
        </p>
      )
    }

    if (skills.data === undefined || skillWindow.isPending) {
      return (
        <div role="status" className="state state-pending">
          <span aria-hidden="true" className="loading-line">
            <span />
          </span>
        </div>
      )
    }

    if (skills.data.skills.length === 0) {
      return <p className="state">채택률을 집계한 스킬이 없습니다.</p>
    }

    const arts = skillWindow.data != null ? skillArtsOf(skillWindow.data, grow.name) : NO_SKILL_ARTS
    const rows = patchSkillRowsOf(skills.data.skills, arts)

    const shownRows = rows.filter(({ shown }) => shown)
    const hiddenRows = rows.filter(({ shown }) => !shown)
    const locked = setVisibility.isPending || setLevelCap.isPending

    function rowKeyOf({ name }: PatchSkillRow): string {
      return `${query.jobId}:${query.jobGrowId}:${name}`
    }

    function table(
      label: string,
      tableRows: readonly PatchSkillRow[],
      emptyText: string
    ): React.JSX.Element {
      if (tableRows.length === 0) {
        return <p className="state">{emptyText}</p>
      }

      return (
        <PatchSkillTable
          label={label}
          rows={tableRows}
          rowKeyOf={rowKeyOf}
          locked={locked}
          onShownChange={handleShownChange}
          onLevelCapChange={handleLevelCapChange}
        />
      )
    }

    return (
      <>
        {table('보이는 스킬', shownRows, '보이는 스킬이 없습니다.')}
        <h3 className="section-title border-t border-line">
          숨긴 스킬
          <span className="section-title-count">{formatNumber(hiddenRows.length)}</span>
        </h3>
        {table('숨긴 스킬', hiddenRows, '숨긴 스킬이 없습니다.')}
      </>
    )
  }

  return (
    <section aria-label="패치 스킬" className={panelClasses.box}>
      <h2 className="section-title">패치 스킬</h2>
      <div className="flex flex-wrap items-end gap-3 border-b border-line px-4 py-3">
        <GrowFilters job={job} grow={grow} onJobChange={handleJobChange} onGrowChange={setGrow} />
        <span className="grow" />
        {skills.data !== undefined && (
          <span className="text-xs text-fg-subtle">
            표본 패치 전 <b className="num">{formatNumber(skills.data.sampleSizes.before)}</b>명,
            패치 후 <b className="num">{formatNumber(skills.data.sampleSizes.after)}</b>명
          </span>
        )}
      </div>
      {setVisibility.isError && (
        <p role="alert" className="state state-error">
          노출을 바꾸지 못했습니다.
        </p>
      )}
      {setLevelCap.isError && (
        <p role="alert" className="state state-error">
          차트 끝 레벨을 바꾸지 못했습니다.
        </p>
      )}
      {skillWindow.isError && (
        <p className="state">스킬 창 데이터를 읽지 못해 아이콘과 습득 레벨 없이 보입니다.</p>
      )}
      {body()}
    </section>
  )
}
