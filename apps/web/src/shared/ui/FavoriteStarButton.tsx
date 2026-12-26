import { IconButton } from '@dfragon/ui'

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

function StarIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="1em"
      height="1em"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={1}
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path
        vectorEffect="non-scaling-stroke"
        d="M12 2 15.1 8.3 22 9.3 17 14.2 18.2 21 12 17.8 5.8 21 7 14.2 2 9.3 8.9 8.3Z"
      />
    </svg>
  )
}
