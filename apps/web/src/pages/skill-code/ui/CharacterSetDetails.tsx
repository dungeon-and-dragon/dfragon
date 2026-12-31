import { Popover } from '@dfragon/ui'
import { useOathCatalog } from '#entities/catalog'
import type { CharacterSets } from '#pages/skill-code/api/skill-code'
import { MISSING_VALUE } from '#shared/lib/missing-value'

export function CharacterSetDetails({ equipment, oath }: CharacterSets): React.JSX.Element {
  const catalog = useOathCatalog()
  const sets = catalog.status === 'success' ? catalog.value?.sets : undefined

  return (
    <span className="flex shrink-0 items-center">
      {equipment && (
        <SetPopover
          label="장비"
          name={equipment.name}
          icon={sets?.find((set) => set.setId === equipment.id)?.icon}
        />
      )}
      {oath && (
        <SetPopover
          label="서약"
          name={oath.name}
          icon={sets?.find((set) => set.setId === oath.id)?.icon}
        />
      )}
    </span>
  )
}

function SetPopover({
  label,
  name,
  icon
}: {
  label: string
  name: string | null
  icon: string | null | undefined
}): React.JSX.Element {
  return (
    <Popover.Root>
      <Popover.Trigger
        aria-label={`${label} 세트`}
        className="pointer-events-auto inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-control transition-colors focus-ring-inset hover:bg-inset data-[popup-open]:bg-inset"
      >
        {icon ? (
          <img
            src={icon}
            alt=""
            className="size-icon-md rounded-icon [image-rendering:pixelated]"
          />
        ) : (
          <span className="size-icon-md rounded-icon bg-inset" />
        )}
      </Popover.Trigger>
      <Popover.Popup
        initialFocus={false}
        render={<div className="max-w-[var(--available-width)] wrap-anywhere px-3 py-2" />}
      >
        <Popover.Title>
          {label} {name ?? MISSING_VALUE}
        </Popover.Title>
      </Popover.Popup>
    </Popover.Root>
  )
}
