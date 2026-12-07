import type { Meta, StoryObj } from '@storybook/react-vite'
import { Board } from '../Board'
import { boardParameters, boardViewport } from '../board-viewport'
import adventureEquipment1855 from './AdventureEquipment1855.html?raw'
import adventureEquipment1855States from './AdventureEquipment1855States.html?raw'

const meta = {
  title: 'Boards/모험단 장비 탭 #1855',
  component: Board,
  parameters: boardParameters,
  globals: boardViewport(1440)
} satisfies Meta<typeof Board>

export default meta

type Story = StoryObj<typeof meta>

export const AdventureEquipment1855: Story = {
  name: '모험단 장비 탭 (1~8)',
  args: { html: adventureEquipment1855 }
}

export const AdventureEquipment1855States: Story = {
  name: '모험단 장비 탭 (9~13)',
  args: { html: adventureEquipment1855States }
}
