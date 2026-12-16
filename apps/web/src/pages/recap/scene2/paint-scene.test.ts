import { expect, it, vi } from 'vitest'
import { groundPlacement, paintScene2, SCENE2_FILES } from './paint-scene'
import type { SceneBitmap } from './scene-bitmaps'
import { sceneFrame } from './timeline'

const viewport = { width: 375, height: 667 }

function recordCanvas() {
  function gradient() {
    return { addColorStop: vi.fn<(offset: number, color: string) => void>() }
  }

  const draws: { source: ImageBitmap; alpha: number }[] = []
  const rectangles: { alpha: number; style: string | ReturnType<typeof gradient> }[] = []
  const circles: number[] = []
  const context = {
    globalAlpha: 1,
    imageSmoothingEnabled: true,
    fillStyle: '' as string | ReturnType<typeof gradient>,
    createLinearGradient: vi.fn((_x0: number, _y0: number, _x1: number, _y1: number) => gradient()),
    createRadialGradient: vi.fn(
      (_x0: number, _y0: number, _r0: number, _x1: number, _y1: number, _r1: number) => gradient()
    ),
    save() {},
    restore() {},
    translate() {},
    scale() {},
    beginPath() {},
    arc: vi.fn((_x: number, _y: number, _radius: number) => undefined),
    fill() {
      circles.push(this.globalAlpha)
    },
    fillRect() {
      rectangles.push({ alpha: this.globalAlpha, style: this.fillStyle })
    },
    drawImage(source: ImageBitmap) {
      draws.push({ source, alpha: this.globalAlpha })
    }
  }

  const canvas = context as unknown as CanvasRenderingContext2D

  return { context, canvas, draws, rectangles, circles }
}

it('전환 조명 아래에서 현재 세니르 포즈 하나만 불투명하게 그린다', () => {
  const { context, canvas, draws } = recordCanvas()
  const back = {} as ImageBitmap
  const kneel = {} as ImageBitmap
  const bitmap = (source: ImageBitmap): SceneBitmap => ({ source, width: 100, height: 70 })
  const assets = new Map<string, SceneBitmap>([
    [SCENE2_FILES.senirBack, bitmap(back)],
    [SCENE2_FILES.senirKneel, bitmap(kneel)]
  ])

  for (const [transition, expected] of [
    [0.4, back],
    [0.6, kneel],
    [0.3, back]
  ] as const) {
    const frame = sceneFrame({ progress: 0.78, transition }, true, 'fixed', false, viewport.width)
    const get = (file: string) => assets.get(file)
    draws.length = 0
    paintScene2(canvas, viewport, frame, 0.78, false, get)

    expect(draws).toHaveLength(1)
    expect(draws[0]?.source).toBe(expected)
    expect(draws[0]?.alpha).toBe(1)
    expect(context.imageSmoothingEnabled).toBe(false)
  }
})

it('비시마가 사라진 뒤에도 안개는 바닥에 있고 잔광은 비시마 주변에서만 흩어진다', () => {
  const { context, canvas, rectangles, circles } = recordCanvas()
  const frame = sceneFrame({ progress: 0.78, transition: 0.6 }, true, 'pan', false, viewport.width)
  expect(frame.vishma).toBeNull()
  paintScene2(canvas, viewport, frame, 0.78, true, () => undefined)

  const fog = context.createLinearGradient.mock.results[1]?.value
  expect(context.createLinearGradient).toHaveBeenLastCalledWith(0, 667, 0, 667 * 0.42)
  expect(fog?.addColorStop).toHaveBeenCalledWith(0, '#161d2e')
  expect(fog?.addColorStop).toHaveBeenCalledWith(1, '#161d2e00')
  const vignette = context.createRadialGradient.mock.results[0]?.value
  expect(vignette?.addColorStop).toHaveBeenCalledWith(1, 'rgb(4, 5, 10)')
  expect(rectangles).toHaveLength(4)
  expect(rectangles[1]).toEqual({ style: '#06070d', alpha: frame.light + frame.curtain * 0.58 })
  expect(rectangles[2]).toEqual({ style: vignette, alpha: frame.curtain * 0.45 })
  expect(rectangles[3]).toEqual({ style: fog, alpha: frame.curtain * 0.32 })

  const glow = context.createRadialGradient.mock.calls.slice(1)
  const { vishma } = groundPlacement(viewport, frame.groundX)
  expect(glow).toHaveLength(18)
  for (const [x, y, , , , radius] of glow) {
    expect(Math.abs(x - vishma.x)).toBeLessThan(60)
    expect(y).toBeGreaterThan(vishma.y - 140)
    expect(y).toBeLessThan(vishma.y)
    expect(radius).toBeGreaterThanOrEqual(2)
    expect(radius).toBeLessThanOrEqual(6)
  }

  expect(circles.slice(8)).toHaveLength(18)
  expect(Math.max(...circles.slice(8))).toBeCloseTo(frame.curtain * 0.34)
  expect(context.globalAlpha).toBe(1)
})

it('평상시에는 작고 옅은 먼지만 위로 떠오르고 모션 감소에서는 그리지 않는다', () => {
  const { context, canvas, circles } = recordCanvas()
  const entry = sceneFrame({ progress: 0, transition: 0 }, true, 'fixed', false, viewport.width)
  paintScene2(canvas, viewport, entry, 0, true, () => undefined)
  const entryDust = context.arc.mock.calls.slice()
  expect(entryDust).toHaveLength(8)
  expect(Math.min(...circles)).toBeGreaterThanOrEqual(0.08)
  expect(Math.max(...circles)).toBeLessThanOrEqual(0.16)
  for (const [, , radius] of entryDust) {
    expect(radius).toBeGreaterThanOrEqual(1)
    expect(radius).toBeLessThanOrEqual(2)
  }

  context.arc.mockClear()
  const record = sceneFrame({ progress: 0.35, transition: 0 }, true, 'fixed', false, viewport.width)
  paintScene2(canvas, viewport, record, 0.35, true, () => undefined)
  expect(context.arc.mock.calls[0]?.[1]).toBeLessThan(entryDust[0]![1])

  context.arc.mockClear()
  const reduced = sceneFrame({ progress: 1, transition: 1 }, true, 'pan', true, viewport.width)
  paintScene2(canvas, viewport, reduced, 1, true, () => undefined)
  expect(context.arc).not.toHaveBeenCalled()
  expect(context.createRadialGradient).not.toHaveBeenCalled()
})
