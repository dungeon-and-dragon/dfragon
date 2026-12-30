import { formatNumber } from '@dfragon/lib/number-format'
import { StateMessage } from '#shared/ui/StateMessage'
import { type RefObject, useRef, useState } from 'react'
import {
  type CharacterDetailView,
  isMaleCrusaderJob,
  type MaleCrusaderRole,
  maleCrusaderRoleOf
} from '#entities/character'
import {
  type SkillStats,
  type SkillStatsJob,
  useSkillStats,
  useStatsSettings
} from '#entities/ranking'
import {
  type LearnedSkillRow,
  learnedSkillRowsOf,
  type SkillStyle,
  type SkillUpgrade,
  type SkillUpgradeBoard,
  type SkillWindow,
  type SkillWindowCatalog,
  showsSkillChain,
  skillChainOf,
  skillUpgradeBoardOf,
  skillUpgradesOf,
  skillWindowOf,
  useSkillWindowCatalog
} from '#entities/catalog'
import {
  type SkillAdoptionSource,
  SkillChainSection,
  SkillUpgradeSections,
  SkillWindowColumns,
  SkillWindowGrid
} from '#widgets/skill-window'
import type { LoadedResult } from '#shared/lib/useLoadedResult'
import type { CharacterTabProps } from './character-tab-props'
import { detailTabClasses as layout } from './detail-tab-classes'
import { downloadSkillWindow } from './skill/download-skill-window'
import { SkillTreeDownloadButton } from './skill/SkillTreeDownloadButton'
import { SkillTreeCode, SkillTreeCopy } from './skill/SkillTreeCode'

const SIDE_GRID = 'grid min-w-0 grid-cols-1 gap-x-4 @min-[1380px]:grid-cols-2'
const LIST = 'm-0 flex list-none flex-col gap-1 p-0'
const LIST_ROW = 'flex items-baseline justify-between gap-2'
const SUBTLE = 'whitespace-nowrap text-fg-subtle'

function isTreeSkill(name: string | null): boolean {
  return name !== '스킬 체인'
}

