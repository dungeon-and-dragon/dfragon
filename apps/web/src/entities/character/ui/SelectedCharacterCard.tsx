import { CloseIcon, ExternalLinkIcon, IconButton } from '@dfragon/ui'
import { type Ref, useId } from 'react'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { NEW_TAB_LINK } from '#shared/lib/navigation'
import type { CharacterDetailView } from '#entities/character/model/character-detail-view'
import { CharacterSummary } from './CharacterSummary'

export function SelectedCharacterCard({
  detail,
  onClear,
  linkRef
}: {
  detail: CharacterDetailView
  onClear: () => void
  linkRef?: Ref<HTMLAnchorElement>
}): React.JSX.Element {
  const summaryId = useId()
  const { character } = detail
  const name = character.characterName?.trim()
  const detailHref = `/c/${encodeURIComponent(character.serverId)}/${encodeURIComponent(character.characterId)}`

  return (
    <div className="flex min-w-0 items-center gap-x-1 rounded-panel border border-line-input bg-canvas pe-1 max-[360px]:gap-x-0 max-[360px]:pe-0">
      <a
        ref={linkRef}
        href={detailHref}
        {...NEW_TAB_LINK}
        aria-label={name ? `${name} 캐릭터 상세 (새 탭)` : '캐릭터 상세 (새 탭)'}
        aria-describedby={summaryId}
        data-clarity-mask="true"
        className="box-border flex min-h-[56px] min-w-0 flex-1 items-center rounded-panel py-1 ps-2 text-fg no-underline transition-colors focus-ring-inset hover:bg-inset max-[360px]:ps-1"
      >
        <span id={summaryId} className="flex min-w-0 grow items-center gap-2 max-[375px]:gap-1">
          <CharacterSummary
            character={{
              ...character,
              characterName: name || MISSING_VALUE,
              role: detail.card?.role ?? null
            }}
            afterName={
              <ExternalLinkIcon
                aria-hidden="true"
                className="size-icon-sm shrink-0 text-fg-muted"
              />
            }
          />
        </span>
      </a>
      <IconButton
        type="button"
        size="md"
        aria-label="해제"
        icon={<CloseIcon className="size-icon-sm" />}
        onClick={onClear}
      />
    </div>
  )
}
