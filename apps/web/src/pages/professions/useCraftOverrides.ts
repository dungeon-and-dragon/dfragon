import { useCallback, useState } from 'react'
import { z } from 'zod'
import type { CraftOptions } from '#entities/profession'

const STORAGE_KEY = 'dfragon:professions:craft-overrides:v1'

const method = z.enum(['buy', 'craft'])
const storedOverrides = z.record(z.string(), method.nullable().catch(null)).catch({})

type CraftOverrides = Record<string, z.infer<typeof method>>

function validOverrides(value: unknown): CraftOverrides {
  const entries = storedOverrides.parse(value)
  const overrides: CraftOverrides = {}

  for (const [key, choice] of Object.entries(entries)) {
    if (choice !== null) {
      overrides[key] = choice
    }
  }

  return overrides
}

function readOverrides(): CraftOverrides {
  if (typeof window === 'undefined') {
    return {}
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)

    if (raw === null) {
      return {}
    }

    return validOverrides(JSON.parse(raw))
  } catch {
    return {}
  }
}

export function useCraftOverrides() {
  const [craftOverridesByItemKey, setOverrides] = useState(readOverrides)
  const saveOverrides = useCallback(
    (choices: NonNullable<CraftOptions['craftOverridesByItemKey']>) => {
      const next = validOverrides(choices)
      setOverrides(next)

      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      } catch {
        // 저장소가 차단돼도 현재 화면의 조달 방식은 유지한다.
      }
    },
    []
  )

  return { craftOverridesByItemKey, saveOverrides }
}
