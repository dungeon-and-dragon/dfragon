import { HeartIcon, IconButton } from '@dfragon/ui'
import { useFavoriteCharacterStore } from '#features/favorite-character/model/useFavoriteCharacterStore'
import { type CharacterDisplay, isSameCharacter } from '#entities/character'
import { FavoriteStarButton } from '#shared/ui/FavoriteStarButton'

export function FavoriteToggle({
  character,
  icon = 'heart',
  onToggle
}: {
  character: CharacterDisplay
  icon?: 'heart' | 'star'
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

  if (icon === 'star') {
    return <FavoriteStarButton favorite={favorite} label={label} onClick={toggle} />
  }

  return (
    <IconButton
      size="sm"
      aria-label={label}
      icon={<HeartIcon filled={favorite} className={favorite ? 'text-fg' : undefined} />}
      onClick={toggle}
    />
  )
}
