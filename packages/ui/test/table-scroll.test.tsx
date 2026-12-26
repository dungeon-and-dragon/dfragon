import { act } from 'react'
import { hydrateRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, expect, it, vi } from 'vitest'
import { TableScroll } from '../src/table-scroll'

let root: Root | undefined

afterEach(async () => {
  await act(async () => root?.unmount())
  vi.unstubAllGlobals()
})

async function mount(width: number, child = <table className="table" />) {
  const resize = new Map<Element, () => void>()
  class Observer extends ResizeObserver {
    constructor(readonly callback: ResizeObserverCallback) {
      super(callback)
    }

    override observe(element: Element) {
      resize.set(element, () => this.callback([], this))
    }

    override disconnect() {
      resize.clear()
    }
  }
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('ResizeObserver', Observer)
  const onMeasure = vi.fn()
  const element = <TableScroll onMeasure={onMeasure}>{child}</TableScroll>
  const container = document.createElement('div')
  container.innerHTML = renderToString(element)
  const frame = container.querySelector<HTMLDivElement>('.table-scroll')!
  const content = frame.querySelector<HTMLElement>(':scope > *')!
  const sizes = { frame: 360, content: width }
  Object.defineProperty(content, 'offsetWidth', { get: () => sizes.content })
  Object.defineProperties(frame, {
    clientWidth: { get: () => sizes.frame },
    scrollWidth: { get: () => Math.max(sizes.content, sizes.frame) }
  })
  const onRecoverableError = vi.fn()
  await act(async () => {
    root = hydrateRoot(container, element, { onRecoverableError })
  })
  expect(onRecoverableError).not.toHaveBeenCalled()

  function scroll(left: number) {
    frame.scrollLeft = left
    frame.dispatchEvent(new Event('scroll'))
  }

  function edges() {
    return [frame.dataset.scrollLeft, frame.dataset.scrollRight]
  }

  return { frame, content, sizes, scroll, edges, resize, onMeasure }
}

it('넘친 표를 처음 그릴 때와 중간, 끝, 처음으로 스크롤할 때 남은 방향만 표시한다', async () => {
  const { edges, scroll } = await mount(720)
  expect(edges()).toEqual(['false', 'true'])
  scroll(120)
  expect(edges()).toEqual(['true', 'true'])
  scroll(360)
  expect(edges()).toEqual(['true', 'false'])
  scroll(0)
  expect(edges()).toEqual(['false', 'true'])
})

it('표 너비와 화면 너비가 바뀌면 스크롤 없이도 넘침을 다시 판단한다', async () => {
  const { frame, content, sizes, edges, resize } = await mount(360)
  expect(edges()).toEqual(['false', 'false'])
  sizes.content = 600
  resize.get(content)!()
  expect(edges()).toEqual(['false', 'true'])
  sizes.frame = 640
  resize.get(frame)!()
  expect(edges()).toEqual(['false', 'false'])
})

it('차트가 표를 감싸면 차트 너비로 넘침을 판단하고 너비 변경을 알린다', async () => {
  const { content, sizes, edges, resize, onMeasure } = await mount(
    720,
    <div>
      <table className="table" />
    </div>
  )
  expect(onMeasure).toHaveBeenLastCalledWith(360, 720)
  expect(edges()).toEqual(['false', 'true'])
  sizes.content = 360
  resize.get(content)!()
  expect(onMeasure).toHaveBeenLastCalledWith(360, 360)
  expect(edges()).toEqual(['false', 'false'])
})
