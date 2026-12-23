import { Link } from '@tanstack/react-router'
import { StateMessage } from '#shared/ui/StateMessage'
import type { AdventureGroup } from './api/useOwnedManagement'
import { requiresVerification } from './owned-roster'

export function GroupStatus({ group }: { group: AdventureGroup }): React.JSX.Element | null {
  const { adventure, rosterError, weeklyError, roster } = group
  const name = adventure.alias ?? adventure.adventureName

  if (requiresVerification(group)) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
        <span className="text-sm font-semibold">{name}</span>
        <Link
          to="/account/adventure-verification"
          search={{ adventureId: adventure.adventureId }}
          className="btn btn-secondary btn-sm"
        >
          재인증
        </Link>
      </div>
    )
  }

  if (rosterError != null) {
    return <StateMessage kind="error">{`${name} 캐릭터를 조회하지 못했습니다.`}</StateMessage>
  }

  if (roster === undefined) {
    return <StateMessage kind="pending">{`${name} 캐릭터 확인 중`}</StateMessage>
  }

  if (roster.characters.length === 0) {
    return <StateMessage kind="empty">{`${name}에 캐릭터가 없습니다.`}</StateMessage>
  }

  if (weeklyError != null) {
    return <StateMessage kind="error">{`${name} 주간 현황을 조회하지 못했습니다.`}</StateMessage>
  }

  return null
}
