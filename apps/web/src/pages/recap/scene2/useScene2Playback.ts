import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { paintScene2, SCENE2_FILES } from './paint-scene'
import { createSlidingBitmapLoader, loadSceneBitmap } from './scene-bitmaps'
import {
  advancePlayhead,
  type CameraMode,
  clampProgress,
  INITIAL_PLAYHEAD,
  memorialTarget,
  sceneFrame,
  type SceneFrame
} from './timeline'

const SCENES = [[], Object.values(SCENE2_FILES)]
const SCENE_INDEX = 1
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'
const INITIAL_OVERLAY = { phase: 'before', record: 0 } as const

export function useScene2Playback(hasRecords: boolean, camera: CameraMode, bright: boolean) {
  const trackRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const redraw = useRef<(() => void) | null>(null)
  const [overlay, setOverlay] = useState<Pick<SceneFrame, 'phase' | 'record'>>(INITIAL_OVERLAY)
  const readSettings = useEffectEvent(() => ({ camera, bright }))

  useEffect(() => {
    const track = trackRef.current
    const stage = stageRef.current
    const canvas = canvasRef.current
    if (
      track === null ||
      stage === null ||
      canvas === null ||
      typeof CanvasRenderingContext2D === 'undefined'
    ) {
      return
    }

    const context = canvas.getContext('2d')
    if (context === null) {
      return
    }

    const motion = window.matchMedia(REDUCED_MOTION)
    let playhead = INITIAL_PLAYHEAD
    let lastOverlay: Pick<SceneFrame, 'phase' | 'record'> = INITIAL_OVERLAY
    let request: number | undefined
    let lastTime: number | undefined

    function schedule(): void {
      if (request === undefined) {
        request = requestAnimationFrame(render)
      }
    }

    const bitmaps = createSlidingBitmapLoader(SCENES, loadSceneBitmap, schedule)

    const render = (time: number): void => {
      request = undefined
      const { width, height } = stage.getBoundingClientRect()
      if (width <= 0 || height <= 0) {
        lastTime = undefined

        return
      }

      const distance = track.offsetHeight - height
      const target = distance > 0 ? clampProgress(-track.getBoundingClientRect().top / distance) : 0
      const elapsed = time - (lastTime ?? time)
      const settings = readSettings()
      playhead = advancePlayhead(playhead, target, elapsed, motion.matches, hasRecords)
      const frame = sceneFrame(playhead, hasRecords, settings.camera, motion.matches, width)
      const { phase, record } = frame
      if (lastOverlay.phase !== phase || lastOverlay.record !== record) {
        lastOverlay = { phase, record }
        setOverlay(lastOverlay)
      }

      const density = Math.min(window.devicePixelRatio || 1, 2)
      const pixelWidth = Math.round(width * density)
      const pixelHeight = Math.round(height * density)
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth
        canvas.height = pixelHeight
      }

      context.setTransform(density, 0, 0, density, 0, 0)
      paintScene2(context, { width, height }, frame, playhead.progress, settings.bright, (file) =>
        bitmaps.get(SCENE_INDEX, file)
      )

      if (
        playhead.progress !== target ||
        playhead.transition !== memorialTarget(playhead.progress)
      ) {
        lastTime = time
        schedule()
      } else {
        lastTime = undefined
      }
    }

    redraw.current = schedule
    bitmaps.retain(SCENE_INDEX)
    const resize = new ResizeObserver(schedule)
    resize.observe(stage)
    window.addEventListener('scroll', schedule, { passive: true })
    motion.addEventListener('change', schedule)
    schedule()

    return () => {
      redraw.current = null
      if (request !== undefined) {
        cancelAnimationFrame(request)
      }
      resize.disconnect()
      window.removeEventListener('scroll', schedule)
      motion.removeEventListener('change', schedule)
      bitmaps.dispose()
    }
  }, [hasRecords])

  useEffect(() => {
    redraw.current?.()
  }, [camera, bright])

  return { overlay, trackRef, stageRef, canvasRef }
}
