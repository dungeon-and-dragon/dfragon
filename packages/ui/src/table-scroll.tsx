import { useRender } from '@base-ui/react/use-render'
import {
  type ReactElement,
  type ReactNode,
  type UIEvent,
  useCallback,
  useLayoutEffect,
  useRef
} from 'react'

function updateEdges(viewport: HTMLElement): void {
  const { scrollWidth, clientWidth, scrollLeft, dataset } = viewport
  const limit = scrollWidth - clientWidth
  const position = Math.round(scrollLeft)
  const left = String(limit > 0 && position > 0)
  const right = String(limit > 0 && position < limit)

  if (dataset.scrollLeft !== left) {
    dataset.scrollLeft = left
  }

  if (dataset.scrollRight !== right) {
    dataset.scrollRight = right
  }
}

export type TableScrollProps = {
  children: ReactNode
  enabled?: boolean
  render?: ReactElement
  onMeasure?: (frameWidth: number, contentWidth: number) => void
}

export function TableScroll({ children, enabled = true, render, onMeasure }: TableScrollProps) {
  const ref = useRef<HTMLDivElement>(null)

  const measure = useCallback(() => {
    const viewport = ref.current
    const content = viewport?.firstElementChild

    if (!viewport || !(content instanceof HTMLElement)) {
      return
    }

    onMeasure?.(viewport.clientWidth, content.offsetWidth)

    if (enabled) {
      updateEdges(viewport)
    } else {
      delete viewport.dataset.scrollLeft
      delete viewport.dataset.scrollRight
    }
  }, [enabled, onMeasure])

  useLayoutEffect(measure, [measure, children])

  useLayoutEffect(() => {
    const viewport = ref.current
    const content = viewport?.firstElementChild

    if (!viewport || !content) {
      return
    }

    const observer = new ResizeObserver(measure)
    observer.observe(viewport)
    observer.observe(content)

    return () => observer.disconnect()
  }, [measure])

  function handleScroll(event: UIEvent<HTMLDivElement>): void {
    updateEdges(event.currentTarget)
  }

  const viewport = useRender({
    render,
    ref,
    props: {
      className: enabled ? 'table-scroll' : undefined,
      onScroll: enabled ? handleScroll : undefined,
      children
    }
  })

  return <div className="table-scroll-frame">{viewport}</div>
}
