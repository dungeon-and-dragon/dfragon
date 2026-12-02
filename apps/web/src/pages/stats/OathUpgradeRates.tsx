import { ChartLegend } from '#shared/ui/chart/ChartLegend'
import { SplitBar } from '#shared/ui/chart/SplitBar'
import { useLegendToggle } from '#shared/ui/chart/useLegendToggle'
import { formatHeadcount } from './item-stats-bars'
import type { OathUpgradeGroup } from './oath-upgrade-bars'

const ROW = 'box-border flex items-center gap-3 border-b border-line px-4 py-2'
const HEADING = '묵언의 진의'

function OathUpgradeGroupRows({ group }: { group: OathUpgradeGroup }): React.JSX.Element {
  const toggle = useLegendToggle(group.legend.map(({ key }) => key))

  return (
    <div>
      <div className={`${ROW} min-h-[32px]`}>
        <ChartLegend items={group.legend} below toggle={toggle} />
      </div>
      <ol className="m-0 list-none p-0">
        {group.steps.map(({ step, name, segments }) => {
          const shown = segments.filter(({ key }) => !toggle.hiddenKeys.has(key))

          return (
            <li key={step} className={`${ROW} min-h-[40px]`}>
              <span className="w-[104px] shrink-0 truncate">{name}</span>
              <div className="min-w-0 grow">
                <SplitBar label={name} segments={shown} formatValue={formatHeadcount} thin />
              </div>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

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
        <OathUpgradeGroupRows key={group.key} group={group} />
      ))}
    </section>
  )
}
