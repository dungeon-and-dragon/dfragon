import { type ParsedLocation, useLocation, useRouter } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import type { CharacterDetailView } from '#entities/character'
import { type CalculatorState, readState, searchOf } from './settings'

const PRICE_DELAY_MS = 300
const REMOVED_PRICES = [
  '90프로 +7 장비 증폭권',
  '+8 장비 증폭권[골고라이언]',
  '90프로 +10 장비 증폭권',
  '90프로 +10 장비 강화권',
  '90프로 +11 장비 강화권',
  '90프로 +12 장비 강화권'
]

type Form = {
  state: CalculatorState
  detail?: CharacterDetailView
  revision: number
  source: 'location' | 'price' | 'control' | 'legacy'
}

function readForm({ searchStr, search }: ParsedLocation, revision: number): Form {
  const state = readState(searchStr, search)
  const prices = 'prices' in search ? search.prices : undefined
  const hasRemovedPrice =
    prices &&
    typeof prices === 'object' &&
    REMOVED_PRICES.some((name) => Object.hasOwn(prices, name))
  const source = hasRemovedPrice ? 'legacy' : 'location'

  return { state, revision, source }
}

export function useCalculatorState() {
  const router = useRouter()
  const location = useLocation()
  const [form, setForm] = useState(() => readForm(location, 0))

  useEffect(() => {
    let timer: number | undefined
    let ownHref: string | undefined

    function cancelPending() {
      window.clearTimeout(timer)
      window.removeEventListener('blur', write)
    }

    function write() {
      cancelPending()
      const next = router.buildLocation({ to: '/amplify', search: searchOf(form.state) })
      ownHref = next.href
      router.commitLocation({ ...next, replace: true, resetScroll: false })
    }

    // 직접 쓴 주소는 입력 포커스와 공유 주소에서 제외한 캐릭터 상세를 유지한다.
    const unsubscribe = router.subscribe('onBeforeNavigate', ({ toLocation, pathChanged }) => {
      cancelPending()
      if (toLocation.href === ownHref) {
        ownHref = undefined

        return
      }

      if (!pathChanged) {
        setForm(readForm(toLocation, form.revision + 1))
      }
    })

    if (form.source === 'price') {
      timer = window.setTimeout(write, PRICE_DELAY_MS)
      window.addEventListener('blur', write)
    } else if (form.source === 'control' || form.source === 'legacy') {
      write()
    }

    return () => {
      cancelPending()
      unsubscribe()
    }
  }, [form, router])

  function update(patch: Partial<CalculatorState>, character?: CharacterDetailView) {
    setForm((previous) => {
      const detail =
        'equipment' in patch && !patch.equipment ? undefined : (character ?? previous.detail)
      const source = patch.prices ? 'price' : 'control'

      return { state: { ...previous.state, ...patch }, detail, revision: previous.revision, source }
    })
  }

  return { ...form, update }
}
