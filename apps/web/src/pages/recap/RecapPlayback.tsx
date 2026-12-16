import { Button, ChevronDownIcon } from '@dfragon/ui'
import { useState } from 'react'
import type { AdventureRecap } from '#entities/adventure-guild'
import { ChapterRail } from './RecapFrame'
import { Scene2Records } from './scene2/Scene2Records'
import { type CameraMode, hasScene2Records, scrollDistance } from './scene2/timeline'
import { useScene2Playback } from './scene2/useScene2Playback'

const STAGE_HEIGHT = 'var(--recap-viewport-height, 100svh)'
const STAGE_SCRIM =
  'linear-gradient(180deg, var(--color-canvas) 0%, color-mix(in srgb, var(--color-canvas) 83%, transparent) 13%, transparent 31%, transparent 70%, var(--color-canvas) 100%)'

export function RecapPlayback({ recap }: { recap: AdventureRecap }): React.JSX.Element {
  const [camera, setCamera] = useState<CameraMode>('fixed')
  const [bright, setBright] = useState(false)
  const hasRecords = hasScene2Records(recap)
  const { overlay, trackRef, stageRef, canvasRef } = useScene2Playback(hasRecords, camera, bright)
  const { phase, record } = overlay
  const trackHeight = `calc(${STAGE_HEIGHT} * ${1 + scrollDistance(hasRecords)})`
  const slide = (1 - record) * 28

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
        aria-labelledby="recap-chapter-title"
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

        <div className="relative flex h-full min-h-0 flex-col gap-4 px-4 py-5 pr-8 box-border">
          <header className="self-start rounded-panel bg-canvas/90 px-3 py-2 text-on-image">
            <h1 className="sr-only">{recap.adventureName}</h1>
            <p className="m-0 text-xs font-medium text-fg-muted">02</p>
            <h2 id="recap-chapter-title" className="m-0 text-xl font-bold tracking-heading">
              죽음의 여신전
            </h2>
          </header>

          {record > 0 && (
            <div className="flex min-h-0 flex-col overflow-hidden">
              <div
                className="min-h-0 overflow-y-auto"
                style={{ opacity: record, transform: `translateX(${slide}px)` }}
              >
                <Scene2Records
                  firstPrimevalWeapon={recap.firstPrimevalWeapon}
                  equipment={recap.equipment}
                />
              </div>
            </div>
          )}

          <div className="mt-auto flex flex-col items-center gap-2">
            {phase === 'before' && (
              <span className="flex size-8 items-center justify-center rounded-panel bg-canvas/90 text-on-image">
                <ChevronDownIcon className="size-icon-sm" aria-label="아래로 스크롤" />
              </span>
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
