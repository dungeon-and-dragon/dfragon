import type { Meta, StoryObj } from '@storybook/react-vite'
import { ENCHANT_GRADE_SLOTS } from '@dfragon/lib/enchant-grades'
import { http, HttpResponse } from 'msw'
import { storySearchedCharacters } from '#pages/character-search/api/character-search.fixture'
import { characterSearchHandlers } from '#pages/character-search/api/character-search.handlers'
import { StorySearchFrame } from '#testing/story-support/StorySearchFrame'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import { adventureHandlers } from '#widgets/verified-adventure/api/verified-adventure.handlers'
import { bufferComparisonHandlers, comparisonHandlers } from './api/enchant-comparison.handlers'
import { characterHandlers } from './api/enchant-character.handlers'
import { itemDetailHandlers } from '#widgets/item-tooltip/api/item-detail.handlers'
import { LAB_ITEM_ICON_PATH, labItemsFixture } from './api/lab-items.fixture'
import type { LabItemsResponse } from './api/useLabItems'
import { CATEGORY_NAMES } from './enchant-quote'
import { accessoryDetailHandlers, LAB_ITEMS_URL, labItemsHandlers } from './api/lab-items.handlers'
import { LabEnchantsPage } from './LabEnchantsPage'

const meta = {
  title: 'Screens/실험실 마법부여',
  parameters: { layout: 'fullscreen', publicWebTheme: true }
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

function Screen(): React.JSX.Element {
  return (
    <StorySearchFrame path="/lab/enchants">
      <LabEnchantsPage />
    </StorySearchFrame>
  )
}

const [, portrait] = characterSearchHandlers(storySearchedCharacters(14))

function fullQuote(): LabItemsResponse {
  const groups: LabItemsResponse['groups'] = [...labItemsFixture.items.groups]
  for (const category of ENCHANT_GRADE_SLOTS) {
    if (category === 'JACKET' || category === 'WEAPON') {
      continue
    }
    for (const role of ['dealer', 'buffer'] as const) {
      const slot = CATEGORY_NAMES[category]
      const option =
        role === 'dealer'
          ? { name: '최종 데미지 증가', value: '3%' }
          : { name: '지능', value: '210' }
      groups.push({
        category,
        role,
        tier: '종결',
        items: [
          {
            itemName: `합성 ${slot} 보주`,
            itemId: null,
            itemRarity: '레전더리',
            iconPath: LAB_ITEM_ICON_PATH,
            fame: 221,
            description: null,
            unitPrice: 1_750_000,
            checkedAt: null,
            cost: null,
            tooltip: {
              typeDetail: null,
              availableLevel: null,
              fame: 221,
              card: {
                slots: [slot],
                enchants: [{ upgrade: 0, status: [option], reinforceSkill: [] }]
              }
            }
          }
        ]
      })
    }
  }

  return { groups }
}

export const 마법부여: Story = {
  parameters: {
    msw: [
      todayGradeHandlers.grade(50),
      portrait,
      http.get(LAB_ITEMS_URL, () => HttpResponse.json(fullQuote())),
      labItemsHandlers.currencyIcon,
      labItemsHandlers.itemIcon,
      ...accessoryDetailHandlers,
      itemDetailHandlers.detail,
      adventureHandlers.member,
      adventureHandlers.single,
      ...characterHandlers
    ]
  },
  render: () => <Screen />
}

export const 후보선택: Story = {
  ...마법부여,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const trigger = await canvas.findByRole('button', { name: '무기 후보 3개' })
    await userEvent.click(trigger)
    if (trigger.getAttribute('aria-haspopup') === 'dialog') {
      const sheet = canvasElement.ownerDocument.querySelector('[role="dialog"]')
      if (!sheet?.textContent.includes('동일 성능 3개')) {
        throw new Error('무기 후보 시트에서 동일 성능 3개를 찾지 못했습니다.')
      }

      return
    }

    await canvas.findByText('동일 성능 3개')
  }
}

export const 캐릭터불러오기: Story = {
  ...마법부여,
  tags: ['ui-example-enchant-roster'],
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: '전체 서버 캐릭터 불러오기' }))
  }
}

async function selectCharacter(page: Document, name: string) {
  const deadline = performance.now() + 3000
  while (performance.now() < deadline) {
    const cards = page.querySelectorAll<HTMLButtonElement>('[role="dialog"] li button')
    const character = [...cards].find((card) => card.textContent.includes(name))
    if (character) {
      return character
    }

    await new Promise<void>((resolve) => setTimeout(resolve, 50))
  }

  throw new Error('모험단 캐릭터를 찾지 못했습니다.')
}

async function loadCharacter(
  { canvas, userEvent, canvasElement }: Parameters<NonNullable<Story['play']>>[0],
  name: string
) {
  await userEvent.click(await canvas.findByRole('button', { name: '전체 서버 캐릭터 불러오기' }))
  await userEvent.click(await selectCharacter(canvasElement.ownerDocument, name))
}

export const 추가비용: Story = {
  ...마법부여,
  play: async (context) => {
    await loadCharacter(context, '캐릭터4')
    await context.canvas.findByText('추가 예상 비용')
  }
}

export const 받는중: Story = {
  parameters: {
    msw: [todayGradeHandlers.grade(50), labItemsHandlers.loading, adventureHandlers.guest]
  },
  render: () => <Screen />
}

export const 받지못함: Story = {
  parameters: {
    msw: [todayGradeHandlers.grade(50), labItemsHandlers.failure, adventureHandlers.guest]
  },
  render: () => <Screen />
}

export const 비었을때: Story = {
  parameters: {
    msw: [todayGradeHandlers.grade(50), labItemsHandlers.empty, adventureHandlers.guest]
  },
  render: () => <Screen />
}

export const 등급별점수: Story = {
  parameters: {
    msw: [
      todayGradeHandlers.grade(50),
      portrait,
      ...comparisonHandlers(),
      adventureHandlers.member,
      adventureHandlers.single,
      ...characterHandlers
    ]
  },
  render: () => <Screen />,
  play: async (context) => {
    await loadCharacter(context, '캐릭터2')
    await context.canvas.findByText('132,500')
  }
}

export const 버퍼등급별점수: Story = {
  ...등급별점수,
  parameters: {
    msw: [
      todayGradeHandlers.grade(50),
      portrait,
      ...bufferComparisonHandlers(),
      adventureHandlers.member,
      adventureHandlers.single,
      ...characterHandlers
    ]
  },
  play: async (context) => {
    await loadCharacter(context, '캐릭터4')
    await context.canvas.findByText('97,000')
  }
}
