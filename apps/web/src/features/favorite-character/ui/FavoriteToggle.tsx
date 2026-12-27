import { useFavoriteCharacterStore } from '#features/favorite-character/model/useFavoriteCharacterStore'
import { type CharacterDisplay, isSameCharacter } from '#entities/character'
import { FavoriteStarButton } from '#shared/ui/FavoriteStarButton'

export function FavoriteToggle({
  character,
  onToggle
}: {
  character: CharacterDisplay
  onToggle?: () => void
}): React.JSX.Element {
  const favorite = useFavoriteCharacterStore((state) =>
    state.favoriteCharacters.some((saved) => isSameCharacter(saved, character))
  )
  const addFavoriteCharacter = useFavoriteCharacterStore((state) => state.addFavoriteCharacter)
  const removeFavoriteCharacter = useFavoriteCharacterStore(
    (state) => state.removeFavoriteCharacter
  )

  function toggle(): void {
    if (favorite) {
      removeFavoriteCharacter(character)
    } else {
      addFavoriteCharacter(character)
    }
    onToggle?.()
  }

  const label = favorite ? '즐겨찾기 해제' : '즐겨찾기에 더하기'

  return <FavoriteStarButton favorite={favorite} label={label} onClick={toggle} />
}
