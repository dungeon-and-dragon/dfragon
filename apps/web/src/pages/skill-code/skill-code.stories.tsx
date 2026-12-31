import type { Meta, StoryObj } from '@storybook/react-vite'
import { http, HttpResponse } from 'msw'
import { skillWindowHandlers } from '#entities/catalog/api/skill-window.handlers'
import { storySearchedCharacters } from '#pages/character-search/api/character-search.fixture'
import { characterSearchHandlers } from '#pages/character-search/api/character-search.handlers'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import { StoryRoute } from '#testing/story-support/StoryRoute'
import { decodedSkillCode, skillCodeCatalog, skillIds } from './api/skill-code.fixture'
import { SKILL_CODE_ONBOARDING_STORAGE_KEY } from './model/onboarding-storage'
import { SkillCodePage } from './SkillCodePage'
import { CODE_NAMES, COMPARISON_NAME, type CodeSide } from './ui/code-sides'

const RED_CODE = 'r'.repeat(20)
const BLUE_CODE = 'b'.repeat(20)
const CHARACTER_NAME = '캐릭터'
const namesakes = storySearchedCharacters(2).map((character) => ({
  ...character,
  characterName: CHARACTER_NAME,
  jobName: skillCodeCatalog.job.jobName,
  jobGrowName: '眞 웨펀마스터'
}))

const handlers = [
  ...skillWindowHandlers([skillCodeCatalog]),
  ...characterSearchHandlers(namesakes),
  http.get(`${API_BASE_URL}/characters/:serverId/:characterId`, ({ params }) => {
    const character = namesakes.find(
      (row) => row.serverId === params.serverId && row.characterId === params.characterId
    )
    if (character === undefined) {
      return new HttpResponse(null, { status: 404 })
    }

    return HttpResponse.json({
      character,
      skillStyle: { hash: character.serverId === 'cain' ? RED_CODE : BLUE_CODE }
    })
  }),
  http.post<never, { code: string }>(`${API_BASE_URL}/skill-codes/decode`, async ({ request }) => {
    const { code } = await request.json()
    if (code === RED_CODE) {
      return HttpResponse.json(decodedSkillCode(10))
    }

    if (code === BLUE_CODE) {
      return HttpResponse.json(
        decodedSkillCode(13, {
          evolutions: skillIds.map((skillId) => ({ skillId, type: skillId === 1 ? 2 : 1 })),
          enhancements: [{ skillId: 2, type: 2 }]
        })
      )
    }

    return new HttpResponse(null, { status: 400 })
  })
]

const meta = {
  title: 'Screens/스킬 비교',
  component: SkillCodePage,
  parameters: { layout: 'fullscreen', publicWebTheme: true, msw: handlers },
  render: () => <StoryRoute path="/skill-code" />
} satisfies Meta<typeof SkillCodePage>

export default meta

type Story = StoryObj<typeof meta>
type PlayContext = Pick<Parameters<NonNullable<Story['play']>>[0], 'canvas' | 'userEvent'>

function codeInputName(side: CodeSide): string {
  return `${CODE_NAMES[side]} 캐릭터 이름, 스킬 트리 코드`
}

async function loadCode({ canvas, userEvent }: PlayContext, side: CodeSide, code: string) {
  await userEvent.type(await canvas.findByRole('searchbox', { name: codeInputName(side) }), code)
  await userEvent.click(canvas.getByRole('button', { name: `${CODE_NAMES[side]} 불러오기` }))
  await canvas.findByRole('button', { name: `${CODE_NAMES[side]} 복사` })
}

async function waitForSearchResults(document: Document) {
  const deadline = performance.now() + 3000
  while (performance.now() < deadline) {
    if (document.querySelectorAll('[role="dialog"] li button').length === namesakes.length) {
      return
    }

    await new Promise<void>((resolve) => setTimeout(resolve, 50))
  }

  throw new Error('동명이인 검색 결과를 찾지 못했습니다.')
}

export const 시작: Story = {
  beforeEach: () => {
    const dismissed = localStorage.getItem(SKILL_CODE_ONBOARDING_STORAGE_KEY)
    localStorage.removeItem(SKILL_CODE_ONBOARDING_STORAGE_KEY)

    return () => {
      if (dismissed === null) {
        localStorage.removeItem(SKILL_CODE_ONBOARDING_STORAGE_KEY)
      } else {
        localStorage.setItem(SKILL_CODE_ONBOARDING_STORAGE_KEY, dismissed)
      }
    }
  },
  play: async ({ canvas }) => {
    await canvas.findByRole('heading', { name: '스킬 비교 사용법' })
    await canvas.findByRole('searchbox', { name: codeInputName('a') })
    await canvas.findByRole('searchbox', { name: codeInputName('b') })
  }
}

export const 단일코드: Story = {
  name: '단일 코드',
  play: async (context) => {
    await loadCode(context, 'a', RED_CODE)
    await context.canvas.findByRole('group', { name: '스킬 창' })
    await context.canvas.findByRole('button', { name: `${CODE_NAMES.a} PNG 다운로드` })
  }
}

export const 코드비교: Story = {
  name: '코드 비교',
  play: async (context) => {
    await loadCode(context, 'a', RED_CODE)
    await loadCode(context, 'b', BLUE_CODE)
    await context.canvas.findByRole('group', {
      name: `${CODE_NAMES.a} 10레벨, ${CODE_NAMES.b} 13레벨`
    })
    await context.canvas.findByRole('button', { name: `${COMPARISON_NAME} PNG 다운로드` })
  }
}

export const 캐릭터검색결과: Story = {
  name: '캐릭터 검색 결과',
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.type(
      await canvas.findByRole('searchbox', { name: codeInputName('a') }),
      CHARACTER_NAME
    )
    await userEvent.click(canvas.getByRole('button', { name: `${CODE_NAMES.a} 검색` }))
    await waitForSearchResults(canvasElement.ownerDocument)
  }
}
