import apocalypse from '#shared/assets/clear-content-backgrounds/apocalypse.webp'
import diregie from '#shared/assets/clear-content-backgrounds/diregie.webp'
import inae from '#shared/assets/clear-content-backgrounds/inae.webp'
import nightmare from '#shared/assets/clear-content-backgrounds/nightmare.webp'
import venus from '#shared/assets/clear-content-backgrounds/venus.webp'
import season10 from '#shared/assets/season-raid-backgrounds/season-10.webp'
import season11 from '#shared/assets/season-raid-backgrounds/season-11.webp'

export type ClearContentBackground = Readonly<{ image: string; position: string }>

// 세로 카드는 그림 높이를 카드에 맞춰 가로 띠만 보이므로 가로 위치만 효과가 있다.
const DEFAULT_POSITION = 'center 20%'

// 각인된 악몽 그림은 왼쪽이 디레지에, 오른쪽이 아스타로스라 아스타로스 카드는 오른쪽을 잡는다.
const BACKGROUND_POSITIONS = new Map<string, string>([['engraved-nightmare-2', '85% center']])

// 같은 레이드의 일반과 하드는 같은 그림을 쓴다. 나벨과 미카엘라는 시즌 배경과 같은 원본이다.
const CLEAR_CONTENT_BACKGROUNDS = new Map<string, string>([
  ['nabel-normal', season10],
  ['nabel-hard', season10],
  ['inae-twilight', inae],
  ['diregie-normal', diregie],
  ['diregie-hard', diregie],
  ['michaela-normal', season11],
  ['michaela-hard', season11],
  ['engraved-nightmare-1', nightmare],
  ['engraved-nightmare-2', nightmare],
  ['legion-apocalypse', apocalypse],
  ['legion-venus', venus]
])

export function findClearContentBackground(contentId: string): ClearContentBackground | undefined {
  const image = CLEAR_CONTENT_BACKGROUNDS.get(contentId)

  if (image === undefined) {
    return undefined
  }

  const position = BACKGROUND_POSITIONS.get(contentId) ?? DEFAULT_POSITION

  return { image, position }
}
