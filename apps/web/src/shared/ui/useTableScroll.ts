import { useCallback, useState } from 'react'

export function useTableScroll(initiallyScrollable = false) {
  const [frameWidth, setFrameWidth] = useState(0)
  const [scrollable, setScrollable] = useState(initiallyScrollable)

  const onMeasure = useCallback((width: number, contentWidth: number) => {
    setFrameWidth(width)
    setScrollable(contentWidth > width)
  }, [])

  return { frameWidth, scrollable, onMeasure }
}
