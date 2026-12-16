import { expect, it } from 'vitest'
import { paintScene2, SCENE2_FILES } from './paint-scene'
import type { SceneBitmap } from './scene-bitmaps'
import { sceneFrame } from './timeline'

it('전환 장막 양쪽에서 현재 세니르 포즈 하나만 불투명하게 그린다', () => {
  const draws: { source: ImageBitmap; alpha: number }[] = []
  const gradient = { addColorStop() {} }
  const context = {
    globalAlpha: 1,
    imageSmoothingEnabled: true,
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    save() {},
    restore() {},
    translate() {},
    scale() {},
    fillRect() {},
    drawImage(source: ImageBitmap) {
      draws.push({ source, alpha: this.globalAlpha })
    }
  }
  const back = {} as ImageBitmap
  const kneel = {} as ImageBitmap
  const bitmap = (source: ImageBitmap): SceneBitmap => ({ source, width: 100, height: 70 })
  const assets = new Map<string, SceneBitmap>([
    [SCENE2_FILES.senirBack, bitmap(back)],
    [SCENE2_FILES.senirKneel, bitmap(kneel)]
  ])
  const viewport = { width: 375, height: 667 }

  for (const [transition, expected] of [
    [0.4, back],
    [0.6, kneel],
    [0.3, back]
  ] as const) {
    const frame = sceneFrame({ progress: 0.77, transition }, true, 'fixed', false, viewport.width)
    const get = (file: string) => assets.get(file)
    draws.length = 0
    paintScene2(context as unknown as CanvasRenderingContext2D, viewport, frame, 0.77, false, get)

    expect(draws).toHaveLength(1)
    expect(draws[0]?.source).toBe(expected)
    expect(draws[0]?.alpha).toBe(1)
    expect(context.imageSmoothingEnabled).toBe(false)
  }
})
