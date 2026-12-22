import type { CharacterFaceWindow } from '#entities/character/model/character-face'
import { CardImage } from './CardImage'

export function Portrait({
  src,
  face,
  mobileJobName
}: {
  src: string | undefined
  face?: CharacterFaceWindow | null
  mobileJobName?: string | null
}): React.JSX.Element {
  return (
    <div className="absolute inset-0">
      <CardImage src={src} face={face} mobileJobName={mobileJobName} />
    </div>
  )
}
