import { useState } from 'react'
import type { AdventureRecap } from '#entities/adventure-guild'
import { formatSeoulFullDateTime } from '#shared/lib/time-format'
import { recapAsset } from './scene-bitmaps'

type Records = Pick<AdventureRecap, 'firstPrimevalWeapon' | 'equipment'>

const DISPLAY_SHADOW = {
  filter: 'drop-shadow(0 4px 18px rgb(from var(--color-canvas) 0 0 0 / 70%))'
}
const PRIMEVAL_TEXT = {
  ...DISPLAY_SHADOW,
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
      className="shrink-0"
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
    <aside aria-label="죽음의 여신전 기록" className="flex flex-1 flex-col justify-center gap-8">
      {weapon !== null && (
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex items-center gap-2 text-sm font-medium text-fg-muted">
            <WeaponIcon />
            최초 태초 무기
          </div>
          <span
            className="wrap-anywhere text-display font-bold tracking-display"
            style={PRIMEVAL_TEXT}
          >
            {weapon.itemName}
          </span>
          <div
            className="flex flex-wrap items-baseline gap-x-2 gap-y-1"
            style={{ textShadow: '0 2px 4px var(--color-canvas)' }}
          >
            <span className="min-w-0 wrap-anywhere text-base font-semibold text-on-image">
              {weapon.character.characterName}
            </span>
            <time className="num shrink-0 text-sm text-fg-muted" dateTime={weapon.acquiredAt}>
              {date}
            </time>
          </div>
        </div>
      )}

      {(primeval > 0 || epic > 0) && (
        <dl className="m-0 flex flex-wrap gap-x-12 gap-y-4">
          {primeval > 0 && (
            <div>
              <dt className="text-xs font-medium text-fg-muted">태초 장비</dt>
              <dd className="m-0 num text-display font-bold tracking-display" style={PRIMEVAL_TEXT}>
                {primeval.toLocaleString('ko-KR')}
              </dd>
            </div>
          )}
          {epic > 0 && (
            <div>
              <dt className="text-xs font-medium text-fg-muted">에픽 장비</dt>
              <dd
                className="m-0 num text-display font-bold tracking-display text-rarity-epic"
                style={DISPLAY_SHADOW}
              >
                {epic.toLocaleString('ko-KR')}
              </dd>
            </div>
          )}
        </dl>
      )}
    </aside>
  )
}
