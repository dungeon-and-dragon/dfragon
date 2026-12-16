import { Button, Switch } from '@dfragon/ui'
import type { CSSProperties } from 'react'
import { useState } from 'react'
import neopleOpenApiGrayLogo from '#shared/assets/neople-open-api-gray.png'
import { ChapterRail, RecapFrame, type RecapFrameHeight } from './RecapFrame'
import { type AdventureRecapFixture, RECAP_ASSETS, formatRecapDate } from './recap2761.fixture'

const NEOPLE_API_URL = 'https://developers.neople.co.kr'

const PIXEL_ART_STYLE: CSSProperties = {
  imageRendering: 'pixelated'
}

const PRIMORDIAL_TEXT_STYLE: CSSProperties = {
  backgroundImage: 'var(--gradient-rarity-primordial)',
  WebkitBackgroundClip: 'text',
  backgroundClip: 'text',
  color: 'transparent'
}

const SERIA_SILHOUETTE_STYLE: CSSProperties = {
  imageRendering: 'pixelated',
  filter:
    'brightness(0.12) contrast(1.35) drop-shadow(0 0 1px color-mix(in srgb, var(--color-on-image) 72%, transparent)) drop-shadow(-2px -2px 8px color-mix(in srgb, var(--color-rarity-primordial-end) 48%, transparent))'
}

function ConstellationSky(): React.JSX.Element {
  return (
    <div className="relative h-[300px] w-full overflow-hidden border-b border-line">
      <img
        src={RECAP_ASSETS.scene7Stars}
        alt=""
        aria-hidden="true"
        className="absolute inset-0 h-full w-full object-cover object-top"
      />
      <img
        src={RECAP_ASSETS.scene7Sky}
        alt=""
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-[180px] w-full object-cover object-bottom opacity-65 mix-blend-screen"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, color-mix(in srgb, var(--color-canvas) 62%, transparent) 0%, transparent 32%, color-mix(in srgb, var(--color-canvas) 35%, transparent) 72%, var(--color-canvas) 100%)'
        }}
      />

      <img
        src={RECAP_ASSETS.scene7Moon}
        alt=""
        aria-hidden="true"
        width={62}
        height={62}
        className="pointer-events-none absolute top-8 right-8 h-12 w-12 opacity-90"
        style={PIXEL_ART_STYLE}
      />

      <svg
        aria-hidden="true"
        viewBox="0 0 375 180"
        className="pointer-events-none absolute inset-x-0 top-6 h-[180px] w-full opacity-75"
      >
        <g
          fill="none"
          stroke="var(--color-on-image)"
          strokeOpacity="0.32"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        >
          <polyline points="54,108 104,76 158,88 214,56 266,74 308,48" />
          <line x1="158" y1="88" x2="188" y2="122" />
        </g>
        <g fill="var(--color-on-image)">
          <circle cx="54" cy="108" r="2" />
          <circle cx="104" cy="76" r="2.5" />
          <circle cx="158" cy="88" r="2" />
          <circle cx="214" cy="56" r="3" />
          <circle cx="266" cy="74" r="2" />
          <circle cx="308" cy="48" r="2" />
          <circle cx="188" cy="122" r="1.5" fillOpacity="0.7" />
        </g>
      </svg>

      <header className="relative z-10 flex flex-col gap-1 px-4 pt-6 pr-8">
        <span className="num text-xs font-medium text-fg-muted">07</span>
        <h1 className="m-0 text-xl font-bold tracking-heading text-on-image">그 뒤의 세계</h1>
      </header>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-1/2 z-10 -translate-x-1/2"
      >
        <img
          src={RECAP_ASSETS.scene7Seria}
          alt=""
          width={38}
          height={110}
          className="block h-[138px] w-auto"
          style={SERIA_SILHOUETTE_STYLE}
        />
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-6"
        style={{
          background:
            'linear-gradient(180deg, transparent 0%, color-mix(in srgb, var(--color-canvas) 82%, transparent) 100%)'
        }}
      />
      <ChapterRail activeChapter={7} />
    </div>
  )
}

