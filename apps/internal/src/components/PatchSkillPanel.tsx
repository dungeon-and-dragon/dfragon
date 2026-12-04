import { RANKING_JOBS, type RankingGrow, type RankingJob } from '@dfragon/lib/ranking-jobs'
import { Select, Switch } from '@dfragon/ui'
import { useState } from 'react'
import type { PatchSkillQuery } from '#ops-api/ops-client'
import { formatCount } from '#ops-app/format'
import { usePatchSkills, useSetPatchSkillVisibility, useSkillWindow } from '#ops-app/ops-queries'
import {
  changeTenthsOf,
  type PatchSkillRow,
  patchSkillRowsOf,
  type SkillArt,
  skillArtsOf
} from '#ops-app/patch-skill-rows'
import { panelClasses } from './panel-classes'

const ROLE_LABELS = { dealer: '딜러', buffer: '버퍼' } as const

const SKILL_ICON = 'relative size-game-icon shrink-0 select-none'
const EMPTY_ICON = `${SKILL_ICON} box-border rounded-control border border-line-strong bg-inset`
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
  return `${rate.toFixed(1)}%`
}

function formatChange(before: number, after: number): string {
  const tenths = changeTenthsOf({ before, after })
  const points = (tenths / 10).toFixed(1)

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
        className="block size-game-icon bg-no-repeat"
        style={{
          backgroundImage: `url("${icon.sprite}")`,
          backgroundPosition: `${-icon.x}px ${-icon.y}px`
        }}
      />
      {requiredLevel !== null && <span className={REQUIRED_LEVEL}>{requiredLevel}</span>}
    </span>
  )
}

function PatchSkillTableRow({
  skill,
  locked,
  onShownChange
}: {
  skill: PatchSkillRow
  locked: boolean
  onShownChange: (skillName: string, shown: boolean) => void
}): React.JSX.Element {
  const { name, art, before, after, defaultShown, shown } = skill
  const changed = shown !== defaultShown

  function handleCheckedChange(checked: boolean): void {
    onShownChange(name, checked)
  }

  return (
    <tr>
      <td>
        <span className="flex items-center gap-3">
          <SkillIcon name={name} art={art} />
          <span className="font-semibold">{name}</span>
        </span>
      </td>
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
  const skillWindow = useSkillWindow(job.name)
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
            {rows.map((skill) => (
              <PatchSkillTableRow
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
      {skillWindow.isError && (
        <p className="state">스킬 창 데이터를 읽지 못해 아이콘과 습득 레벨 없이 보입니다.</p>
      )}
      {body()}
    </section>
  )
}
