import { Button, ChevronDownIcon } from '@dfragon/ui'
import { useState } from 'react'
import type { AdventureRecap } from '#entities/adventure-guild'
import { ChapterRail } from './RecapFrame'
import { Scene2Records } from './scene2/Scene2Records'
import { type CameraMode, clampProgress, hasScene2Records, scrollDistance } from './scene2/timeline'
import { useScene2Playback } from './scene2/useScene2Playback'

const STAGE_HEIGHT = 'var(--recap-viewport-height, 100svh)'
const STAGE_SCRIM =
  'linear-gradient(180deg, var(--color-canvas) 0%, color-mix(in srgb, var(--color-canvas) 83%, transparent) 13%, transparent 31%, transparent 70%, var(--color-canvas) 100%)'

const RECORD_TEXT_START = 0.35
const RECORD_SCRIM =
  'linear-gradient(180deg, color-mix(in srgb, var(--color-canvas) 62%, transparent) 0%, color-mix(in srgb, var(--color-canvas) 82%, transparent) 28%, color-mix(in srgb, var(--color-canvas) 86%, transparent) 66%, color-mix(in srgb, var(--color-canvas) 64%, transparent) 100%)'

export function RecapPlayback({ recap }: { recap: AdventureRecap }): React.JSX.Element {
  const [camera, setCamera] = useState<CameraMode>('fixed')
  const [bright, setBright] = useState(false)
  const hasRecords = hasScene2Records(recap)
  const { overlay, trackRef, stageRef, canvasRef } = useScene2Playback(hasRecords, camera, bright)
  const { phase, record } = overlay
  const trackHeight = `calc(${STAGE_HEIGHT} * ${1 + scrollDistance(hasRecords)})`
  const scrimOpacity = Math.min(1, record / RECORD_TEXT_START)
  const textReveal = clampProgress((record - RECORD_TEXT_START) / (1 - RECORD_TEXT_START))
  const offsetY = (1 - textReveal) * 24

  function selectFixed(): void {
    setCamera('fixed')
  }

  function selectPan(): void {
    setCamera('pan')
  }

  function toggleBright(): void {
    setBright((current) => !current)
  }

  return (
    <div ref={trackRef} style={{ height: trackHeight }}>
      <section
        ref={stageRef}
        aria-label="죽음의 여신전"
        className="sticky top-0 isolate overflow-hidden bg-canvas tabular-nums"
        style={{ height: STAGE_HEIGHT, wordBreak: 'keep-all' }}
        data-scene-phase={phase}
      >
        <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 h-full w-full" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{ background: STAGE_SCRIM }}
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{ background: RECORD_SCRIM, opacity: scrimOpacity }}
        />

        <div className="relative box-border flex h-full min-h-0 flex-col gap-4 px-6 py-4 pr-8">
          <h1 className="sr-only">{recap.adventureName}</h1>
          {record >= RECORD_TEXT_START && (
            <div
              className="flex min-h-0 flex-1 flex-col overflow-y-auto"
              style={{
                opacity: 1,
                transform: `translateY(${offsetY}px)`,
                clipPath: `inset(${(1 - textReveal) * 100}% 0 0 0)`
              }}
            >
              <Scene2Records
                firstPrimevalWeapon={recap.firstPrimevalWeapon}
                equipment={recap.equipment}
              />
            </div>
          )}

          <div className="mt-auto flex flex-col items-center gap-2">
            {phase === 'before' && (
              <ChevronDownIcon className="size-icon-sm text-on-image" aria-label="아래로 스크롤" />
            )}
            <div
              role="group"
              aria-label="장면 비교"
              className="flex max-w-full flex-wrap justify-center gap-1 rounded-panel bg-canvas/90 p-1"
            >
              <Button
                size="sm"
                variant={camera === 'fixed' ? 'primary' : 'secondary'}
                aria-pressed={camera === 'fixed'}
                onClick={selectFixed}
              >
                고정
              </Button>
              <Button
                size="sm"
                variant={camera === 'pan' ? 'primary' : 'secondary'}
                aria-pressed={camera === 'pan'}
                onClick={selectPan}
              >
                패닝
              </Button>
              <Button
                size="sm"
                variant={bright ? 'primary' : 'secondary'}
                aria-pressed={bright}
                onClick={toggleBright}
              >
                밝은 배경
              </Button>
            </div>
          </div>
        </div>

        <ChapterRail activeChapter={2} />
      </section>
    </div>
  )
}