export function RecapSummaryCard({
  recap,
  hideAdventureName
}: {
  recap: AdventureRecapFixture
  hideAdventureName: boolean
}): React.JSX.Element {
  const weapon = recap.firstPrimevalWeapon
  const representative = recap.representativeCharacter

  return (
    <article
      aria-label="시즌 결산 카드"
      className="relative overflow-hidden rounded-panel border border-line-strong bg-surface"
    >
      <div className="relative overflow-hidden border-b border-line px-4 py-4">
        <img
          src={RECAP_ASSETS.scene7Stars}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-50"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, color-mix(in srgb, var(--color-canvas) 65%, transparent) 0%, color-mix(in srgb, var(--color-surface) 92%, transparent) 100%)'
          }}
        />
        <div className="relative z-10 flex items-end justify-between gap-3">
          <div className="flex flex-col gap-1">
            <span className="text-2xs font-medium text-fg-muted tabular-nums">
              시즌 10, 시즌 11
            </span>
            <h2 className="m-0 text-xl font-bold tracking-heading text-on-image">
              {hideAdventureName ? '모험단' : recap.adventureName}
            </h2>
          </div>
          <span className="text-xs font-medium text-fg-muted tabular-nums">
            캐릭터 {recap.characterCount}명
          </span>
        </div>
      </div>

      <div className="flex flex-col px-4">
        {representative != null && (
          <div className="flex items-center justify-between gap-3 border-t border-line py-3 first:border-t-0">
            <div className="flex flex-col gap-1">
              <span className="text-2xs text-fg-muted">대표 캐릭터</span>
              <span className="text-sm font-semibold text-on-image">
                {representative.characterName}
              </span>
            </div>
            {representative.fame != null && (
              <div className="flex flex-col items-end gap-1">
                <span className="text-2xs text-fg-muted">명성</span>
                <span className="num text-sm font-semibold text-game-fame">
                  {representative.fame.toLocaleString('ko-KR')}
                </span>
              </div>
            )}
          </div>
        )}

        {weapon != null && (
          <div className="flex items-center justify-between gap-3 border-t border-line py-3 first:border-t-0">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control border border-line-strong bg-canvas">
                <img
                  src={RECAP_ASSETS.primevalWeapon}
                  alt={weapon.itemName}
                  width={28}
                  height={28}
                  style={PIXEL_ART_STYLE}
                />
              </span>
              <div className="flex flex-col gap-1">
                <span className="text-2xs text-fg-muted">최초 태초 무기</span>
                <span className="text-sm font-semibold" style={PRIMORDIAL_TEXT_STYLE}>
                  {weapon.itemName}
                </span>
              </div>
            </div>
            <div className="flex flex-col items-end gap-1 text-xs">
              <span className="text-on-image">{weapon.character.characterName}</span>
              <span className="text-2xs text-fg-muted tabular-nums">
                {formatRecapDate(weapon.acquiredAt)}
              </span>
            </div>
          </div>
        )}

        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-line py-3">
          <div className="flex items-baseline justify-between gap-2">
            <dt className="text-xs text-fg-muted">태초 장비</dt>
            <dd className="num text-base font-bold" style={PRIMORDIAL_TEXT_STYLE}>
              {recap.equipment.primeval.toLocaleString('ko-KR')}
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <dt className="text-xs text-fg-muted">에픽 장비</dt>
            <dd className="num text-base font-bold text-rarity-epic">
              {recap.equipment.epic.toLocaleString('ko-KR')}
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <dt className="text-xs text-fg-muted">태초 서약</dt>
            <dd className="num text-base font-bold" style={PRIMORDIAL_TEXT_STYLE}>
              {recap.oaths.primeval.toLocaleString('ko-KR')}
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <dt className="text-xs text-fg-muted">에픽 서약</dt>
            <dd className="num text-base font-bold text-rarity-epic">
              {recap.oaths.epic.toLocaleString('ko-KR')}
            </dd>
          </div>
        </dl>

        <div className="flex flex-col gap-2 border-t border-line py-3">
          <span className="text-2xs font-medium text-fg-muted">콘텐츠 클리어</span>
          <dl className="flex flex-col gap-2">
            {recap.contents.map((content) => (
              <div key={content.name} className="flex items-baseline justify-between gap-2 text-xs">
                <dt className="text-fg">{content.name}</dt>
                <dd className="flex items-baseline gap-2 tabular-nums">
                  <span className="font-semibold text-on-image">
                    <span className="num">{content.total.toLocaleString('ko-KR')}</span>회
                  </span>
                  {content.kind === 'raid' && content.hard > 0 && (
                    <span className="text-2xs text-fg-muted">
                      하드 <span className="num">{content.hard.toLocaleString('ko-KR')}</span>회
                    </span>
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <footer className="flex items-center justify-between border-t border-line py-3 text-2xs text-fg-subtle">
          <span className="font-semibold text-fg-muted">DFragon</span>
          <span className="tabular-nums">2025, 2026</span>
        </footer>
      </div>
    </article>
  )
}

function NeopleFooter(): React.JSX.Element {
  return (
    <footer aria-label="Neople 오픈 API" className="flex items-center justify-center pt-4 pb-2">
      <a
        href={NEOPLE_API_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="block focus-ring"
      >
        <img src={neopleOpenApiGrayLogo} alt="Neople 오픈 API" width={86} height={24} />
      </a>
    </footer>
  )
}

export function Scene7Epilogue({
  recap,
  initialHideAdventureName = false,
  cardOnly = false,
  heightMode = 'scroll'
}: {
  recap: AdventureRecapFixture
  initialHideAdventureName?: boolean
  cardOnly?: boolean
  heightMode?: RecapFrameHeight
}): React.JSX.Element {
  const [hideAdventureName, setHideAdventureName] = useState(initialHideAdventureName)

  return (
    <RecapFrame heightMode={heightMode}>
      <div className="flex min-h-full flex-col bg-canvas">
        {!cardOnly && <ConstellationSky />}

        <main className="flex flex-1 flex-col gap-4 px-4 py-6">
          <RecapSummaryCard recap={recap} hideAdventureName={hideAdventureName} />

          <div className="flex flex-col gap-3 pt-1">
            <div className="flex items-center justify-between rounded-control border border-line bg-surface px-4 py-3">
              <span className="text-sm font-medium text-fg">모험단명 숨김</span>
              <Switch
                aria-label="모험단명 숨김"
                checked={hideAdventureName}
                onCheckedChange={setHideAdventureName}
              />
            </div>

            <div className="flex flex-col [&>.btn]:w-full">
              <Button type="button" variant="primary" size="lg">
                PNG 저장
              </Button>
            </div>
          </div>

          <NeopleFooter />
        </main>
      </div>
    </RecapFrame>
  )
}
