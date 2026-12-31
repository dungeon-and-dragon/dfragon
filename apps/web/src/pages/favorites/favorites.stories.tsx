import type { Meta, StoryObj } from '@storybook/react-vite'
import { StoryRoute } from '#testing/story-support/StoryRoute'
import { useFavoriteCharacterStore } from '#features/favorite-character'
import { storyFavoriteCharacters } from '#features/favorite-character/api/favorite-characters.fixture'
import { FavoritesPage } from './FavoritesPage'

const meta = {
  component: FavoritesPage,
  title: 'Screens/즐겨찾기',
  parameters: { layout: 'fullscreen' },
  render: () => <StoryRoute path="/favorites" />
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const 즐겨찾기: Story = {
  beforeEach: () => {
    useFavoriteCharacterStore.setState({ favoriteCharacters: storyFavoriteCharacters })
  }
}

export const 비어있음: Story = {
  beforeEach: () => {
    useFavoriteCharacterStore.setState({ favoriteCharacters: [] })
  }
}
