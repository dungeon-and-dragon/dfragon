import { expect, it, vi } from 'vitest'
import { createSlidingBitmapLoader, type SceneBitmap } from './scene-bitmaps'

it('현재 장면과 앞뒤 한 장면만 유지하고 벗어난 비트맵과 늦게 도착한 비트맵을 닫는다', async () => {
  const files = [['0'], ['1'], ['2'], ['3'], ['4'], ['5'], ['6']]
  const renders = vi.fn()
  const late = Promise.withResolvers<SceneBitmap>()
  const close = vi.fn<(file: string) => void>()
  const image = (file: string): SceneBitmap => ({
    source: {} as ImageBitmap,
    width: 32,
    height: 32,
    close: () => close(file)
  })
  const load = vi.fn(async (file: string, _signal: AbortSignal) => {
    if (file === '0') {
      return late.promise
    }

    return image(file)
  })
  const loader = createSlidingBitmapLoader(files, load, renders)
  loader.retain(1)
  await vi.waitFor(() => expect(renders).toHaveBeenCalledTimes(2))
  expect(Array.from(load.mock.calls, ([file]) => file)).toEqual(['0', '1', '2'])

  loader.retain(3)
  await vi.waitFor(() => expect(renders).toHaveBeenCalledTimes(4))
  expect(load.mock.calls[0]?.[1].aborted).toBe(true)
  expect(Array.from(load.mock.calls, ([file]) => file)).toEqual(['0', '1', '2', '3', '4'])
  expect(close.mock.calls).toEqual([['1']])
  expect(loader.get(1, '1')).toBeUndefined()
  expect(loader.get(2, '2')?.width).toBe(32)

  late.resolve(image('0'))
  await vi.waitFor(() => expect(close).toHaveBeenCalledWith('0'))
  expect(loader.get(0, '0')).toBeUndefined()
  loader.dispose()
  expect(close.mock.calls).toEqual([['1'], ['0'], ['2'], ['3'], ['4']])
  expect(loader.get(3, '3')).toBeUndefined()
})
