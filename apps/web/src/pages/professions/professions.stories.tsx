import type { Meta, StoryObj } from '@storybook/react-vite'
import { StoryRoute } from '#testing/story-support/StoryRoute'
import { http, HttpResponse } from 'msw'
import { professionsPreviewHandlers } from '#entities/profession/api/professions-preview.handlers'
import { visibleUrl } from '#entities/profession/api/professions.handlers'
import { ProfessionsPage } from './ProfessionsPage'

const meta = {
  component: ProfessionsPage,
  title: 'Screens/전문직업 계산기',
  parameters: { layout: 'fullscreen', publicWebTheme: true, msw: professionsPreviewHandlers },
  args: { path: '/professions' },
  render: ({ path }) => <StoryRoute path={path} />
} satisfies Meta<{ path: string }>
export default meta
type Story = StoryObj<typeof meta>

export const 계산기: Story = {}
export const 완제품상세: Story = {
  args: { path: '/professions/alchemist' },
  play: async ({ canvas, userEvent }) => {
    const search = await canvas.findByPlaceholderText('연금술사 물품 또는 재료 검색')
    await userEvent.type(search, '성스러운 축복')
    await canvas.findByRole('region', { name: '검색 결과' })
    const recipe = await canvas.findByRole('button', { name: '성스러운 축복' })
    await userEvent.click(recipe)
    await canvas.findByRole('textbox', { name: '성스러운 축복 단가' })
  }
}
export const 주문서상세: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('link', { name: '마법부여가' }))
    const search = await canvas.findByPlaceholderText('마법부여가 물품 또는 재료 검색')
    await userEvent.type(search, '레어 주문서')
    await canvas.findByRole('region', { name: '검색 결과' })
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
