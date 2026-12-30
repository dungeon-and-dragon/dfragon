import { useLocation, useRouter } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import type { CharacterDetailView } from '#entities/character'
import { type CalculatorState, readState, searchOf } from './settings'

const PRICE_DELAY_MS = 300

type Form = {
  state: CalculatorState
  detail?: CharacterDetailView
  revision: number
  source: 'location' | 'price' | 'control'
}

export function useCalculatorState() {
  const router = useRouter()
  const location = useLocation()
  const [form, setForm] = useState<Form>(() => ({
    state: readState(location.searchStr, location.search),
    revision: 0,
    source: 'location'
  }))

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
        const state = readState(toLocation.searchStr, toLocation.search)
        setForm({ state, revision: form.revision + 1, source: 'location' })
      }
    })

    if (form.source === 'price') {
      timer = window.setTimeout(write, PRICE_DELAY_MS)
      window.addEventListener('blur', write)
    } else if (form.source === 'control') {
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
