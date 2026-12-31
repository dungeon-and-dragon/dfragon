import type { Meta, StoryObj } from '@storybook/react-vite'
import { http } from 'msw'
import { StorySearchFrame } from '#testing/story-support/StorySearchFrame'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import { boardParameters, boardViewport } from '../board-viewport'
import { EnchantsBoard, type EnchantsBoardProps } from './EnchantsBoard'

const desktopViewport = boardViewport(1440)
const mobileViewport = boardViewport(390)

const CHARACTER_NUMBER_PATTERN = /\d+/

const characterImageHandler = http.get(
  'https://img-api.neople.co.kr/df/servers/:serverId/characters/:characterId',
  ({ params }) => {
    const raw = String(params.characterId ?? '')
    const digits = raw.match(CHARACTER_NUMBER_PATTERN)
    const number = digits !== null ? Number(digits[0]) : 1
    const imageIndex = ((Math.max(1, number) - 1) % 26) + 1
    const fileName = String(imageIndex).padStart(2, '0')

    return fetch(`./boards/adventure2978/${fileName}.png`)
  }
)

const meta = {
  id: 'boards-enchants-20261231',
  title: 'Boards/마법부여',
  tags: ['ui-reusable'],
  parameters: {
    ...boardParameters,
    publicWebTheme: true,
    msw: [todayGradeHandlers.grade(50), characterImageHandler]
  },
  args: {
    initialRole: 'dealer',
    initialTier: '종결',
    initialCharacterId: null,
    initialPickerOpen: false,
    initialExpanded: [],
    initialTierOverrides: {}
  },
  globals: desktopViewport,
  render: (args) => (
    <StorySearchFrame path="/lab/enchants">
      <EnchantsBoard {...args} />
    </StorySearchFrame>
  )
} satisfies Meta<EnchantsBoardProps>

export default meta

type Story = StoryObj<typeof meta>

export const Desktop: Story = {
  name: 'PC 종결 확정'
}

export const DesktopPickerOpen: Story = {
  name: 'PC 캐릭터 선택 팝업 확정',
  args: {
    initialPickerOpen: true,
    initialCharacterId: 'cain/story-character-1'
  }
}

export const DesktopCharacter: Story = {
  name: 'PC 캐릭터 불러오기 확정',
  args: {
    initialCharacterId: 'cain/story-character-1',
    initialTier: '종결'
  }
}

export const DesktopCustomized: Story = {
  name: 'PC 견적 조정과 후보 펼침 확정',
  args: {
    initialRole: 'dealer',
    initialTier: '종결',
    initialExpanded: ['TITLE'],
    initialExcluded: ['CREATURE'],
    initialTierOverrides: { EARRING: '준종결' }
  }
}

export const DesktopSemi: Story = {
  name: 'PC 준종결 확정',
  args: {
    initialRole: 'dealer',
    initialTier: '준종결',
    initialExpanded: ['WEAPON']
  }
}

export const Mobile: Story = {
  name: '모바일 종결 확정',
  globals: mobileViewport
}

export const MobilePickerOpen: Story = {
  name: '모바일 캐릭터 선택 팝업 확정',
  globals: mobileViewport,
  args: {
    initialPickerOpen: true,
    initialCharacterId: 'cain/story-character-1'
  }
}

export const MobileCharacter: Story = {
  name: '모바일 캐릭터 불러오기 확정',
  globals: mobileViewport,
  args: {
    initialCharacterId: 'cain/story-character-1',
    initialTier: '종결'
  }
}

export const MobileCustomized: Story = {
  name: '모바일 견적 조정과 후보 펼침 확정',
  globals: mobileViewport,
  args: {
    initialRole: 'dealer',
    initialTier: '종결',
    initialExpanded: ['TITLE'],
    initialExcluded: ['CREATURE'],
    initialTierOverrides: { EARRING: '준종결' }
  }
}
