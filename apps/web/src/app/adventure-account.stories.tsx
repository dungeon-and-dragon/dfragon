import type { Meta, StoryObj } from '@storybook/react-vite'
import { HttpResponse, http } from 'msw'
import { SiteFrame } from './SiteFrame'
import { AccountSessionProvider } from '#entities/account'
import { AdventureVerificationPage } from '#pages/account'
import { AdventureLandingPage } from '#pages/weekly'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'

const meta = {
  title: 'Screens/모험단',
  parameters: { layout: 'fullscreen', publicWebTheme: true }
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

function AdventureAccountScreen({ guest = false }: { guest?: boolean }): React.JSX.Element {
  return (
    <StoryFrame path={guest ? '/adventures' : '/account/adventure-verification'}>
      <AccountSessionProvider>
        <SiteFrame blogPosts={[]}>
          {guest ? <AdventureLandingPage /> : <AdventureVerificationPage />}
        </SiteFrame>
      </AccountSessionProvider>
    </StoryFrame>
  )
}

const guestHandlers = [
  todayGradeHandlers.grade(85),
  http.get('/api/auth/session', () => HttpResponse.json({ account: null }))
]
const verificationHandlers = [
  http.get('https://img-api.neople.co.kr/df/servers/cain/characters/story-character-1', () =>
    fetch('./boards/adventure2978/01.png')
  ),
  todayGradeHandlers.grade(85),
  http.get('/api/auth/session', () =>
    HttpResponse.json({
      account: { id: '1', username: 'profile1', displayName: '프로필1', avatarUrl: null }
    })
  ),
  http.get('/api/account/adventures', () => HttpResponse.json({ adventures: [] })),
  http.post('/api/account/adventure-verifications', () =>
    HttpResponse.json({
      challenge: sampleChallenge()
    })
  )
]

function sampleChallenge() {
  return {
    id: '6c0910e9-37c8-4399-b5a3-35bb0a6223e7',
    serverId: 'cain',
    characterId: 'story-character-1',
    characterName: '캐릭터1',
    jobName: '眞 웨펀마스터',
    fame: 136_647,
    slotId: 'WAIST',
    itemId: '20c367fa5eaccbaa7b9fe372d4b94170',
    expiresAt: new Date(Date.now() + 522_000).toISOString(),
    remainingAttempts: 10,
    nextAttemptAt: null
  }
}

export const 로그인필요: Story = {
  name: '로그인 필요',
  parameters: { msw: guestHandlers },
  render: () => <AdventureAccountScreen guest />
}

export const 모험단연동: Story = {
  name: '모험단 연동',
  parameters: {
    msw: [
      ...verificationHandlers,
      http.post('/api/account/adventure-verifications/:id/confirm', () =>
        HttpResponse.json({ adventureId: '31', adventureName: '모험단1' })
      )
    ]
  },
  render: () => <AdventureAccountScreen />
}

export const 모험단인증: Story = {
  ...모험단연동,
  name: '모험단 인증',
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(await canvas.findByRole('textbox', { name: '모험단명' }), '모험단1')
    await userEvent.click(canvas.getByRole('button', { name: '인증 시작' }))
    await canvas.findByText('캐릭터1')
  }
}

export const 인증오류: Story = {
  ...모험단연동,
  name: '인증 오류',
  parameters: {
    msw: [
      ...verificationHandlers,
      http.post('/api/account/adventure-verifications/:id/confirm', () =>
        HttpResponse.json(
          {
            error: {
              code: 'VERIFICATION_EQUIPMENT_MISMATCH',
              message: '지정한 장비 부위만 해제했는지 확인해 주세요.'
            },
            challenge: {
              ...sampleChallenge(),
              expiresAt: new Date(Date.now() + 435_000).toISOString(),
              remainingAttempts: 9,
              nextAttemptAt: new Date(Date.now() + 8000).toISOString()
            }
          },
          { status: 409 }
        )
      )
    ]
  },
  play: async (context) => {
    await 모험단인증.play?.(context)
    const { canvas, userEvent } = context
    await userEvent.click(canvas.getByRole('button', { name: '확인' }))
    await canvas.findByRole('alert')
  }
}
