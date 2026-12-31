import type { Preview } from '@storybook/react-vite'
import { setupWorker } from 'msw/browser'
import { mswLoader } from 'msw-storybook-addon/csf3'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import { adventureHandlers } from '#widgets/verified-adventure/api/verified-adventure.handlers'
import './preview.css'

const WEB_STORY_PATH = /(?:^|\/)web\/src\//
const WEB_VIEWPORT_WIDTHS = [390, 767, 768, 900, 1280, 1440, 1920, 2560]
const webViewports = Object.fromEntries(
  WEB_VIEWPORT_WIDTHS.map((width) => [
    `web${width}`,
    {
      name: `공개 웹 ${width}`,
      styles: { width: `${width}px`, height: '900px' },
      type: width < 768 ? 'mobile' : 'desktop'
    }
  ])
)

const preview: Preview = {
  globalTypes: {
    colorMode: {
      description: '색 모드',
      toolbar: {
        title: '색 모드',
        items: [
          { value: 'light', title: '라이트' },
          { value: 'dark', title: '다크' }
        ],
        dynamicTitle: true
      }
    }
  },
  initialGlobals: { colorMode: 'light' },
  // story는 parameters.msw의 handler로 API 응답을 정한다. 캐릭터 이미지 같은 그 밖의 요청은 그대로 보낸다.
  loaders: [
    mswLoader(async () => {
      const worker = setupWorker(todayGradeHandlers.grade(85), adventureHandlers.guest)
      await worker.start({ onUnhandledFrame: 'bypass', quiet: true })

      return worker
    })
  ],
  decorators: [
    (Story, context) => {
      const root = document.documentElement
      const publicWeb =
        context.parameters.publicWebTheme === true ||
        WEB_STORY_PATH.test(context.parameters.fileName)

      if (publicWeb) {
        root.lang = 'ko'
        root.dataset.theme = 'public-web'
      } else {
        root.removeAttribute('lang')
        delete root.dataset.theme
      }

      root.dataset.colorMode = publicWeb ? 'light' : context.globals.colorMode

      return <Story />
    }
  ],
  parameters: {
    layout: 'padded',
    viewport: {
      options: {
        phone: { name: '휴대폰 375', styles: { width: '375px', height: '812px' }, type: 'mobile' },
        ...webViewports
      }
    },
    options: {
      storySort: {
        includeNames: true,
        order: [
          'Screens',
          ['메인', ['통합 검색'], '조건 검색', '캐릭터 상세', '모험단'],
          'Patterns',
          'Components',
          'Foundations',
          'Boards'
        ]
      }
    }
  }
}

export default preview
