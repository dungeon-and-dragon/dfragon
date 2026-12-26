import type { CharacterFaceWindow } from '#entities/character/model/character-face'
import { CardImage } from './CardImage'

export function Portrait({
  src,
  face,
  jobName
}: {
  src: string | undefined
  face?: CharacterFaceWindow | null
  jobName?: string | null
}): React.JSX.Element {
  return (
    <div className="absolute inset-0">
      <CardImage src={src} face={face} jobName={jobName} />
    </div>
  )
}
