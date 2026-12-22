import { type CharacterFaceWindow, HUD_FACE_SIZE, portraitAnchorOf } from '#entities/character'

export { type PortraitAnchor, portraitAnchorOf } from '#entities/character'

export function portraitFaceWindowOf(jobName: string | null): CharacterFaceWindow | null {
  const anchor = portraitAnchorOf(jobName)
  if (anchor === null) {
    return null
  }

  return { ...anchor, width: HUD_FACE_SIZE, height: HUD_FACE_SIZE }
}
