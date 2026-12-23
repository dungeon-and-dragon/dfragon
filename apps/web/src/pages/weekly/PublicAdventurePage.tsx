import { getRouteApi } from '@tanstack/react-router'
import { StateMessage } from '#shared/ui/StateMessage'
import { PublicAdventurePanel } from './PublicAdventurePanel'
import { usePublicAdventure } from './usePublicAdventure'

const route = getRouteApi('/adventures/public/$adventureId')

export function PublicAdventurePage(): React.JSX.Element {
  const { adventureId } = route.useParams()

  return <PublicAdventureScreen adventureId={adventureId} />
}

export function PublicAdventureScreen({ adventureId }: { adventureId: string }): React.JSX.Element {
  const { data, error, fetchStatus } = usePublicAdventure(adventureId)

  if (fetchStatus !== 'idle') {
    return <StateMessage kind="pending">공개 목록 확인 중</StateMessage>
  }

  if (error !== null || data === undefined) {
    return <StateMessage kind="error">공개 모험단을 조회하지 못했습니다.</StateMessage>
  }

  return (
    <div className="site-panels">
      <PublicAdventurePanel adventure={data} />
    </div>
  )
}
