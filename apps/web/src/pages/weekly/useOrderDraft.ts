import { type KeyboardEvent, useCallback, useMemo, useState } from 'react'

export function useOrderDraft<T>(
  items: readonly T[],
  keyOf: (item: T) => string,
  disabled: boolean
) {
  const [draft, setDraft] = useState<readonly string[] | null>(null)
  const savedKeys = useMemo(() => items.map(keyOf), [items, keyOf])
  const ordered = useMemo(() => arrange(items, draft, keyOf), [items, draft, keyOf])
  const keys = useMemo(
    () => (ordered === items ? savedKeys : ordered.map(keyOf)),
    [ordered, items, savedKeys, keyOf]
  )
  const changed = keys.some((key, index) => key !== savedKeys[index])

  const move = useCallback(
    (source: string, target: string | number): void => {
      if (disabled) {
        return
      }

      setDraft((current) => {
        const currentKeys = current !== null ? arrange(items, current, keyOf).map(keyOf) : savedKeys
        const from = currentKeys.indexOf(source)
        const to = typeof target === 'number' ? target : currentKeys.indexOf(target)
        if (from < 0 || to < 0 || to >= currentKeys.length || from === to) {
          return current
        }

        const next = [...currentKeys]
        next.splice(from, 1)
        next.splice(to, 0, source)
        const changedOrder = next.some((key, index) => key !== savedKeys[index])

        if (changedOrder) {
          return next
        }

        return null
      })
    },
    [disabled, items, keyOf, savedKeys]
  )

  function reset(): void {
    setDraft(null)
  }

  const hasDraft = draft !== null

  return { ordered, keys, changed, hasDraft, move, reset }
}

function arrange<T>(
  items: readonly T[],
  draft: readonly string[] | null,
  keyOf: (item: T) => string
): readonly T[] {
  if (draft === null) {
    return items
  }
  const remaining = new Map(items.map((item) => [keyOf(item), item]))
  const ordered: T[] = []
  for (const key of draft) {
    const item = remaining.get(key)
    if (item !== undefined) {
      ordered.push(item)
      remaining.delete(key)
    }
  }

  return [...ordered, ...remaining.values()]
}

export type OrderTargets<T = string> = {
  first?: T
  previous?: T
  next?: T
  last?: T
}

export function orderTargets<T>(keys: readonly T[], index: number): OrderTargets<T> {
  const first = index > 0 ? keys[0] : undefined
  const previous = keys[index - 1]
  const next = keys[index + 1]
  const last = index < keys.length - 1 ? keys.at(-1) : undefined

  return { first, previous, next, last }
}

export function moveByKey<T>(
  event: KeyboardEvent<HTMLButtonElement>,
  targets: OrderTargets<T>,
  move: (target: T) => void
): void {
  const keyTargets: Readonly<Record<string, T | undefined>> = {
    ArrowUp: targets.previous,
    ArrowLeft: targets.previous,
    ArrowDown: targets.next,
    ArrowRight: targets.next,
    Home: targets.first,
    End: targets.last
  }
  const target = keyTargets[event.key]
  if (target !== undefined) {
    event.preventDefault()
    move(target)
  }
}
