import type { Meta, StoryObj } from '@storybook/react-vite'
import { useEffect } from 'react'
import { SiteFrame } from '#app/SiteFrame'
import { AccountSessionProvider } from '#entities/account'
import { AmplifyPage } from '#pages/amplify'
import { LabEnchantsPage } from '#pages/lab'
import { SearchHttpFailure } from '#shared/api/api-error'
import { useQueryClient } from '#testing/test-support/test-query-client'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { boardParameters, boardViewport } from '../board-viewport'
import { amplifyBoardHandlers, enchantBoardHandlers } from './recalculation.handlers'

type BoardArgs = { screen: 'amplify' | 'enchants'; pending?: boolean }

function KeepCalculationPending(): null {
  const client = useQueryClient()
  useEffect(() => {
    // MSW가 응답을 보류해도 HTTP 시간 제한이 지나면 오류가 된다. 대기 시안의 캐릭터 요청만 다시 기다린다.
    client.setQueryDefaults(['character'], {
      retry: (_, error) => error instanceof SearchHttpFailure && error.code === 'SEARCH_TIMEOUT'
    })
  }, [client])

  return null
}

function RecalculationBoard({ screen, pending }: BoardArgs): React.JSX.Element {
  const path = screen === 'amplify' ? '/amplify' : '/lab/enchants'

  return (
    <StoryFrame path={path}>
      {pending && <KeepCalculationPending />}
      <AccountSessionProvider>
        <SiteFrame>{screen === 'amplify' ? <AmplifyPage /> : <LabEnchantsPage />}</SiteFrame>
      </AccountSessionProvider>
    </StoryFrame>
  )
}

const WAIT_STEP_MS = 50
const WAIT_LIMIT_MS = 5_000