function LearnedSkillRows({ rows }: { rows: readonly LearnedSkillRow[] }): React.JSX.Element {
  return (
    <div aria-label="배운 스킬" className="flex min-w-0 flex-col gap-4 justify-self-start">
      {rows.map(({ requiredLevel, skills }) => (
        <section key={requiredLevel ?? 'none'} className={layout.section}>
          <h3 className={layout.heading}>
            {requiredLevel !== null ? `${formatNumber(requiredLevel)}레벨` : '습득 레벨 없음'}
          </h3>
          <ul className={LIST}>
            {skills.map((skill, index) => (
              <li key={skill.skillId ?? index} className={LIST_ROW}>
                <span>{skill.name}</span>
                {skill.level !== null && (
                  <span
                    className={`${SUBTLE} num select-none`}
                  >{`Lv ${formatNumber(skill.level)}`}</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

function SkillUpgrades({
  label,
  upgrades
}: {
  label: string
  upgrades: readonly SkillUpgrade[]
}): React.JSX.Element | null {
  if (upgrades.length === 0) {
    return null
  }

  return (
    <section aria-label={label} className={layout.section}>
      <h3 className={layout.heading}>{label}</h3>
      <ul className={LIST}>
        {upgrades.map((upgrade, index) => (
          <li key={upgrade.skillId ?? index} className={LIST_ROW}>
            <span>{upgrade.name ?? upgrade.skillId}</span>
            <span className={`${SUBTLE} num`}>
              {upgrade.type !== null ? formatNumber(upgrade.type) : null}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function loadedCatalog(
  catalog: LoadedResult<SkillWindowCatalog | null>
): SkillWindowCatalog | null {
  if (catalog.status !== 'success') {
    return null
  }

  return catalog.value
}

function skillStatsJobOf({ character, card }: CharacterDetailView): SkillStatsJob | null {
  const { jobId, jobGrowId } = character

  if (jobId === null || jobGrowId === null) {
    return null
  }

  const role = isMaleCrusaderJob({ jobId, jobGrowId })
    ? maleCrusaderRoleOf(character, card?.role ?? null)
    : null

  return { jobId, jobGrowId, role }
}

function SkillSideColumn({
  detail,
  hash,
  style,
  catalog,
  board,
  source,
  upgradesRef
}: CharacterTabProps & {
  hash: string | null
  style: SkillStyle
  catalog: SkillWindowCatalog | null
  board: SkillUpgradeBoard | null
  source: SkillAdoptionSource | null
  upgradesRef: RefObject<HTMLDivElement | null>
}): React.JSX.Element {
  const code = hash !== null ? <SkillTreeCode hash={hash} /> : null
  const chain = showsSkillChain(detail.character.jobName) ? (
    <SkillChainSection chain={skillChainOf(catalog, detail.character, style)} />
  ) : null

  return (
    <>
      {code !== null && chain !== null ? (
        <div className={SIDE_GRID}>
          {code}
          {chain}
        </div>
      ) : (
        (code ?? chain)
      )}
      {board !== null && source !== null ? (
        <div ref={upgradesRef} className={SIDE_GRID}>
          <SkillUpgradeSections board={board} source={source} />
        </div>
      ) : (
        <div className={`${SIDE_GRID} gap-y-6 p-4`}>
          <SkillUpgrades label="스킬 개화" upgrades={skillUpgradesOf(style, 'evolution')} />
          <SkillUpgrades label="스킬 강화" upgrades={skillUpgradesOf(style, 'enhancement')} />
        </div>
      )}
    </>
  )
}

type DownloadPosition = 'top' | 'belowTree'

function useSkillWindowDownload() {
  const treeRef = useRef<HTMLDivElement>(null)
  const upgradesRef = useRef<HTMLDivElement>(null)
  const pending = useRef(false)
  const [downloading, setDownloading] = useState(false)
  const [failedAt, setFailedAt] = useState<DownloadPosition | null>(null)

  async function download(position: DownloadPosition): Promise<void> {
    if (pending.current) {
      return
    }
    pending.current = true
    setDownloading(true)
    setFailedAt(null)
    try {
      const tree = treeRef.current?.querySelector<HTMLElement>('[role="group"]')
      if (tree == null) {
        throw new Error('Could not find the skill window')
      }
      await downloadSkillWindow(tree, upgradesRef.current)
    } catch {
      setFailedAt(position)
    } finally {
      pending.current = false
      setDownloading(false)
    }
  }

  function buttonProps(position: DownloadPosition) {
    return { downloading, failed: failedAt === position, onDownload: () => download(position) }
  }

  return { treeRef, upgradesRef, buttonProps }
}

type SkillColumnsProps = CharacterTabProps & {
  style: SkillStyle
  catalog: SkillWindowCatalog | null
  skillWindow: SkillWindow | null
}

function SkillColumns({
  detail,
  style,
  catalog,
  skillWindow,
  stats,
  minSample,
  role
}: SkillColumnsProps & {
  stats: SkillStats | null
  minSample?: number
  role: MaleCrusaderRole | null
}): React.JSX.Element {
  const [now] = useState(Date.now)
  const { treeRef, upgradesRef, buttonProps } = useSkillWindowDownload()
  const hash = detail.skillStyle?.hash ?? null
  const source =
    catalog !== null
      ? { stats, minSample, role, marks: catalog.marks, now, pointsOwnLevel: true }
      : null
  const board = catalog !== null ? skillUpgradeBoardOf(catalog, detail.character, style) : null

  const canDownload = skillWindow !== null && source !== null

  return (
    <SkillWindowColumns
      top={
        (hash !== null || canDownload) && (
          <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3 @min-[62rem]:hidden">
            {hash !== null && <SkillTreeCopy hash={hash} top />}
            {canDownload && <SkillTreeDownloadButton {...buttonProps('top')} />}
          </div>
        )
      }
      main={
        canDownload ? (
          <>
            <div ref={treeRef} className="contents">
              <SkillWindowGrid skillWindow={skillWindow} source={source} framed={false} />
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2 @max-[62rem]:hidden">
              <SkillTreeDownloadButton {...buttonProps('belowTree')} />
            </div>
          </>
        ) : (
          <LearnedSkillRows
            rows={learnedSkillRowsOf(
              [...style.active, ...style.passive].filter(({ name }) => isTreeSkill(name))
            )}
          />
        )
      }
      side={
        <SkillSideColumn
          detail={detail}
          hash={hash}
          style={style}
          catalog={catalog}
          board={board}
          source={source}
          upgradesRef={upgradesRef}
        />
      }
      sideWidth="character"
    />
  )
}

function SkillColumnsWithStats({
  job,
  ...props
}: SkillColumnsProps & { job: SkillStatsJob }): React.JSX.Element {
  const stats = useSkillStats(job)
  const { minSample } = useStatsSettings()

  return (
    <SkillColumns
      {...props}
      stats={stats.status === 'success' ? stats.value : null}
      minSample={minSample}
      role={job.role}
    />
  )
}

export function SkillTab({ detail }: CharacterTabProps): React.JSX.Element | null {
  const catalog = useSkillWindowCatalog(detail.character.jobName)
  const style = detail.skillStyle?.style
  if (style == null) {
    return null
  }

  if (catalog.status === 'loading') {
    return <StateMessage kind="pending">스킬 창을 받는 중입니다.</StateMessage>
  }

  const loaded = loadedCatalog(catalog)
  const skillWindow =
    loaded !== null ? skillWindowOf(loaded, detail.character, style, isTreeSkill) : null
  const job = skillWindow !== null ? skillStatsJobOf(detail) : null

  if (job === null) {
    return (
      <SkillColumns
        detail={detail}
        style={style}
        catalog={loaded}
        skillWindow={skillWindow}
        stats={null}
        role={null}
      />
    )
  }

  return (
    <SkillColumnsWithStats
      detail={detail}
      style={style}
      catalog={loaded}
      skillWindow={skillWindow}
      job={job}
    />
  )
}
