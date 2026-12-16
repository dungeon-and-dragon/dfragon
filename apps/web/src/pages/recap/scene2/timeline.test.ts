import { expect, it } from 'vitest'
import { groundPlacement } from './paint-scene'
import {
  advancePlayhead,
  hasScene2Records,
  INITIAL_PLAYHEAD,
  sceneFrame,
  scrollDistance
} from './timeline'

it('기록이 퇴장한 뒤 비시마가 남아 있는 정적 구간을 거쳐 추모로 바뀐다', () => {
  const record = sceneFrame({ progress: 0.35, transition: 0 }, true, 'fixed', false, 375)
  const pause = sceneFrame({ progress: 0.69, transition: 0 }, true, 'fixed', false, 375)
  expect(record).toMatchObject({ phase: 'record', record: 1, senir: 'senir', vishma: 'vishma' })
  expect(pause).toMatchObject({
    phase: 'pause',
    record: 0,
    senir: 'senirBack',
    vishma: 'vishma',
    curtain: 0
  })
})

it.each([0.76, 0.78, 0.8])(
  '%.2f에서 멈춰도 600ms 동안 전환하고 역스크롤에서 원복한다',
  (progress) => {
    const initial = { progress, transition: 0 }
    const curtainRising = advancePlayhead(initial, progress, 60, false, true)
    const early = advancePlayhead(curtainRising, progress, 120, false, true)
    const late = advancePlayhead(early, progress, 180, false, true)
    const settled = advancePlayhead(late, progress, 240, false, true)
    expect(sceneFrame(curtainRising, true, 'pan', false, 375)).toMatchObject({
      phase: 'transition',
      vishma: 'vishma'
    })
    expect(sceneFrame(early, true, 'pan', false, 375)).toMatchObject({
      phase: 'transition',
      record: 0,
      senir: 'senirBack',
      vishma: 'vishmaFade'
    })
    expect(sceneFrame(late, true, 'pan', false, 375)).toMatchObject({
      phase: 'transition',
      record: 0,
      senir: 'senirKneel',
      vishma: null
    })
    expect(sceneFrame(settled, true, 'pan', false, 375)).toMatchObject({
      phase: 'after',
      record: 0,
      senir: 'senirKneel',
      vishma: null,
      curtain: 0
    })

    const reverseStart = { ...settled, progress: 0.71 }
    const reversed = advancePlayhead(reverseStart, 0.4, 360, false, true)
    const reverseFrame = sceneFrame(reversed, true, 'pan', false, 375)
    expect(reverseFrame).toMatchObject({
      phase: 'transition',
      record: 0,
      senir: 'senirBack',
      vishma: 'vishmaFade'
    })

    const recordDuringReverse = sceneFrame({ ...reversed, progress: 0.4 }, true, 'pan', false, 375)
    expect(recordDuringReverse.record).toBe(0)
    let restored = advancePlayhead(reversed, 0.4, 240, false, true)
    expect(restored.transition).toBe(0)
    for (let frame = 0; frame < 180; frame++) {
      restored = advancePlayhead(restored, 0.4, 16, false, true)
    }
    expect(sceneFrame(restored, true, 'pan', false, 375)).toMatchObject({
      phase: 'record',
      record: 1,
      senir: 'senir',
      vishma: 'vishma'
    })
  }
)

it.each([
  { hasRecords: true, panEnd: 0.22 },
  { hasRecords: false, panEnd: 0.44 }
])(
  '진입 패닝은 오른쪽으로 진행하고 지면과 두 인물의 접지점을 함께 옮긴다',
  ({ hasRecords, panEnd }) => {
    const viewport = { width: 375, height: 833 }
    const first = sceneFrame(INITIAL_PLAYHEAD, hasRecords, 'pan', false, viewport.width)
    const middle = sceneFrame(
      { progress: panEnd / 2, transition: 0 },
      hasRecords,
      'pan',
      false,
      viewport.width
    )
    const last = sceneFrame(
      { progress: panEnd, transition: 0 },
      hasRecords,
      'pan',
      false,
      viewport.width
    )
    expect([first.skyX, first.buildingX, first.groundX, first.particleX]).toEqual([
      5.625, 11.25, 16.875, 22.5
    ])
    expect([middle.skyX, middle.buildingX, middle.groundX, middle.particleX]).toEqual([0, 0, 0, 0])
    expect([last.skyX, last.buildingX, last.groundX, last.particleX]).toEqual([
      -5.625, -11.25, -16.875, -22.5
    ])
    expect(first.groundX - last.groundX).toBeCloseTo(0.09 * viewport.width)
    const fixed = sceneFrame(
      { progress: panEnd, transition: 0 },
      hasRecords,
      'fixed',
      false,
      viewport.width
    )
    expect([fixed.skyX, fixed.buildingX, fixed.groundX, fixed.particleX]).toEqual([0, 0, 0, 0])
    const original = groundPlacement(viewport, first.groundX)
    const shifted = groundPlacement(viewport, last.groundX)
    for (const layer of ['ground', 'senir', 'vishma'] as const) {
      expect(original[layer].x - shifted[layer].x).toBeCloseTo(33.75)
      expect(shifted[layer].y).toBe(original[layer].y)
    }

    const memorial = sceneFrame(
      { progress: 1, transition: 1 },
      hasRecords,
      'pan',
      false,
      viewport.width
    )
    expect(groundPlacement(viewport, memorial.groundX)).toEqual(shifted)
  }
)

