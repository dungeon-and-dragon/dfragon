import type { Meta, StoryObj } from '@storybook/react-vite'
import { http, HttpResponse } from 'msw'
import { professionsPreviewHandlers } from '#entities/profession/api/professions-preview.handlers'
import { visibleUrl } from '#entities/profession/api/professions.handlers'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { StoryScreen } from '#testing/story-support/StoryScreen'
import { ProfessionsPage } from './ProfessionsPage'

const meta = {
  title: 'Screens/전문직업 계산기',
  parameters: { layout: 'fullscreen', publicWebTheme: true, msw: professionsPreviewHandlers },
  args: { path: '/professions' },
  render: ({ path }) => (
    <StoryFrame path={path}>
      <StoryScreen>
        <ProfessionsPage />
      </StoryScreen>
    </StoryFrame>
  )
} satisfies Meta<{ path: string }>
export default meta
type Story = StoryObj<typeof meta>

export const 계산기: Story = {}
export const 완제품상세: Story = {
  args: { path: '/professions/alchemist' },
  play: async ({ canvas, userEvent }) => {
    const search = await canvas.findByRole('searchbox')
    await userEvent.type(search, '성스러운 축복')
    const recipe = await canvas.findByRole('button', { name: '성스러운 축복' })
    await userEvent.click(recipe)
    await canvas.findByRole('textbox', { name: '성스러운 축복 단가' })
  }
}
export const 주문서상세: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('link', { name: '마법부여가' }))
    const search = await canvas.findByRole('searchbox')
    await userEvent.type(search, '레어 주문서')
    await userEvent.click(await canvas.findByRole('button', { name: '레어 주문서' }))
    await canvas.findByRole('textbox', { name: '몬스터 카드 단가' })
  }
}
export const 빈목록: Story = {
  parameters: {
    msw: [
      http.get(visibleUrl, () => HttpResponse.json({ recipeKeys: [] })),
      ...professionsPreviewHandlers
    ]
  }
}
