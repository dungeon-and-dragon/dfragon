import { RANKING_JOBS, type RankingGrow, type RankingJob } from '@dfragon/lib/ranking-jobs'
import { Select, Switch } from '@dfragon/ui'
import { useState } from 'react'
import type { PatchSkillQuery } from '#ops-api/ops-client'
import type { PatchSkill } from '#ops-api/ops-schemas'
import { formatCount } from '#ops-app/format'
import { usePatchSkills, useSetPatchSkillVisibility } from '#ops-app/ops-queries'
import { panelClasses } from './panel-classes'

const ROLE_LABELS = { dealer: '딜러', buffer: '버퍼' } as const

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
  return `${rate.toFixed(1)}%`
}

function formatChange(before: number, after: number): string {
  const tenths = Math.round(after * 10) - Math.round(before * 10)
  const points = (tenths / 10).toFixed(1)

  if (tenths > 0) {
    return `+${points}%p`
  }

  return `${points}%p`
}

function PatchSkillRow({
  skill,
  locked,
  onShownChange
}: {
  skill: PatchSkill
  locked: boolean
  onShownChange: (skillName: string, shown: boolean) => void
}): React.JSX.Element {
  const { name, before, after, defaultShown, shown } = skill
  const changed = shown !== defaultShown

  function handleCheckedChange(checked: boolean): void {
    onShownChange(name, checked)
  }

  return (
    <tr>
      <td className="font-semibold">{name}</td>
      <td className="table-num">{formatRate(before)}</td>
      <td className="table-num">{formatRate(after)}</td>
      <td className="table-num">{formatChange(before, after)}</td>
      <td className={changed ? 'font-semibold text-fg-warning' : 'text-fg-muted'}>
        {defaultShown ? '보임' : '숨김'}
      </td>
      <td>
        <Switch
          checked={shown}
          disabled={locked}
          onCheckedChange={handleCheckedChange}
          aria-label={`${name} 노출`}
        />
      </td>
    </tr>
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
  const setVisibility = useSetPatchSkillVisibility()

  function handleJobChange(next: RankingJob): void {
    setJob(next)
    setGrow(firstGrowOf(next))
  }

  function handleShownChange(skillName: string, shown: boolean): void {
    const { jobId, jobGrowId } = query
    setVisibility.mutate({ jobId, jobGrowId, skillName, shown })
  }

  function body(): React.JSX.Element {
    if (skills.isError) {
      return (
        <p role="alert" className="state state-error">
          패치 스킬 채택률을 읽지 못했습니다.
        </p>
      )
    }

    if (skills.data === undefined) {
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

    return (
      <div className="table-scroll">
        <table className="table">
          <thead>
            <tr>
              <th scope="col">스킬</th>
              <th scope="col" className="table-num">
                패치 전
              </th>
              <th scope="col" className="table-num">
                패치 후
              </th>
              <th scope="col" className="table-num">
                증감
              </th>
              <th scope="col">기본</th>
              <th scope="col">노출</th>
            </tr>
          </thead>
          <tbody>
            {skills.data.skills.map((skill) => (
              <PatchSkillRow
                key={skill.name}
                skill={skill}
                locked={setVisibility.isPending}
                onShownChange={handleShownChange}
              />
            ))}
          </tbody>
        </table>
      </div>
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
            표본 패치 전 <b className="num">{formatCount(skills.data.sampleSizes.before)}</b>명,
            패치 후 <b className="num">{formatCount(skills.data.sampleSizes.after)}</b>명
          </span>
        )}
      </div>
      {setVisibility.isError && (
        <p role="alert" className="state state-error">
          노출을 바꾸지 못했습니다.
        </p>
      )}
      {body()}
    </section>
  )
}