it('모션 감소에서는 스크롤 즉시 정적 포즈를 택하고 패닝과 파티클을 끈다', () => {
  const stopped = advancePlayhead(INITIAL_PLAYHEAD, 0.8, 16, true, true)
  expect(sceneFrame(stopped, true, 'pan', true, 375)).toMatchObject({
    phase: 'after',
    skyX: 0,
    buildingX: 0,
    groundX: 0,
    particleX: 0,
    curtain: 0,
    ambientParticles: false
  })
  const reversed = advancePlayhead(stopped, 0.3, 16, true, true)
  expect(sceneFrame(reversed, true, 'pan', true, 375)).toMatchObject({
    phase: 'record',
    record: 1,
    senir: 'senir',
    vishma: 'vishma'
  })
})

it('큰 스크롤 이동에도 한 프레임과 초당 이동량을 제한하고 양방향에서 같은 상태로 수렴한다', () => {
  const fast = advancePlayhead(INITIAL_PLAYHEAD, 1, 16, false, true)
  const slowFrame = advancePlayhead(INITIAL_PLAYHEAD, 1, 250, false, true)
  expect(fast.progress).toBeCloseTo(0.0072, 8)
  expect(slowFrame.progress).toBeCloseTo(0.016, 8)

  let forward = INITIAL_PLAYHEAD
  let reverse = { progress: 1, transition: 1 }
  for (let frame = 0; frame < 300; frame++) {
    forward = advancePlayhead(forward, 0.79, 16, false, true)
    reverse = advancePlayhead(reverse, 0.79, 16, false, true)
  }

  expect(forward).toEqual({ progress: 0.79, transition: 1 })
  expect(reverse).toEqual(forward)
})

it('기록이 없으면 기록 구간을 건너뛰고 스크롤이 짧아진다', () => {
  const empty = { firstPrimevalWeapon: null, equipment: { primeval: 0, epic: 0 } }
  expect(hasScene2Records(empty)).toBe(false)
  expect(scrollDistance(false)).toBe(2.8)
  expect(scrollDistance(true)).toBe(5)
  expect(sceneFrame({ progress: 0.3, transition: 0 }, false, 'fixed', false, 375)).toMatchObject({
    phase: 'before',
    record: 0
  })
  expect(hasScene2Records({ ...empty, equipment: { primeval: 0, epic: 1 } })).toBe(true)
})

it.each([true, false])(
  '기록 여부가 %s일 때 빠른 역스크롤에서도 추모 전환이 끝날 때까지 패닝을 고정하고 이후 서서히 돌아간다',
  (hasRecords) => {
    let state = { progress: 1, transition: 1 }
    const offsets = ({ skyX, buildingX, groundX, particleX }: ReturnType<typeof sceneFrame>) => [
      skyX,
      buildingX,
      groundX,
      particleX
    ]
    const parked = offsets(sceneFrame(state, hasRecords, 'pan', false, 375))
    let previous = parked
    let reversingFrames = 0
    for (let frame = 0; frame < 300; frame++) {
      state = advancePlayhead(state, 0, 16, false, hasRecords)
      const current = offsets(sceneFrame(state, hasRecords, 'pan', false, 375))
      if (state.transition > 0) {
        for (const [layer, value] of current.entries()) {
          expect(value).toBeCloseTo(parked[layer]!)
        }
        if (state.transition < 1) {
          reversingFrames++
        }
      }

      for (const [layer, value] of current.entries()) {
        expect(value - previous[layer]!).toBeLessThanOrEqual(1.5)
        expect(previous[layer]! - value).toBeLessThanOrEqual(Number.EPSILON)
      }
      previous = current
    }

    expect(reversingFrames).toBeGreaterThan(0)
    expect(state).toEqual(INITIAL_PLAYHEAD)
    expect(previous).toEqual([5.625, 11.25, 16.875, 22.5])
  }
)

it('10fps에서 스크롤 보간만 64ms로 제한하고 전환은 양방향 모두 600ms에 끝낸다', () => {
  const entered = advancePlayhead({ progress: 0.754, transition: 0 }, 0.8, 100, false, true)
  expect(entered.progress).toBeGreaterThan(0.76)
  expect(entered.transition).toBe(0)

  const start = { progress: 0.8, transition: 0 }
  const capped = advancePlayhead(start, 0.82, 64, false, true)
  const slow = advancePlayhead(start, 0.82, 100, false, true)
  expect(slow.progress).toBe(capped.progress)
  expect(slow.transition).toBeCloseTo(1 / 6)

  let forward = start
  let reverse = { progress: 0.68, transition: 1 }
  for (let frame = 1; frame <= 6; frame++) {
    forward = advancePlayhead(forward, 0.8, 100, false, true)
    reverse = advancePlayhead(reverse, 0.68, 100, false, true)
    if (frame < 6) {
      expect(forward.transition).toBeCloseTo(frame / 6)
      expect(reverse.transition).toBeCloseTo(1 - frame / 6)
    }
  }

  expect(forward.transition).toBe(1)
  expect(reverse.transition).toBe(0)
})
