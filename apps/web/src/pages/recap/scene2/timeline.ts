import type { AdventureRecap } from '#entities/adventure-guild'

const RECORD_START = 0.16
const RECORD_END = 0.56
const RECORD_SLIDE = 0.06
const MEMORIAL_START = 0.73
const TRANSITION_MS = 500
const VISHMA_FADE_START = 0.22
const MAX_PROGRESS_PER_SECOND = 1.25
const MAX_PROGRESS_PER_FRAME = 0.04
const DAMPING_PER_SECOND = 12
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
    return 2.5
  }

  return 1.5
}

export function clampProgress(value: number): number {
  return Math.min(1, Math.max(0, value))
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
  reducedMotion: boolean
): typeof INITIAL_PLAYHEAD {
  const progress = reducedMotion ? target : dampProgress(current.progress, target, elapsed)
  const memorial = progress >= MEMORIAL_START
  if (reducedMotion) {
    const transition = Number(memorial)

    return { progress, transition }
  }

  const direction = memorial ? 1 : -1
  const transition = clampProgress(current.transition + (direction * elapsed) / TRANSITION_MS)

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
  const pauseStart = hasRecords ? RECORD_END : 0.4
  const atPause = progress >= pauseStart
  const recordReveal = clampProgress(
    Math.min((progress - RECORD_START) / RECORD_SLIDE, (RECORD_END - progress) / RECORD_SLIDE)
  )
  const recordVisible = hasRecords && transition === 0 && recordReveal > 0
  const motionReveal = reducedMotion ? 1 : recordReveal
  const record = recordVisible ? motionReveal : 0
  const panEnd = hasRecords ? RECORD_START : pauseStart
  const pan = reducedMotion || camera === 'fixed' ? 0 : clampProgress(progress / panEnd) * width

  const skyX = pan * 0.02
  const buildingX = pan * 0.04
  const groundX = pan * 0.06
  const particleX = pan * 0.08
  const curtain = transitioning && !reducedMotion ? Math.sin(Math.PI * transition) : 0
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
    curtain,
    light,
    ambientParticles
  }
}

export type SceneFrame = ReturnType<typeof sceneFrame>
