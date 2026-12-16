import { useState } from 'react'
import type { AdventureRecap } from '#entities/adventure-guild'
import { formatSeoulFullDateTime } from '#shared/lib/time-format'
import { recapAsset } from './scene-bitmaps'

type Records = Pick<AdventureRecap, 'firstPrimevalWeapon' | 'equipment'>

const PRIMEVAL_TEXT = {
  backgroundImage: 'var(--gradient-rarity-primordial)',
  backgroundClip: 'text',
  color: 'transparent'
}

function WeaponIcon(): React.JSX.Element | null {
  const [failed, setFailed] = useState(false)

  function hideIcon(): void {
    setFailed(true)
  }

  if (failed) {
    return null
  }

  return (
    <img
      src={recapAsset('primeval-weapon.png')}
      alt=""
      width={28}
      height={28}
      style={{ imageRendering: 'pixelated' }}
      className="shrink-0 rounded-control border border-line-strong bg-canvas"
      onError={hideIcon}
    />
  )
}

export function Scene2Records({
  firstPrimevalWeapon: weapon,
  equipment
}: Records): React.JSX.Element {
  const date =
    weapon !== null
      ? formatSeoulFullDateTime(weapon.acquiredAt).slice(0, 10).replaceAll('-', '.')
      : undefined
  const { primeval, epic } = equipment

  return (
    <aside
      aria-label="죽음의 여신전 기록"
      className="ml-auto box-border flex w-[236px] max-w-full flex-col gap-3 rounded-panel border border-line-strong bg-canvas/90 p-4 text-right tabular-nums"
    >
      {weapon !== null && (
        <div className="flex min-w-0 flex-col gap-2">
          <span className="text-xs font-medium text-fg-muted">최초 태초 무기</span>
          <div className="flex min-w-0 items-center justify-end gap-2">
            <span className="min-w-0 wrap-anywhere text-base font-bold" style={PRIMEVAL_TEXT}>
              {weapon.itemName}
            </span>
            <WeaponIcon />
          </div>
          <div className="flex flex-wrap items-baseline justify-end gap-x-2 text-xs">
            <span className="min-w-0 wrap-anywhere font-medium text-on-image">
              {weapon.character.characterName}
            </span>
            <time className="shrink-0 text-fg-muted" dateTime={weapon.acquiredAt}>
              {date}
            </time>
          </div>
        </div>
      )}

      {(primeval > 0 || epic > 0) && (
        <dl className="m-0 flex flex-col gap-2">
          {primeval > 0 && (
            <div className="flex items-baseline justify-end gap-4">
              <dt className="text-xs font-medium text-fg-muted">태초 장비</dt>
              <dd className="m-0 num text-xl font-bold" style={PRIMEVAL_TEXT}>
                {primeval.toLocaleString('ko-KR')}
              </dd>
            </div>
          )}
          {epic > 0 && (
            <div className="flex items-baseline justify-end gap-4">
              <dt className="text-xs font-medium text-fg-muted">에픽 장비</dt>
              <dd className="m-0 num text-xl font-bold text-rarity-epic">
                {epic.toLocaleString('ko-KR')}
              </dd>
            </div>
          )}
        </dl>
      )}
    </aside>
  )
}
