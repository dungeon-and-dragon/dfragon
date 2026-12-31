import { IconButton, StarIcon } from '@dfragon/ui'

export function FavoriteStarButton({
  favorite,
  label,
  onClick
}: {
  favorite: boolean
  label: string
  onClick: () => void
}): React.JSX.Element {
  return (
    <IconButton
      type="button"
      size="sm"
      aria-label={label}
      pressed={favorite}
      data-pressed-indicator="icon"
      icon={<StarIcon filled={favorite} />}
      onClick={onClick}
    />
  )
}
