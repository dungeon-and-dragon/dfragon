import type { Meta, StoryObj } from '@storybook/react-vite'
import { HttpResponse, http } from 'msw'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import { boardParameters, boardViewport } from '../board-viewport'
import { SiteFrame } from '#app/SiteFrame'
import { AccountSessionProvider } from '#entities/account'
import { blogPostPath } from '#entities/blog'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { BlogArticlePage, AWAKENING_2027_PACKAGE, FOREST_BAND_PACKAGE } from '#pages/blog'

const PACKAGES = {
  forestBand: FOREST_BAND_PACKAGE,
  awakening2027: AWAKENING_2027_PACKAGE
} as const

type PackageKey = keyof typeof PACKAGES

const mswHandlers = [
  todayGradeHandlers.grade(85),
  http.get('*/blog/packages/2027-awakening/snapshot', () =>
    HttpResponse.json({ slug: '2027-awakening', revision: '2027-01-01.1', quotes: [] })
  ),
  http.get('*/blog/packages/2027-awakening/history', () =>
    HttpResponse.json({
      slug: '2027-awakening',
      revision: '2027-01-01.1',
      observedFrom: null,
      ended: false,
      scheduledAt: [],
      items: {}
    })
  ),
  http.get('/api/auth/session', () => HttpResponse.json({ account: null }))
]

const meta = {
  id: 'boards-package20270101',
  title: 'Boards/패키지 블로그',
  tags: ['ui-reusable'],
  parameters: {
    ...boardParameters,
    msw: mswHandlers
  },
  render: ({ packageKey }) => {
    const { slug, title, publishedAt, lead } = PACKAGES[packageKey]
    const analysisKey = packageKey === 'forestBand' ? 'forest-band' : '2027-awakening'

    return (
      <StoryFrame path={blogPostPath(slug)}>
        <AccountSessionProvider>
          <SiteFrame>
            <BlogArticlePage
              key={packageKey}
              post={{ slug, title, publishedAt, lead, analysisKey, published: true, sections: [] }}
              posts={Object.values(PACKAGES)}
              ended={packageKey === 'forestBand'}
            />
          </SiteFrame>
        </AccountSessionProvider>
      </StoryFrame>
    )
  }
} satisfies Meta<{ packageKey: PackageKey }>

export default meta

type Story = StoryObj<typeof meta>

const desktop = boardViewport(1440)
const mobile = boardViewport(390)

export const ForestBandDesktopLight: Story = {
  name: '656 숲속의 유랑악단 PC',
  globals: { ...desktop, colorMode: 'light' },
  args: { packageKey: 'forestBand' }
}

export const ForestBandMobileLight: Story = {
  name: '656 숲속의 유랑악단 모바일',
  globals: { ...mobile, colorMode: 'light' },
  args: { packageKey: 'forestBand' }
}

export const Awakening2027DesktopLight: Story = {
  name: '677 2027 각성의 서 PC',
  globals: { ...desktop, colorMode: 'light' },
  args: { packageKey: 'awakening2027' }
}

export const Awakening2027MobileLight: Story = {
  name: '677 2027 각성의 서 모바일',
  globals: { ...mobile, colorMode: 'light' },
  args: { packageKey: 'awakening2027' }
}
