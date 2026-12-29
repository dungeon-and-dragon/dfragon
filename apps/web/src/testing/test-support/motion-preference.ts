import { vi } from 'vitest'
import { MOTION_QUERY } from '#shared/lib/animations/gsap-motion'

let lastChange = 0

export function mockMotionPreference() {
  const matchMedia = window.matchMedia.bind(window)
  const queries = new Set<MediaQueryList>()
  let allowed = true

  // 같은 조건이어도 각 hook이 독립적으로 listener를 해제할 수 있어야 한다.
  vi.spyOn(window, 'matchMedia').mockImplementation((value) => {
    const query = matchMedia(value)

    if (value === MOTION_QUERY) {
      Object.defineProperty(query, 'matches', { get: () => allowed })
      query.addListener = (listener) => {
        if (listener != null) {
          query.addEventListener('change', listener)
        }
      }

      query.removeListener = (listener) => {
        if (listener != null) {
          query.removeEventListener('change', listener)
        }
      }

      queries.add(query)
    }

    return query
  })

  return function setReducedMotion(reduce: boolean) {
    // GSAP은 같은 프레임의 change 이벤트를 합친다.
    lastChange = Math.max(Date.now(), lastChange) + 16
    const clock = vi.spyOn(Date, 'now').mockReturnValue(lastChange)
    allowed = !reduce

    try {
      for (const query of [...queries]) {
        query.dispatchEvent(new Event('change'))
      }
    } finally {
      clock.mockRestore()
    }
  }
}
