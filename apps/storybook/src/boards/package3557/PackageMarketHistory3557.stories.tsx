import type { Meta, StoryObj } from '@storybook/react-vite'
import { HttpResponse, http } from 'msw'
import { SiteFrame } from '#app/SiteFrame'
import { AccountSessionProvider } from '#entities/account'
import { blogPostPath } from '#entities/blog'
import { AWAKENING_2027_PACKAGE, FOREST_BAND_PACKAGE } from '#pages/blog'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import { boardParameters, boardViewport } from '../board-viewport'
import { PackageMarketBoard3557, type PackageMarketBoardProps } from './PackageMarketBoard3557'
import { ROUTE_ROW_ID } from './package3557.fixture'

const mswHandlers = [
  todayGradeHandlers.grade(85),
  http.get('/api/auth/session', () => HttpResponse.json({ account: null }))
]

const meta = {
  id: 'boards-package3557',
  title: 'Boards/주또주 시세 차트',
  tags: ['ui-reusable'],
  parameters: {
    ...boardParameters,
    publicWebTheme: true,
    msw: mswHandlers
  },
  render: (args) => {
    const slug =
      args.scenario === 'saleEnded' ? FOREST_BAND_PACKAGE.slug : AWAKENING_2027_PACKAGE.slug

    return (
      <StoryFrame path={blogPostPath(slug)}>
        <AccountSessionProvider>
          <SiteFrame>
            <PackageMarketBoard3557
              key={`${args.scenario}-${args.initialSelectedId ?? 'default'}-${args.initialSheetOpen ?? false}`}
              {...args}
            />
          </SiteFrame>
        </AccountSessionProvider>
      </StoryFrame>
    )
  }
} satisfies Meta<PackageMarketBoardProps>

export default meta

type Story = StoryObj<typeof meta>

const desktop = boardViewport(1440)
const mobile = boardViewport(375)

export const DesktopDefault1440: Story = {
  name: 'PC 1440 기본 확정',
  globals: { ...desktop, colorMode: 'light' },
  args: {
    scenario: 'default',
    initialChartOpen: false,
    initialRange: '24h',
    initialMode: 'manual'
  }
}

export const DesktopRoutes1440: Story = {
  name: 'PC 1440 대표 경로 비교',
  globals: { ...desktop, colorMode: 'light' },
  args: {
    scenario: 'default',
    initialSelectedId: ROUTE_ROW_ID,
    initialChartOpen: true,
    initialRange: '7d',
    initialMode: 'market'
  }
}

export const MobileTable375: Story = {
  name: '모바일 375 시세표',
  globals: { ...mobile, colorMode: 'light' },
  args: {
    scenario: 'default',
    initialSheetOpen: false,
    initialRange: '24h',
    initialMode: 'manual'
  }
}

export const MobileSheet375: Story = {
  name: '모바일 375 상세 시트',
  globals: { ...mobile, colorMode: 'light' },
  args: {
    scenario: 'default',
    initialSheetOpen: true,
    initialRange: '24h',
    initialMode: 'market'
  }
}

export const EdgeEarlyLaunch1440: Story = {
  name: 'PC 1440 출시 초반',
  globals: { ...desktop, colorMode: 'light' },
  args: {
    scenario: 'earlyLaunch',
    initialChartOpen: true,
    initialRange: '24h',
    initialMode: 'market'
  }
}

export const EdgeNoListings1440: Story = {
  name: 'PC 1440 매물 없음',
  globals: { ...desktop, colorMode: 'light' },
  args: {
    scenario: 'noListings',
    initialChartOpen: true,
    initialRange: '24h',
    initialMode: 'market'
  }
}

export const EdgeSaleEnded1440: Story = {
  name: 'PC 1440 판매 종료',
  globals: { ...desktop, colorMode: 'light' },
  args: {
    scenario: 'saleEnded',
    initialChartOpen: true,
    initialRange: 'all',
    initialMode: 'market'
  }
}
