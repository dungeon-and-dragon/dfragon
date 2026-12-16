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
  const record = sceneFrame({ progress: 0.3, transition: 0 }, true, 'fixed', false, 375)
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

it.each([0.74, 0.77, 0.8])(
  '%.2f에서 멈춰도 500ms 동안 전환하고 역스크롤에서 원복한다',
  (progress) => {
    const initial = { progress, transition: 0 }
    const curtainRising = advancePlayhead(initial, progress, 60, false, true)
    const early = advancePlayhead(curtainRising, progress, 140, false, true)
    const late = advancePlayhead(early, progress, 100, false, true)
    const settled = advancePlayhead(late, progress, 200, false, true)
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
    const reversed = advancePlayhead(reverseStart, 0.4, 300, false, true)
    const reverseFrame = sceneFrame(reversed, true, 'pan', false, 375)
    expect(reverseFrame).toMatchObject({
      phase: 'transition',
      record: 0,
      senir: 'senirBack',
      vishma: 'vishmaFade'
    })

    const recordDuringReverse = sceneFrame({ ...reversed, progress: 0.4 }, true, 'pan', false, 375)
    expect(recordDuringReverse.record).toBe(0)
    let restored = advancePlayhead(reversed, 0.4, 200, false, true)
    expect(restored.transition).toBe(0)
    for (let frame = 0; frame < 90; frame++) {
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

it('진입 패닝에서 지면, 접지한 인물, 그림자의 기준점을 같은 거리만큼 옮긴다', () => {
  const viewport = { width: 375, height: 833 }
  const progress = { progress: 0.16, transition: 0 }
  const fixed = sceneFrame(progress, true, 'fixed', false, viewport.width)
  const pan = sceneFrame(progress, true, 'pan', false, viewport.width)
  expect([pan.skyX, pan.buildingX, pan.groundX, pan.particleX]).toEqual([7.5, 15, 22.5, 30])
  const original = groundPlacement(viewport, fixed.groundX)
  const shifted = groundPlacement(viewport, pan.groundX)
  for (const layer of ['ground', 'senir', 'vishma'] as const) {
    expect(shifted[layer].x - original[layer].x).toBeCloseTo(22.5)
    expect(shifted[layer].y).toBe(original[layer].y)
  }

  const memorial = sceneFrame({ progress: 1, transition: 1 }, true, 'pan', false, viewport.width)
  expect(groundPlacement(viewport, memorial.groundX)).toEqual(shifted)
})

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
  const reversed = advancePlayhead(stopped, 0.17, 16, true, true)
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
  expect(fast.progress).toBeLessThanOrEqual(0.02)
  expect(slowFrame.progress).toBeLessThanOrEqual(0.04)

  let forward = INITIAL_PLAYHEAD
  let reverse = { progress: 1, transition: 1 }
  for (let frame = 0; frame < 180; frame++) {
    forward = advancePlayhead(forward, 0.76, 16, false, true)
    reverse = advancePlayhead(reverse, 0.76, 16, false, true)
  }

  expect(forward).toEqual({ progress: 0.76, transition: 1 })
  expect(reverse).toEqual(forward)
})

it('기록이 없으면 기록 구간을 건너뛰고 스크롤이 짧아진다', () => {
  const empty = { firstPrimevalWeapon: null, equipment: { primeval: 0, epic: 0 } }
  expect(hasScene2Records(empty)).toBe(false)
  expect(scrollDistance(false)).toBeLessThan(scrollDistance(true))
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
    for (let frame = 0; frame < 180; frame++) {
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
        expect(previous[layer]! - value).toBeLessThanOrEqual(4)
        expect(value - previous[layer]!).toBeLessThanOrEqual(Number.EPSILON)
      }
      previous = current
    }

    expect(reversingFrames).toBeGreaterThan(0)
    expect(state).toEqual(INITIAL_PLAYHEAD)
    expect(previous).toEqual([0, 0, 0, 0])
  }
)

it('10fps에서 스크롤 보간만 64ms로 제한하고 전환은 양방향 모두 500ms에 끝낸다', () => {
  const entered = advancePlayhead({ progress: 0.72, transition: 0 }, 0.8, 100, false, true)
  expect(entered.progress).toBeGreaterThan(0.73)
  expect(entered.transition).toBe(0)

  const start = { progress: 0.8, transition: 0 }
  const capped = advancePlayhead(start, 0.82, 64, false, true)
  const slow = advancePlayhead(start, 0.82, 100, false, true)
  expect(slow.progress).toBe(capped.progress)
  expect(slow.transition).toBeCloseTo(0.2)

  let forward = start
  let reverse = { progress: 0.68, transition: 1 }
  for (let frame = 1; frame <= 5; frame++) {
    forward = advancePlayhead(forward, 0.8, 100, false, true)
    reverse = advancePlayhead(reverse, 0.68, 100, false, true)
    if (frame < 5) {
      expect(forward.transition).toBeCloseTo(frame / 5)
      expect(reverse.transition).toBeCloseTo(1 - frame / 5)
    }
  }

  expect(forward.transition).toBe(1)
  expect(reverse.transition).toBe(0)
})
