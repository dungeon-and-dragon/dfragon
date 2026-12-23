import { type KeyboardEvent, useState } from 'react'

export function useOrderDraft<T>(
  items: readonly T[],
  keyOf: (item: T) => string,
  disabled: boolean
) {
  const [draft, setDraft] = useState<readonly string[] | null>(null)
  const savedKeys = items.map(keyOf)
  const ordered = arrange(items, draft, keyOf)
  const keys = ordered.map(keyOf)
  const changed = keys.some((key, index) => key !== savedKeys[index])

  function move(source: string, target: string): void {
    const from = keys.indexOf(source)
    const to = keys.indexOf(target)
    if (disabled || from < 0 || to < 0 || from === to) {
      return
    }
    const next = [...keys]
    next.splice(from, 1)
    next.splice(to, 0, source)
    const changedOrder = next.some((key, index) => key !== savedKeys[index])
    setDraft(changedOrder ? next : null)
  }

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

export type OrderTargets = {
  first?: string
  previous?: string
  next?: string
  last?: string
}

export function orderTargets(keys: readonly string[], index: number): OrderTargets {
  const first = index > 0 ? keys[0] : undefined
  const previous = keys[index - 1]
  const next = keys[index + 1]
  const last = index < keys.length - 1 ? keys.at(-1) : undefined

  return { first, previous, next, last }
}

export function moveByKey(
  event: KeyboardEvent<HTMLButtonElement>,
  targets: OrderTargets,
  move: (target: string) => void
): void {
  const keyTargets: Readonly<Record<string, string | undefined>> = {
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
