import { StateMessage } from '#shared/ui/StateMessage'
import { DungeonLifeView } from './DungeonLifeView'
import { useDungeonLife } from './useDungeonLife'

export function DungeonLifePage() {
  const query = useDungeonLife()

  if (query.isPending) {
    return <StateMessage kind="pending">던전앤라이프 조회 중</StateMessage>
  }

  if (query.data) {
    return <DungeonLifeView catalog={query.data} />
  }

  if (query.isError) {
    return <StateMessage kind="error">던전앤라이프 데이터를 불러오지 못했습니다.</StateMessage>
  }

  return <StateMessage kind="empty">등록된 던전앤라이프 데이터가 없습니다.</StateMessage>
}
