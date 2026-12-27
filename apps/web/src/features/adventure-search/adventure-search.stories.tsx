import type { Meta, StoryObj } from '@storybook/react-vite'
import { useRecentAdventureStore } from './model/useRecentAdventureStore'
import { AdventureNameForm } from './ui/AdventureNameForm'

const meta = {
  title: 'Patterns/모험단 검색',
  parameters: { publicWebTheme: true },
  component: AdventureNameForm
} satisfies Meta<typeof AdventureNameForm>

export default meta

export const 검색전: StoryObj<typeof meta> = {
  tags: ['ui-example-adventure-search'],
  args: { initialName: '', onAdventureOpen: () => {} }
}

export const 검색후: StoryObj<typeof meta> = {
  args: { initialName: '모험단1', onAdventureOpen: () => {} }
}

export const 최근본모험단: StoryObj<typeof meta> = {
  tags: ['ui-example-recent-adventure-search'],
  args: { initialName: '', onAdventureOpen: () => {} },
  beforeEach: () => {
    const { recentAdventures } = useRecentAdventureStore.getState()
    useRecentAdventureStore.setState({
      recentAdventures: Array.from({ length: 7 }, (_, index) => `모험단${index + 1}`)
    })

    return () => useRecentAdventureStore.setState({ recentAdventures })
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('searchbox', { name: '모험단 이름' }))
  }
}
