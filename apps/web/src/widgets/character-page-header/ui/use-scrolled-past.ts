import { useCallback, useState } from 'react'

export function useScrolledPast(): [
  (node: HTMLElement | null) => (() => void) | undefined,
  boolean
] {
  const [scrolledPast, setScrolledPast] = useState(false)
  const watch = useCallback((node: HTMLElement | null) => {
    if (node === null) {
      return undefined
    }

    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        setScrolledPast(!entry.isIntersecting && entry.boundingClientRect.bottom <= 0)
      }
    })

    observer.observe(node)

    return () => observer.disconnect()
  }, [])

  return [watch, scrolledPast]
}
