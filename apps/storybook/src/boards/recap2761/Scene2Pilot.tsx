import { ChevronDownIcon } from '@dfragon/ui'
import type { CSSProperties } from 'react'
import { RecapFrame, type RecapFrameHeight } from './RecapFrame'
import { type AdventureRecapFixture, RECAP_ASSETS, formatRecapDate } from './recap2761.fixture'

export type Scene2Phase = 'before' | 'record' | 'pause' | 'after' | 'bright-contrast'

const PIXEL_ART_STYLE: CSSProperties = {
  imageRendering: 'pixelated'
}

const PRIMORDIAL_TEXT_STYLE: CSSProperties = {
  backgroundImage: 'var(--gradient-rarity-primordial)',
  WebkitBackgroundClip: 'text',
  backgroundClip: 'text',
  color: 'transparent'
}

function stageToneStyle(phase: Scene2Phase): CSSProperties {
  if (phase === 'pause') {
    return { filter: 'brightness(0.84) saturate(0.78)' }
  }

  if (phase === 'after') {
    return { filter: 'brightness(0.76) saturate(0.62) hue-rotate(-8deg)' }
  }

  return {}
}

function FloorContactShadow({ widthClass }: { widthClass: string }): React.JSX.Element {
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute -bottom-1 left-1/2 h-3 -translate-x-1/2 rounded-[9999px] opacity-80 ${widthClass}`}
      style={{
        background:
          'radial-gradient(ellipse at center, var(--color-canvas) 0%, color-mix(in srgb, var(--color-canvas) 55%, transparent) 55%, transparent 100%)'
      }}
    />
  )
}

function Scene2RecordOverlay({
  recap,
  highContrastScrim
}: {
  recap: AdventureRecapFixture
  highContrastScrim: boolean
}): React.JSX.Element {
  const weapon = recap.firstPrimevalWeapon

  return (
    <aside
      aria-label="죽음의 여신전 기록"
      className={
        highContrastScrim
          ? 'relative z-20 ml-auto box-border flex w-[236px] flex-col items-end gap-4 rounded-panel border border-line-strong p-4 text-right'
          : 'relative z-20 ml-auto box-border flex w-[216px] flex-col items-end gap-4 text-right'
      }
      style={
        highContrastScrim
          ? {
              background: 'color-mix(in srgb, var(--color-canvas) 86%, transparent)',
              borderColor: 'color-mix(in srgb, var(--color-on-image) 22%, transparent)'
            }
          : undefined
      }
    >
      {weapon != null && (
        <div className="flex w-full flex-col items-end gap-2">
          <span className="text-xs font-medium text-fg-muted">최초 태초 무기</span>
          <div className="flex items-center justify-end gap-2">
            <span className="text-base font-bold tracking-heading" style={PRIMORDIAL_TEXT_STYLE}>
              {weapon.itemName}
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control border border-line-strong bg-canvas">
              <img
                src={RECAP_ASSETS.primevalWeapon}
                alt={weapon.itemName}
                width={28}
                height={28}
                style={PIXEL_ART_STYLE}
              />
            </span>
          </div>
          <div className="flex items-center justify-end gap-2 text-xs text-on-image">
            <span className="font-medium">{weapon.character.characterName}</span>
            <span className="text-fg-muted tabular-nums">{formatRecapDate(weapon.acquiredAt)}</span>
          </div>
        </div>
      )}

      <div className="h-px w-full bg-line-strong opacity-80" />

      <dl className="flex w-full flex-col gap-3">
        <div className="flex items-baseline justify-end gap-4">
          <dt className="text-xs font-medium text-fg-muted">태초 장비</dt>
          <dd className="num text-xl font-bold" style={PRIMORDIAL_TEXT_STYLE}>
            {recap.equipment.primeval.toLocaleString('ko-KR')}
          </dd>
        </div>
        <div className="flex items-baseline justify-end gap-4">
          <dt className="text-xs font-medium text-fg-muted">에픽 장비</dt>
          <dd className="num text-xl font-bold text-rarity-epic">
            {recap.equipment.epic.toLocaleString('ko-KR')}
          </dd>
        </div>
      </dl>
    </aside>
  )
}

function scrimBackground(isBright: boolean, showRecord: boolean): string {
  if (isBright) {
    return 'linear-gradient(180deg, color-mix(in srgb, var(--color-canvas) 82%, transparent) 0%, color-mix(in srgb, var(--color-canvas) 38%, transparent) 30%, color-mix(in srgb, var(--color-canvas) 54%, transparent) 66%, color-mix(in srgb, var(--color-canvas) 90%, transparent) 100%)'
  }

  if (showRecord) {
    return 'linear-gradient(180deg, color-mix(in srgb, var(--color-canvas) 76%, transparent) 0%, transparent 26%, transparent 72%, color-mix(in srgb, var(--color-canvas) 84%, transparent) 100%), linear-gradient(90deg, transparent 0%, color-mix(in srgb, var(--color-canvas) 22%, transparent) 34%, color-mix(in srgb, var(--color-canvas) 84%, transparent) 64%, color-mix(in srgb, var(--color-canvas) 94%, transparent) 100%)'
  }

  return 'linear-gradient(180deg, color-mix(in srgb, var(--color-canvas) 74%, transparent) 0%, transparent 28%, transparent 74%, color-mix(in srgb, var(--color-canvas) 82%, transparent) 100%)'
}

function SenirSprite({ phase }: { phase: Scene2Phase }): React.JSX.Element {
  if (phase === 'after') {
    return (
      <img
        src={RECAP_ASSETS.scene2SenirKneel}
        alt=""
        width={153}
        height={72}
        className="relative block h-[88px] w-auto"
        style={PIXEL_ART_STYLE}
      />
    )
  }

  if (phase === 'pause') {
    return (
      <img
        src={RECAP_ASSETS.scene2SenirBack}
        alt=""
        width={108}
        height={138}
        className="relative block h-[164px] w-auto"
        style={PIXEL_ART_STYLE}
      />
    )
  }

  return (
    <img
      src={RECAP_ASSETS.scene2Senir}
      alt=""
      width={102}
      height={129}
      className="relative block h-[152px] w-auto"
      style={PIXEL_ART_STYLE}
    />
  )
}

export function Scene2Pilot({
  phase,
  recap,
  heightMode = 'viewport'
}: {
  phase: Scene2Phase
  recap: AdventureRecapFixture
  heightMode?: RecapFrameHeight
}): React.JSX.Element {
  const isBright = phase === 'bright-contrast'
  const showRecord = phase === 'record' || isBright
  const stageTone = stageToneStyle(phase)
  const scrim = scrimBackground(isBright, showRecord)
  const objectPosition = isBright ? '50% 45%' : '50% 76%'
  const vishmaLeft = phase === 'record' ? '26%' : '36%'
  const vishmaOpacity = phase === 'pause' ? 0.86 : 1

  return (
    <RecapFrame activeChapter={isBright ? 6 : 2} heightMode={heightMode}>
      <section
        aria-label={isBright ? '천해천' : '죽음의 여신전'}
        className="relative h-full w-full"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
          style={stageTone}
        >
          <img
            src={isBright ? RECAP_ASSETS.brightSky : RECAP_ASSETS.scene2Bg}
            alt=""
            className="h-full w-full object-cover"
            style={{ objectPosition }}
          />
        </div>

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{ background: scrim }}
        />

        {!isBright && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-[14%] z-10 h-[230px]"
          >
            <div
              className="absolute bottom-0 left-[6%]"
              style={phase === 'after' ? { left: '16%' } : undefined}
            >
              <FloorContactShadow widthClass={phase === 'after' ? 'w-[128px]' : 'w-[96px]'} />
              <SenirSprite phase={phase} />
            </div>

            {phase !== 'after' && (
              <div
                className="absolute bottom-0"
                style={{ left: vishmaLeft, opacity: vishmaOpacity }}
              >
                <FloorContactShadow widthClass={phase === 'pause' ? 'w-[144px]' : 'w-[152px]'} />
                {phase === 'pause' ? (
                  <img
                    src={RECAP_ASSETS.scene2VishmaFade}
                    alt=""
                    width={172}
                    height={101}
                    className="relative block h-[124px] w-auto"
                    style={PIXEL_ART_STYLE}
                  />
                ) : (
                  <img
                    src={RECAP_ASSETS.scene2Vishma}
                    alt=""
                    width={166}
                    height={166}
                    className="relative block h-[196px] w-auto"
                    style={PIXEL_ART_STYLE}
                  />
                )}
              </div>
            )}
          </div>
        )}

        {!isBright && (
          <img
            src={RECAP_ASSETS.scene2Fg}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 z-10 w-full object-cover object-bottom"
            style={stageTone}
          />
        )}

        <div className="relative z-20 box-border flex h-full flex-col justify-between px-4 py-6 pr-8">
          <div className="flex flex-col gap-6">
            <header className="flex flex-col gap-1">
              <span className="num text-xs font-medium text-fg-muted">
                {isBright ? '06' : '02'}
              </span>
              <h1 className="m-0 text-xl font-bold tracking-heading text-on-image">
                {isBright ? '선계의 끝, 천해천' : '죽음의 여신전'}
              </h1>
            </header>

            {showRecord && (
              <div className={isBright ? 'pt-12' : 'pt-4'}>
                <Scene2RecordOverlay recap={recap} highContrastScrim={isBright} />
              </div>
            )}
          </div>

          <div className="flex items-center justify-center">
            {phase !== 'after' && (
              <span
                aria-hidden="true"
                className="flex h-6 w-6 items-center justify-center text-on-image opacity-65"
              >
                <ChevronDownIcon className="size-icon-sm" />
              </span>
            )}
          </div>
        </div>
      </section>
    </RecapFrame>
  )
}
