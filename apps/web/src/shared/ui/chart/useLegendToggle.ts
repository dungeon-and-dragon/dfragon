import { useState } from 'react'
import type { LegendToggle } from './ChartLegend'

// requiredKeys 가운데 켜진 계열이 하나는 남도록 마지막 하나는 끄지 않는다. 그 밖의 계열(막대 위의 선)은 따로 켜고 끈다.
export function useLegendToggle(
  requiredKeys: readonly string[],
  initialHiddenKeys: readonly string[] = []
): LegendToggle {
  const [hiddenKeys, setHiddenKeys] = useState<ReadonlySet<string>>(
    () => new Set(initialHiddenKeys)
  )

  function onToggle(key: string): void {
    setHiddenKeys((current) => {
      const next = new Set(current)
      const shownRequired = requiredKeys.filter((required) => !current.has(required))
      const lastRequired = shownRequired.length <= 1 && shownRequired.includes(key)

      if (next.has(key)) {
        next.delete(key)
      } else if (!lastRequired) {
        next.add(key)
      }

      return next
    })
  }

  return { hiddenKeys, onToggle }
}
