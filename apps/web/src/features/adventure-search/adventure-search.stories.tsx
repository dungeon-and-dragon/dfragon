import type { Meta, StoryObj } from '@storybook/react-vite'
import { AdventureNameForm } from './ui/AdventureNameForm'

const meta = {
  title: 'Patterns/모험단 검색',
  component: AdventureNameForm
} satisfies Meta<typeof AdventureNameForm>

export default meta

export const 검색전: StoryObj<typeof meta> = {
  tags: ['ui-example-adventure-search'],
  args: { initialName: '', onAdventureOpen: () => {} }
}
