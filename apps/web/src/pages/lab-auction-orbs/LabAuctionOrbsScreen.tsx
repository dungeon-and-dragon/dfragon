import { EnchantLines, enchantLabelsForDisplay } from '#entities/character'
import { AuctionCardPrice } from '#entities/item'
import { StateMessage } from '#shared/ui/StateMessage'
import type { VerifiedAdventure } from '#widgets/verified-adventure'
import { available, CONTENTS, type OrbSelection, useCatalog } from './auction-orbs'
import { OrbPicker } from './components/OrbPicker'
import { OrbTable } from './OrbTable'
import './lab-auction-orbs.css'

type Props = VerifiedAdventure & {
  selection: OrbSelection | null
  onSelect: (selection: OrbSelection) => void
}

export function LabAuctionOrbsScreen({
  adventureId,
  owner,
  characters,
  preserveRosterOrder,
  rosterMessage,
  selection,
  onSelect
}: Props) {
  const refreshScope = owner ? `owned:${adventureId}` : `public:${adventureId}`
  const catalog = useCatalog(characters !== undefined || rosterMessage !== undefined)
  const rosterStatus =
    rosterMessage ??
    (characters === undefined && <StateMessage kind="pending">모험단 조회 중</StateMessage>)

  if (catalog.status === 'loading') {
    if (rosterStatus) {
      return rosterStatus
    }

    return <StateMessage kind="pending">보주 목록을 받는 중</StateMessage>
  }

  if (catalog.status === 'error') {
    return <StateMessage kind="error">보주 목록을 받지 못했습니다.</StateMessage>
  }

  const dungeons = CONTENTS.map(({ value, label }) => {
    const orbs = catalog.value.orbs.filter((orb) => available(orb, value))

    return { value, label, orbs }
  }).filter(({ orbs }) => orbs.length > 0)
  const defaultDungeon = dungeons.find(({ value }) => value === 'diregie') ?? dungeons[0]

  if (defaultDungeon === undefined) {
    return <StateMessage kind="empty">등록된 보주가 없습니다.</StateMessage>
  }

  const selectedOrb = dungeons
    .find(({ value }) => value === selection?.content)
    ?.orbs.find(({ id }) => id === selection?.orbId)
  const orb = selectedOrb ?? defaultDungeon.orbs[0]
  const effect = orb.effect
  const options =
    effect !== null ? enchantLabelsForDisplay(effect.display, effect.skillLevel, orb.role) : []

  return (
    <div className="auction-orbs-layout">
      <h1 className="sr-only">마부 현황</h1>
      <OrbPicker
        dungeons={dungeons}
        initialDungeon={defaultDungeon.value}
        selection={selectedOrb ? selection : null}
        selectedOrb={selectedOrb}
        onSelect={onSelect}
      />
      <section
        aria-label="보주 비교"
        className="auction-orbs-results"
        data-selected={selectedOrb !== undefined}
      >
        <div className="auction-orbs-summary">
          <div className="min-w-0">
            <h2 className="auction-orbs-title m-0 mb-1 text-xl font-semibold">{orb.name}</h2>
            {effect === null ? (
              <span className="text-xs text-fg-warning">카드 정보 미확인</span>
            ) : (
              <EnchantLines options={options} />
            )}
          </div>
          <AuctionCardPrice unitPrice={orb.unitPrice} />
        </div>
        {selection !== null && selectedOrb !== undefined ? (
          <OrbTable
            key={`${adventureId}:${selection.content}:${orb.id}:${effect?.id}`}
            refreshScope={refreshScope}
            orb={selectedOrb}
            content={selection.content}
            characters={characters ?? []}
            preserveRosterOrder={preserveRosterOrder}
            rosterMessage={rosterStatus}
          />
        ) : (
          rosterStatus
        )}
      </section>
    </div>
  )
}
