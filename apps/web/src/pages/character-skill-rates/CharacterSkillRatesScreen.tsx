import { useMemo } from 'react'
import { learnableSkillOf, useSkillWindowCatalog } from '#entities/catalog'
import type { CharacterDetailView } from '#entities/character'
import { useCharacterDetail } from '#entities/character-detail'
import { CharacterPageHeader } from '#widgets/character-page-header'
import type { LoadedResult } from '#shared/lib/useLoadedResult'
import { LoadingLine } from '#shared/ui/LoadingLine'
import { type SkillRates, useSkillRates } from './api/useSkillRates'
import { skillRateTableRowsOf } from './lib/skill-rate-rows'
import { SkillRatesTable } from './ui/SkillRatesTable'

const TITLE = '스킬 퍼쿨'

export function CharacterSkillRatesScreen({
  serverId,
  characterId
}: {
  serverId: string
  characterId: string
}): React.JSX.Element {
  const result = useCharacterDetail(serverId, characterId)

  switch (result.status) {
    case 'loading':
      return (
        <div className="flex flex-col">
          <header className="section screen-head">
            <h1 className="screen-title">{TITLE}</h1>
          </header>
          <div aria-busy="true" className="section state state-pending">
            <LoadingLine />
            <span role="status">캐릭터 정보를 받는 중입니다.</span>
          </div>
        </div>
      )
    case 'error':
      return (
        <div className="flex flex-col">
          <header className="section screen-head">
            <h1 className="screen-title">{TITLE}</h1>
          </header>
          <div className="section">
            <p role="alert" className="state state-error">
              {result.message}
            </p>
          </div>
        </div>
      )
    case 'success':
      return <SkillRatesView detail={result.detail} />
  }
}

function SkillRatesView({ detail }: { detail: CharacterDetailView }): React.JSX.Element {
  const { character } = detail
  const skillRates = useSkillRates({
    serverId: character.serverId,
    characterId: character.characterId
  })
  const weapon =
    skillRates.status === 'success' && skillRates.value !== null ? skillRates.value.weapon : null

  return (
    <>
      <CharacterPageHeader title={TITLE} detail={detail}>
        {weapon !== null && (
          <div className="stat min-w-0 max-sm:[&_.stat-value]:text-sm">
            <span className="stat-label">무기</span>
            <span className="stat-value font-sans">{weapon}</span>
          </div>
        )}
      </CharacterPageHeader>
      <section aria-label="스킬" className="section min-w-0">
        <h2 className="section-title">스킬</h2>
        <SkillRatesContent detail={detail} skillRates={skillRates} />
      </section>
    </>
  )
}

function PendingState(): React.JSX.Element {
  return (
    <div aria-busy="true" className="state state-pending">
      <LoadingLine />
      <span role="status">퍼쿨 표를 받는 중입니다.</span>
    </div>
  )
}

function SkillRatesContent({
  detail,
  skillRates
}: {
  detail: CharacterDetailView
  skillRates: LoadedResult<SkillRates | null>
}): React.JSX.Element {
  switch (skillRates.status) {
    case 'loading':
      return <PendingState />
    case 'error':
      return (
        <p role="alert" className="state state-error">
          퍼쿨 표를 받지 못했습니다.
        </p>
      )
    case 'success':
      if (skillRates.value === null) {
        return <p className="state">퍼쿨 표가 없는 전직입니다.</p>
      }

      return <SkillRatesRows character={detail.character} skillRates={skillRates.value} />
  }
}

// 스킬 아이콘과 레벨별 SP는 스킬 탭 데이터 묶음에서 온다. 묶음을 받지 못하면 아이콘과 SP 칸만 비우고 표는 보인다.
function SkillRatesRows({
  character,
  skillRates
}: {
  character: CharacterDetailView['character']
  skillRates: SkillRates
}): React.JSX.Element {
  const catalog = useSkillWindowCatalog(character.jobName)
  const catalogValue = catalog.status === 'success' ? catalog.value : null
  const rows = useMemo(
    () =>
      skillRateTableRowsOf(skillRates.rows, (name) => {
        if (catalogValue === null) {
          return null
        }

        return learnableSkillOf(catalogValue, character, name)
      }),
    [skillRates.rows, catalogValue, character]
  )

  if (catalog.status === 'loading') {
    return <PendingState />
  }

  return <SkillRatesTable rows={rows} />
}
