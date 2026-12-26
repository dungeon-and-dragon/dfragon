import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { FavoriteStarButton } from './FavoriteStarButton'

const meta = {
  title: 'Patterns/즐겨찾기 별 버튼',
  parameters: { layout: 'padded' }
} satisfies Meta

export default meta

function FavoritePreview(): React.JSX.Element {
  const [favorite, setFavorite] = useState(false)

  function toggle(): void {
    setFavorite(!favorite)
  }

  return (
    <FavoriteStarButton
      favorite={favorite}
      label={favorite ? '즐겨찾기 해제' : '즐겨찾기에 더하기'}
      onClick={toggle}
    />
  )
}

export const 즐겨찾기: StoryObj<typeof meta> = {
  render: () => <FavoritePreview />
}
