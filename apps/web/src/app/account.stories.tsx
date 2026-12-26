import type { Meta, StoryObj } from '@storybook/react-vite'
import { HttpResponse, http } from 'msw'
import type { ReactNode } from 'react'
import { SiteFrame } from './SiteFrame'
import { AccountSessionProvider } from '#entities/account'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import { TestRouter } from '#testing/test-support/test-router'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import { AccountPage, ConsentPage } from '#pages/account'

const meta = {
  title: 'Screens/계정',
  parameters: { layout: 'fullscreen', publicWebTheme: true }
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>
const profile = { username: 'profile1', displayName: '프로필1', avatarUrl: null }
const account = { id: '1', ...profile }
const accountHandlers = [
  todayGradeHandlers.grade(85),
  http.get('/api/auth/session', () => HttpResponse.json({ account })),
  http.get('/api/account/adventures', () =>
    HttpResponse.json({
      adventures: [
        {
          adventureId: '1',
          adventureName: '모험단1',
          color: 'blue',
          needsVerification: false,
          defaultVisible: true,
          defaultWeekly: true
        },
        {
          adventureId: '2',
          adventureName: '모험단2',
          color: 'green',
          needsVerification: false,
          defaultVisible: true,
          defaultWeekly: false
        }
      ]
    })
  )
]

function Screen({ path, children }: { path: string; children: ReactNode }): React.JSX.Element {
  return (
    <TestQueryClient>
      <TestRouter path={path}>
        <AccountSessionProvider>
          <SiteFrame blogPosts={[]}>{children}</SiteFrame>
        </AccountSessionProvider>
      </TestRouter>
    </TestQueryClient>
  )
}

export const 로그인: Story = {
  name: '로그인',
  parameters: {
    msw: [
      todayGradeHandlers.grade(85),
      http.get('/api/auth/session', () => HttpResponse.json({ account: null }))
    ]
  },
  render: () => (
    <Screen path="/account">
      <AccountPage />
    </Screen>
  ),
  play: async ({ canvas }) => {
    await canvas.findByRole('heading', { name: '로그인이 필요합니다.' })
  }
}

export const 가입약관: Story = {
  name: '가입 약관',
  parameters: {
    msw: [
      todayGradeHandlers.grade(85),
      http.get('/api/auth/session', () => HttpResponse.json({ account: null })),
      http.get('/api/auth/consent', () =>
        HttpResponse.json({ signupId: 'sample-signup', profile, returnTo: '/adventures' })
      )
    ]
  },
  render: () => (
    <Screen path="/account/consent">
      <ConsentPage />
    </Screen>
  )
}

export const 계정설정: Story = {
  name: '계정 설정',
  parameters: { msw: accountHandlers },
  render: () => (
    <Screen path="/account">
      <AccountPage />
    </Screen>
  )
}

export const 계정메뉴: Story = {
  ...계정설정,
  name: '계정 메뉴',
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: '계정 메뉴' }))
  }
}