function pause(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function waitForCondition(check: () => boolean, message: string): Promise<void> {
  for (let waited = 0; waited < WAIT_LIMIT_MS; waited += WAIT_STEP_MS) {
    if (check()) {
      return
    }

    await pause(WAIT_STEP_MS)
  }

  throw new Error(message)
}

async function selectRosterCharacter(page: Document, name: string): Promise<HTMLButtonElement> {
  let matched: HTMLButtonElement | undefined
  await waitForCondition(() => {
    const cards = page.querySelectorAll<HTMLButtonElement>('[role="dialog"] li button')
    matched = [...cards].find((card) => card.textContent?.includes(name))

    return matched !== undefined
  }, `${name} 선택 버튼을 찾지 못했습니다.`)

  return matched!
}

async function pickSlotTier(
  canvasElement: HTMLElement,
  slotName: string,
  tier: string
): Promise<void> {
  const page = canvasElement.ownerDocument
  let trigger: HTMLButtonElement | null = null
  await waitForCondition(() => {
    trigger = canvasElement.querySelector<HTMLButtonElement>(
      `button[aria-label="${slotName} 등급"]`
    )

    return trigger !== null
  }, `${slotName} 등급 선택을 찾지 못했습니다.`)

  trigger!.click()

  let option: HTMLElement | undefined
  await waitForCondition(() => {
    const options = page.querySelectorAll<HTMLElement>('[role="option"]')
    option = [...options].find((candidate) => candidate.textContent?.trim() === tier)

    return option !== undefined
  }, `${slotName} ${tier} 옵션을 찾지 못했습니다.`)

  option!.click()
}

type PlayContext = Parameters<NonNullable<StoryObj<Meta<BoardArgs>>['play']>>[0]

async function searchAmplifyCharacter(
  { canvasElement, userEvent }: PlayContext,
  characterName: string
): Promise<void> {
  let input: HTMLInputElement | null = null
  await waitForCondition(() => {
    input = canvasElement.querySelector<HTMLInputElement>(
      'main input[type="search"][aria-label="캐릭터 이름"]'
    )

    return input !== null
  }, '계산기 캐릭터 검색 입력을 찾지 못했습니다.')

  await userEvent.type(input!, `${characterName}{Enter}`)
}

async function raiseSlotTarget(
  { canvas, userEvent }: PlayContext,
  slotName: string,
  clicks: number
): Promise<void> {
  const button = await canvas.findByRole('button', { name: `${slotName} 목표 올리기` })
  for (let count = 0; count < clicks; count++) {
    await userEvent.click(button)
  }
}

async function waitForImpact(
  canvasElement: HTMLElement,
  expectedText: string,
  pending = false
): Promise<void> {
  await waitForCondition(
    () =>
      canvasElement
        .querySelector(`section[aria-live="polite"][aria-busy="${pending}"]`)
        ?.textContent?.includes(expectedText) === true &&
      canvasElement.querySelectorAll('[role="progressbar"]').length === Number(pending),
    `목표 결과(${expectedText})가 표시되지 않았습니다.`
  )
}

async function loadEnchantCharacterAndPick(
  context: PlayContext,
  tier: string,
  expectedScore: string,
  pending = false
): Promise<void> {
  const { canvas, userEvent, canvasElement } = context
  await userEvent.click(await canvas.findByRole('button', { name: '전체 서버 캐릭터 불러오기' }))
  await userEvent.click(await selectRosterCharacter(canvasElement.ownerDocument, '캐릭터2'))
  await canvas.findByText('132,500')
  await pickSlotTier(canvasElement, '머리어깨', '준종결')
  await canvas.findByText('128,400')
  if (tier !== '준종결') {
    await pickSlotTier(canvasElement, '머리어깨', tier)
  }
  await waitForCondition(
    () =>
      canvasElement.querySelectorAll('[role="progressbar"]').length === Number(pending) &&
      canvasElement.querySelectorAll('.skeleton').length === 0 &&
      (canvasElement.textContent?.includes(expectedScore) ?? false),
    `마법부여 점수(${expectedScore})가 표시되지 않았습니다.`
  )
}

const DESKTOP = boardViewport(1440)
const MOBILE = boardViewport(390)

const meta = {
  id: 'boards-recalculation-3449',
  title: 'Boards/목표 재계산 진행 표시',
  tags: ['ui-reusable'],
  parameters: {
    ...boardParameters,
    publicWebTheme: true
  },
  globals: DESKTOP,
  render: (args) => <RecalculationBoard {...args} />
} satisfies Meta<BoardArgs>

export default meta

type Story = StoryObj<typeof meta>

const firstCalculation: Story = {
  args: { screen: 'amplify', pending: true },
  parameters: { msw: amplifyBoardHandlers.firstCalculationPending },
  play: async (context) => {
    await searchAmplifyCharacter(context, '캐릭터1')
    await context.canvas.findByRole('heading', { name: '캐릭터1' })
    await waitForImpact(context.canvasElement, '136,647', true)
    const arrow = context.canvasElement.querySelector(
      'section[aria-live="polite"] [role="img"][aria-label="에서"]'
    )
    if (
      arrow?.previousElementSibling?.textContent !== '136,647' ||
      arrow.nextElementSibling?.textContent !== '136,647'
    ) {
      throw new Error('첫 목표 계산 중 현재 명성이 표시되지 않았습니다.')
    }
  }
}

const recalculateBefore: Story = {
  args: { screen: 'amplify' },
  parameters: { msw: amplifyBoardHandlers.recalculateBefore },
  play: async (context) => {
    await searchAmplifyCharacter(context, '캐릭터1')
    await context.canvas.findByRole('heading', { name: '캐릭터1' })
    await raiseSlotTarget(context, '무기', 1)
    await waitForImpact(context.canvasElement, '+898')
  }
}

const recalculatePending: Story = {
  args: { screen: 'amplify', pending: true },
  parameters: { msw: amplifyBoardHandlers.recalculatePending },
  play: async (context) => {
    await searchAmplifyCharacter(context, '캐릭터1')
    await context.canvas.findByRole('heading', { name: '캐릭터1' })
    await raiseSlotTarget(context, '무기', 1)
    await waitForImpact(context.canvasElement, '+898')
    await raiseSlotTarget(context, '무기', 1)
    await waitForImpact(context.canvasElement, '+898', true)
  }
}

const recalculateDone: Story = {
  args: { screen: 'amplify' },
  parameters: { msw: amplifyBoardHandlers.recalculateDone },
  play: async (context) => {
    await searchAmplifyCharacter(context, '캐릭터1')
    await context.canvas.findByRole('heading', { name: '캐릭터1' })
    await raiseSlotTarget(context, '무기', 2)
    await waitForImpact(context.canvasElement, '+1,347')
  }
}

const bufferRecalculatePending: Story = {
  args: { screen: 'amplify', pending: true },
  parameters: { msw: amplifyBoardHandlers.bufferRecalculatePending },
  play: async (context) => {
    await searchAmplifyCharacter(context, '캐릭터2')
    await context.canvas.findByRole('heading', { name: '캐릭터2' })
    await raiseSlotTarget(context, '상의', 1)
    await waitForImpact(context.canvasElement, '+449')
    await raiseSlotTarget(context, '상의', 1)
    await waitForImpact(context.canvasElement, '+449', true)
  }
}

const marketLoading: Story = {
  args: { screen: 'amplify' },
  parameters: { msw: amplifyBoardHandlers.marketLoading }
}

const initialLookup: Story = {
  args: { screen: 'amplify' },
  parameters: { msw: amplifyBoardHandlers.initialLookup },
  play: async (context) => {
    await searchAmplifyCharacter(context, '캐릭터1')
    await waitForCondition(
      () => context.canvasElement.querySelector('.loading-line') !== null,
      '최초 조회 진행 선이 표시되지 않았습니다.'
    )
  }
}

const emptySearch: Story = {
  args: { screen: 'amplify' },
  parameters: { msw: amplifyBoardHandlers.emptySearch },
  play: async (context) => {
    await searchAmplifyCharacter(context, '캐릭터3')
    await context.canvas.findByText('검색 결과가 없어요')
  }
}

const calculationError: Story = {
  args: { screen: 'amplify' },
  parameters: { msw: amplifyBoardHandlers.calculationError },
  play: async (context) => {
    await searchAmplifyCharacter(context, '캐릭터1')
    await context.canvas.findByRole('heading', { name: '캐릭터1' })
    await raiseSlotTarget(context, '무기', 1)
    await waitForImpact(context.canvasElement, '계산 오류')
  }
}

const enchantBefore: Story = {
  args: { screen: 'enchants' },
  parameters: { msw: enchantBoardHandlers.before },
  play: (context) => loadEnchantCharacterAndPick(context, '준종결', '128,400')
}

const enchantPending: Story = {
  args: { screen: 'enchants', pending: true },
  parameters: { msw: enchantBoardHandlers.pending },
  play: (context) => loadEnchantCharacterAndPick(context, '배럭', '128,400', true)
}

const enchantDone: Story = {
  args: { screen: 'enchants' },
  parameters: { msw: enchantBoardHandlers.done },
  play: (context) => loadEnchantCharacterAndPick(context, '배럭', '126,200')
}

const enchantInitial: Story = {
  args: { screen: 'enchants' },
  parameters: { msw: enchantBoardHandlers.initial }
}

const enchantEmpty: Story = {
  args: { screen: 'enchants' },
  parameters: { msw: enchantBoardHandlers.empty }
}

const enchantError: Story = {
  args: { screen: 'enchants' },
  parameters: { msw: enchantBoardHandlers.error }
}

export const FirstCalculationDesktop: Story = {
  ...firstCalculation,
  name: '계산기 첫 계산 대기 PC 확정',
  globals: DESKTOP
}
export const FirstCalculationMobile: Story = {
  ...firstCalculation,
  name: '계산기 첫 계산 대기 모바일 확정',
  globals: MOBILE
}

export const RecalculateBeforeDesktop: Story = {
  ...recalculateBefore,
  name: '계산기 재계산 입력 직전 PC 확정',
  globals: DESKTOP
}
export const RecalculateBeforeMobile: Story = {
  ...recalculateBefore,
  name: '계산기 재계산 입력 직전 모바일 확정',
  globals: MOBILE
}

export const RecalculatePendingDesktop: Story = {
  ...recalculatePending,
  name: '계산기 재계산 대기 중 PC 확정',
  globals: DESKTOP
}
export const RecalculatePendingMobile: Story = {
  ...recalculatePending,
  name: '계산기 재계산 대기 중 모바일 확정',
  globals: MOBILE
}

export const RecalculateDoneDesktop: Story = {
  ...recalculateDone,
  name: '계산기 재계산 완료 PC 확정',
  globals: DESKTOP
}
export const RecalculateDoneMobile: Story = {
  ...recalculateDone,
  name: '계산기 재계산 완료 모바일 확정',
  globals: MOBILE
}

export const BufferRecalculatePendingDesktop: Story = {
  ...bufferRecalculatePending,
  name: '계산기 버퍼 재계산 대기 중 PC 확정',
  globals: DESKTOP
}
export const BufferRecalculatePendingMobile: Story = {
  ...bufferRecalculatePending,
  name: '계산기 버퍼 재계산 대기 중 모바일 확정',
  globals: MOBILE
}

export const MarketLoadingDesktop: Story = {
  ...marketLoading,
  name: '계산기 시세 로딩 PC 확정',
  globals: DESKTOP
}
export const MarketLoadingMobile: Story = {
  ...marketLoading,
  name: '계산기 시세 로딩 모바일 확정',
  globals: MOBILE
}

export const InitialLookupDesktop: Story = {
  ...initialLookup,
  name: '계산기 캐릭터 최초 조회 PC 확정',
  globals: DESKTOP
}
export const InitialLookupMobile: Story = {
  ...initialLookup,
  name: '계산기 캐릭터 최초 조회 모바일 확정',
  globals: MOBILE
}

export const EmptySearchDesktop: Story = {
  ...emptySearch,
  name: '계산기 검색 결과 없음 PC 확정',
  globals: DESKTOP
}
export const EmptySearchMobile: Story = {
  ...emptySearch,
  name: '계산기 검색 결과 없음 모바일 확정',
  globals: MOBILE
}

export const CalculationErrorDesktop: Story = {
  ...calculationError,
  name: '계산기 계산 실패 PC 확정',
  globals: DESKTOP
}
export const CalculationErrorMobile: Story = {
  ...calculationError,
  name: '계산기 계산 실패 모바일 확정',
  globals: MOBILE
}

export const EnchantBeforeDesktop: Story = {
  ...enchantBefore,
  name: '마법부여 재계산 입력 직전 PC 확정',
  globals: DESKTOP
}
export const EnchantBeforeMobile: Story = {
  ...enchantBefore,
  name: '마법부여 재계산 입력 직전 모바일 확정',
  globals: MOBILE
}

export const EnchantPendingDesktop: Story = {
  ...enchantPending,
  name: '마법부여 재계산 대기 중 PC 확정',
  globals: DESKTOP
}
export const EnchantPendingMobile: Story = {
  ...enchantPending,
  name: '마법부여 재계산 대기 중 모바일 확정',
  globals: MOBILE
}

export const EnchantDoneDesktop: Story = {
  ...enchantDone,
  name: '마법부여 재계산 완료 PC 확정',
  globals: DESKTOP
}
export const EnchantDoneMobile: Story = {
  ...enchantDone,
  name: '마법부여 재계산 완료 모바일 확정',
  globals: MOBILE
}

export const EnchantInitialDesktop: Story = {
  ...enchantInitial,
  name: '마법부여 최초 조회 PC 확정',
  globals: DESKTOP
}
export const EnchantInitialMobile: Story = {
  ...enchantInitial,
  name: '마법부여 최초 조회 모바일 확정',
  globals: MOBILE
}

export const EnchantEmptyDesktop: Story = {
  ...enchantEmpty,
  name: '마법부여 빈 상태 PC 확정',
  globals: DESKTOP
}
export const EnchantEmptyMobile: Story = {
  ...enchantEmpty,
  name: '마법부여 빈 상태 모바일 확정',
  globals: MOBILE
}

export const EnchantErrorDesktop: Story = {
  ...enchantError,
  name: '마법부여 조회 실패 PC 확정',
  globals: DESKTOP
}
export const EnchantErrorMobile: Story = {
  ...enchantError,
  name: '마법부여 조회 실패 모바일 확정',
  globals: MOBILE
}
