import type { AdventureRecap } from '#entities/adventure-guild'

const RECORD_START = 0.22
const RECORD_END = 0.58
const RECORD_SLIDE = 0.1
const MEMORIAL_START = 0.76
const TRANSITION_MS = 600
const VISHMA_FADE_START = 0.15
const MAX_PROGRESS_PER_SECOND = 0.45
const MAX_PROGRESS_PER_FRAME = 0.016
const MAX_SCROLL_FRAME_MS = 64
const DAMPING_PER_SECOND = 6
const SETTLE_DISTANCE = 0.0001

export type CameraMode = 'fixed' | 'pan'

export const INITIAL_PLAYHEAD = { progress: 0, transition: 0 }

export function hasScene2Records({
  firstPrimevalWeapon,
  equipment
}: Pick<AdventureRecap, 'firstPrimevalWeapon' | 'equipment'>): boolean {
  return firstPrimevalWeapon !== null || equipment.primeval > 0 || equipment.epic > 0
}

export function scrollDistance(hasRecords: boolean): number {
  if (hasRecords) {
    return 5
  }

  return 2.8
}

export function clampProgress(value: number): number {
  return Math.min(1, Math.max(0, value))
}

function pauseStart(hasRecords: boolean): number {
  const start = hasRecords ? RECORD_END : 0.44

  return start
}

export function memorialTarget(progress: number): number {
  return Number(progress >= MEMORIAL_START)
}

function dampProgress(current: number, target: number, elapsed: number): number {
  const delta = target - current
  const speedLimit = Math.min(MAX_PROGRESS_PER_FRAME, (MAX_PROGRESS_PER_SECOND * elapsed) / 1000)
  if (Math.abs(delta) <= Math.min(SETTLE_DISTANCE, speedLimit)) {
    return target
  }

  const lerp = 1 - Math.exp((-DAMPING_PER_SECOND * elapsed) / 1000)
  const step = Math.min(Math.abs(delta) * lerp, speedLimit)

  return current + Math.sign(delta) * step
}

export function advancePlayhead(
  current: typeof INITIAL_PLAYHEAD,
  target: number,
  elapsed: number,
  reducedMotion: boolean,
  hasRecords: boolean
): typeof INITIAL_PLAYHEAD {
  if (reducedMotion) {
    const transition = memorialTarget(target)

    return { progress: target, transition }
  }

  const scrollTarget = current.transition > 0 ? Math.max(target, pauseStart(hasRecords)) : target
  const scrollElapsed = Math.min(MAX_SCROLL_FRAME_MS, elapsed)
  const progress = dampProgress(current.progress, scrollTarget, scrollElapsed)
  // 방금 지난 시간은 직전 프레임에 표시한 전환에만 더한다.
  const poseTarget = memorialTarget(current.progress)
  const transitionDelta = poseTarget - current.transition
  const transitionStep = elapsed / TRANSITION_MS
  const transition =
    Math.abs(transitionDelta) <= transitionStep + Number.EPSILON
      ? poseTarget
      : current.transition + Math.sign(transitionDelta) * transitionStep

  return { progress, transition }
}

export function sceneFrame(
  { progress, transition }: typeof INITIAL_PLAYHEAD,
  hasRecords: boolean,
  camera: CameraMode,
  reducedMotion: boolean,
  width: number
) {
  const memorialPose = transition >= 0.5
  const transitioning = transition > 0 && transition < 1
  const pause = pauseStart(hasRecords)
  const atPause = progress >= pause
  const recordReveal = clampProgress(
    Math.min((progress - RECORD_START) / RECORD_SLIDE, (RECORD_END - progress) / RECORD_SLIDE)
  )
  const recordVisible = hasRecords && transition === 0 && recordReveal > 0
  const motionReveal = reducedMotion ? 1 : recordReveal
  const record = recordVisible ? motionReveal : 0
  const panEnd = hasRecords ? RECORD_START : pause
  const panProgress = clampProgress(progress / panEnd)
  const panShift = reducedMotion || camera === 'fixed' ? 0 : (0.5 - panProgress) * width

  const skyX = panShift * 0.03
  const buildingX = panShift * 0.06
  const groundX = panShift * 0.09
  const particleX = panShift * 0.12
  const curtain = transitioning && !reducedMotion ? Math.sin(Math.PI * transition) ** 1.5 : 0
  const light = (atPause ? 0.08 : 0) + transition * 0.24

  let phase: 'before' | 'record' | 'pause' | 'transition' | 'after' = 'before'
  let senir: 'senir' | 'senirBack' | 'senirKneel' = 'senir'
  let vishma: 'vishma' | 'vishmaFade' | null = 'vishma'
  if (atPause || transitioning) {
    phase = 'pause'
    senir = 'senirBack'
  }

  if (recordVisible) {
    phase = 'record'
  }

  if (transitioning) {
    phase = 'transition'
    if (transition >= VISHMA_FADE_START) {
      vishma = 'vishmaFade'
    }
  }

  if (memorialPose) {
    senir = 'senirKneel'
    vishma = null
  }

  if (transition === 1) {
    phase = 'after'
  }

  const ambientParticles = !reducedMotion

  return {
    phase,
    record,
    senir,
    vishma,
    skyX,
    buildingX,
    groundX,
    particleX,
    transition,
    curtain,
    light,
    ambientParticles
  }
}

export type SceneFrame = ReturnType<typeof sceneFrame>
