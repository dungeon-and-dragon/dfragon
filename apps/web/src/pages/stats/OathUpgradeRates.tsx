import { SplitBar } from '#shared/ui/chart/SplitBar'
import { formatHeadcount } from './item-stats-bars'
import type { OathUpgradeGroup } from './oath-upgrade-bars'

const ROW = 'box-border flex items-center gap-3 border-b border-line px-4 py-2'

function Legend({ group }: { group: OathUpgradeGroup }): React.JSX.Element {
  return (
    <ul
      className={`${ROW} m-0 min-h-[32px] list-none flex-wrap gap-x-4 gap-y-2 text-xs text-fg-muted`}
    >
      {group.legend.map(({ key, name, color }) => (
        <li key={key} className="flex items-center gap-2">
          <i
            aria-hidden="true"
            className="h-2 w-2 shrink-0 rounded-[2px]"
            style={{ backgroundColor: color }}
          />
          {name}
        </li>
      ))}
    </ul>
  )
}

const HEADING = '묵언의 진의'

export function OathUpgradeRates({
  groups
}: {
  groups: readonly OathUpgradeGroup[]
}): React.JSX.Element | null {
  if (groups.length === 0) {
    return null
  }

  return (
    <section aria-label={HEADING}>
      <h2 className="section-title">{HEADING}</h2>
      {groups.map((group) => (
        <div key={group.key}>
          <Legend group={group} />
          <ol className="m-0 list-none p-0">
            {group.steps.map(({ step, name, segments }) => (
              <li key={step} className={`${ROW} min-h-[40px]`}>
                <span className="w-[104px] shrink-0 truncate">{name}</span>
                <div className="min-w-0 grow">
                  <SplitBar label={name} segments={segments} formatValue={formatHeadcount} thin />
                </div>
              </li>
            ))}
          </ol>
        </div>
      ))}
    </section>
  )
}
