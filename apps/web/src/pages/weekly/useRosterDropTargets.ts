import { useCallback, useEffect, useRef, useState } from 'react'

export function useRosterDropTargets() {
  const [targets] = useState(() => new Map<Element, (visible: boolean) => void>())
  const observer = useRef<IntersectionObserver | null>(null)

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') {
      return
    }

    // dnd-kit은 활성 드롭 대상마다 위치를 관찰한다. 자동 스크롤로 들어올 주변 행까지 활성화한다.
    const intersection = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) {
          targets.get(target)?.(isIntersecting)
        }
      },
      { rootMargin: '160px 0px' }
    )
    observer.current = intersection
    for (const target of targets.keys()) {
      intersection.observe(target)
    }

    return () => {
      observer.current = null
      intersection.disconnect()
    }
  }, [targets])

  return useCallback(
    (row: HTMLTableRowElement, onVisibilityChange: (visible: boolean) => void): (() => void) => {
      targets.set(row, onVisibilityChange)
      observer.current?.observe(row)

      return () => {
        targets.delete(row)
        observer.current?.unobserve(row)
      }
    },
    [targets]
  )
}
