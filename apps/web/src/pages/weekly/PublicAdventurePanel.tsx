import type { PublicAdventure } from '#entities/adventure-guild'
import { StateMessage } from '#shared/ui/StateMessage'
import { CharacterCell, CharacterMetric, NarrowStats, ScoreValue } from '#widgets/character-table'
import { ROSTER_COMPACT_ONLY, ROSTER_WIDE_ONLY } from './AdventureRosterTable'
import { characterKey } from './api/owned-management'

export function PublicAdventurePanel({
  adventure
}: {
  adventure: PublicAdventure
}): React.JSX.Element {
  return (
    <section className="site-panel">
      <div className="flex items-center gap-2 border-b border-line p-4 min-[900px]:p-3">
        <h1 className="screen-title">{adventure.adventureName}</h1>
        <span className="section-title-count">{adventure.characters.length}</span>
      </div>
      {adventure.characters.length > 0 ? (
        <div className="table-scroll @container/adventure">
          <table className="table table-fixed">
            <colgroup>
              <col />
              <col className={`w-[96px] ${ROSTER_WIDE_ONLY}`} />
              <col className={`w-[108px] ${ROSTER_WIDE_ONLY}`} />
            </colgroup>
            <thead>
              <tr>
                <th scope="col">캐릭터</th>
                <th scope="col" className={`table-num ${ROSTER_WIDE_ONLY}`}>
                  명성
                </th>
                <th scope="col" className={`table-num ${ROSTER_WIDE_ONLY}`}>
                  점수
                </th>
              </tr>
            </thead>
            <tbody>
              {adventure.characters.map((character) => (
                <tr key={characterKey(character)}>
                  <td className="py-0">
                    <CharacterCell
                      character={character}
                      stackOnCompact
                      narrowStatsClassName={ROSTER_COMPACT_ONLY}
                      narrowStats={<NarrowStats fame={character.fame} score={character.score} />}
                    />
                  </td>
                  <td className={`table-num ${ROSTER_WIDE_ONLY}`}>
                    <CharacterMetric kind="fame" value={character.fame} />
                  </td>
                  <td className={`table-num ${ROSTER_WIDE_ONLY}`}>
                    <ScoreValue score={character.score} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <StateMessage kind="empty">공개 캐릭터가 없습니다.</StateMessage>
      )}
    </section>
  )
}
