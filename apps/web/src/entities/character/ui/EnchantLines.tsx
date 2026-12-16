import type { ReactNode } from 'react'
import type { EnchantOption } from '#entities/character/lib/character-equipment'

type EnchantLinesProps = {
  options: readonly EnchantOption[]
  hideMinorOnMobile?: boolean
  variant?: 'default' | 'simulator'
  empty?: ReactNode
}

function joinLabels(options: readonly EnchantOption[]): string {
  return options.map(({ label }) => label).join(', ')
}

export function EnchantLines({
  options,
  hideMinorOnMobile = false,
  variant = 'default',
  empty = null
}: EnchantLinesProps): ReactNode {
  const important = joinLabels(options.filter(({ emphasized }) => emphasized))
  const minor = joinLabels(options.filter(({ emphasized }) => !emphasized))

  if (important === '' && minor === '') {
    return empty
  }

  const minorTone = variant === 'simulator' ? 'text-xs text-fg-subtle' : 'text-2xs text-fg-muted'
  const minorClasses = `block ${minorTone}${hideMinorOnMobile ? ' max-sm:hidden' : ''}`

  return (
    <>
      {important !== '' && <span className="block text-xs text-game-enchant">{important}</span>}
      {minor !== '' && <span className={minorClasses}>{minor}</span>}
    </>
  )
}
