import {
  simulatorCatalogOf,
  simulatorArtifactDefaults,
  type SimulatorCatalog
} from '@dfragon/lib/simulator-catalog'
import { enchantOptionsSchema } from '#entities/item'
import { equipmentVariantsOf } from '@dfragon/lib/equipment-variants'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { adventureHandlers } from '#widgets/verified-adventure/api/verified-adventure.handlers'
import { StoryRoute } from '#testing/story-support/StoryRoute'
import { http, HttpResponse, type RequestHandler } from 'msw'
import { NO_CHANGES } from './model/simulator-draft'
import { loadingResponse } from '#entities/character-detail/api/character-detail.handlers'
import { skillWindowHandlers } from '#entities/catalog/api/skill-window.handlers'
import {
  storyBuffSkillWindowCatalog,
  storyCharacterDetail
} from '#pages/character/api/character.fixture'
import { characterDetailHandlers } from '#pages/character/api/character.handlers'
import {
  withEmptySlots,
  withPendingReleaseWeapon,
  withSwitchingEquipment
} from './api/simulation.fixture'
import { enchantOptionsFixture } from './api/enchant-options.fixture'
import { enchantOptionsHandlers } from './api/enchant-options.handlers'
import { simulationUrl, simulatorStoryHandlers } from './api/simulation.handlers'
import { CharacterSimulatorPage } from './CharacterSimulatorPage'

const meta = {
  component: CharacterSimulatorPage,
  title: 'Screens/장비 시뮬레이터',
  parameters: { layout: 'fullscreen' }
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>
type Role = 'dealer' | 'buffer'
type Handlers = (detail: ReturnType<typeof storyCharacterDetail>) => RequestHandler[]

const WAIT_STEP_MS = 50
const WAIT_LIMIT_MS = 3_000
// 목록이 열린 직후의 클릭은 항목을 고르지 못해, 열림 전환이 끝난 뒤 항목을 누른다.
const OPEN_SETTLE_MS = 400
const STEP_SETTLE_MS = 100

function pause(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function waitForElement<Found extends Element>(
  find: () => Found | undefined
): Promise<Found> {
  for (let waited = 0; waited < WAIT_LIMIT_MS; waited += WAIT_STEP_MS) {
    const found = find()

    if (found !== undefined) {
      return found
    }

    await pause(WAIT_STEP_MS)
  }

  throw new Error('화면 요소를 찾지 못했습니다.')
}

// 조작 패널(aside)도 고른 줄의 이름을 가지므로 패널을 뺀 컨트롤에서 찾는다. 열린 목록은 Portal로 문서 끝에 그려지므로 canvas가 아니라 문서에서 항목을 찾는다.
async function pick(canvas: HTMLElement, label: string, option: string): Promise<void> {
  const trigger = await waitForElement(
    () => canvas.querySelector<HTMLElement>(`:not(aside)[aria-label="${label}"]`) ?? undefined
  )
  trigger.click()
  await pause(OPEN_SETTLE_MS)
  const item = await waitForElement(() =>
    [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((candidate) =>
      candidate.textContent?.startsWith(option)
    )
  )
  item.click()
}

// 장비, 조율, 마법부여, 세트, 아바타는 펼쳐 둔 버튼 묶음이라 묶음 안에서 버튼을 누른다.
async function toggle(canvas: HTMLElement, label: string, name: string): Promise<void> {
  const button = await waitForElement(() =>
    [...canvas.querySelectorAll<HTMLElement>(`:not(aside)[aria-label="${label}"] button`)].find(
      (candidate) =>
        (candidate.textContent || candidate.getAttribute('aria-label'))?.startsWith(name)
    )
  )
  button.click()
  await pause(STEP_SETTLE_MS)
}

async function press(canvas: HTMLElement, label: string, times = 1): Promise<void> {
  const control = await waitForElement(
    () => canvas.querySelector<HTMLElement>(`:not(aside)[aria-label="${label}"]`) ?? undefined
  )

  // 누를 때마다 화면이 새 값을 그린 뒤 다음을 눌러야 한 칸씩 쌓인다.
  for (let count = 0; count < times; count++) {
    control.click()
    await pause(STEP_SETTLE_MS)
  }
}

async function choose(canvas: HTMLElement, slotName: string): Promise<void> {
  const button = await waitForElement(
    () =>
      canvas.querySelector<HTMLButtonElement>(`button[aria-label^="${slotName} 장비 선택"]`) ??
      undefined
  )
  button.click()
  await pause(STEP_SETTLE_MS)
}

async function openSection(canvas: HTMLElement, name: string) {
  await waitForElement(() => canvas.querySelector('[aria-label^="무기 장비 선택"]') ?? undefined)
  if (canvas.querySelector('[aria-label="편집 구역"]')) {
    await toggle(canvas, '편집 구역', name)
  }
}

async function chooseCrystal(canvas: HTMLElement, displayNo: number): Promise<void> {
  const tile = await waitForElement(
    () =>
      canvas.querySelectorAll<HTMLButtonElement>('[aria-label="광휘 결정"] button')[displayNo - 1]
  )
  tile.click()
  await pause(STEP_SETTLE_MS)
}

type Detail = ReturnType<typeof storyCharacterDetail>

function screenStory(
  role: Role,
  handlers: Handlers,
  edit = (detail: Detail) => detail,
  session = adventureHandlers.guest
): Story {
  const detail = edit(storyCharacterDetail(role))
  const { serverId, characterId } = detail.character
  const msw = [
    session,
    ...skillWindowHandlers([storyBuffSkillWindowCatalog]),
    ...handlers(detail),
    ...characterDetailHandlers(detail)
  ]

  return {
    parameters: { msw },
    render: () => <StoryRoute path={`/c/${serverId}/${characterId}/simulator`} />
  }
}

async function changeDealerEquipment({ canvasElement }: { canvasElement: HTMLElement }) {
  await press(canvasElement, '무기 수치 올리기', 2)
  await choose(canvasElement, '상의')
  await pick(canvasElement, '상의 강화 방식', '증폭')
  await press(canvasElement, '상의 수치 올리기', 10)
  await press(canvasElement, '하의 마법부여 선택')
  await toggle(canvasElement, '하의 마법부여', '최종 데미지 증가 +3%')
}

async function choosePants({ canvasElement }: { canvasElement: HTMLElement }) {
  await press(canvasElement, '하의 마법부여 선택')
}

function withEnchantOptions(override: RequestHandler): Handlers {
  return (detail) => [override, ...simulatorStoryHandlers.calculated(detail)]
}

async function changeSlotItems({ canvasElement }: { canvasElement: HTMLElement }) {
  await pick(canvasElement, '칭호 장비 선택', '진정한 각성을 이룬 자')
  await pick(canvasElement, '크리쳐 장비 선택', '멍멍이 잠수함')
  await pick(canvasElement, '오라 장비 선택', '열대야의 추억')
}

// 딜러 story 캐릭터가 낀 세트다.
const DEALER_SET = '4ee7bd5912cda6e2a24c1f36d5202b46'

function variantName(slotId: 'JACKET' | 'EARRING', kind: string): string {
  const variant = equipmentVariantsOf(DEALER_SET, slotId).find((found) => found.kind === kind)

  if (variant === undefined) {
    throw new Error(`${slotId} ${kind} 선택지가 없습니다.`)
  }

  return variant.item.itemName
}

async function changeVariant({ canvasElement }: { canvasElement: HTMLElement }) {
  await choose(canvasElement, '상의')
  await toggle(canvasElement, '상의 교체', variantName('JACKET', '잠식'))
}

async function changeTune({ canvasElement }: { canvasElement: HTMLElement }) {
  await toggle(canvasElement, '보조장비 조율', 'II')
  await toggle(canvasElement, '상의 조율', 'III')
}

async function chooseExalted({ canvasElement }: { canvasElement: HTMLElement }) {
  await choose(canvasElement, '귀걸이')
  await toggle(canvasElement, '귀걸이 교체', variantName('EARRING', '유일'))
  await press(canvasElement, '귀걸이 정밀도 내리기', 5)
}

async function changeOathTune({ canvasElement }: { canvasElement: HTMLElement }) {
  await openSection(canvasElement, '서약')
  await chooseCrystal(canvasElement, 10)
  await toggle(canvasElement, '결정 10 조율', 'III')
  await chooseCrystal(canvasElement, 11)
  await toggle(canvasElement, '결정 11 조율', 'II')
}

async function changeEquipmentSet({ canvasElement }: { canvasElement: HTMLElement }) {
  await pick(canvasElement, '장비 세트 선택', '그림자에 숨은 죽음 세트')
}

async function changeOathSet({ canvasElement }: { canvasElement: HTMLElement }) {
  await openSection(canvasElement, '서약')
  await pick(canvasElement, '서약 세트', '어둠에 잠긴 그림자 서약')
}

async function changeOathGrades({ canvasElement }: { canvasElement: HTMLElement }) {
  await openSection(canvasElement, '서약')
  await pick(canvasElement, '서약 본체', '전장을 태우는 용투 서약')
  await chooseCrystal(canvasElement, 11)
  const swap = await waitForElement(() =>
    [...canvasElement.querySelectorAll('button')].find(
      (button) => button.textContent === '태초 교환'
    )
  )
  swap.click()
  await press(canvasElement, '결정 1 태초 교환')
}

async function changeMistOath({ canvasElement }: { canvasElement: HTMLElement }) {
  await openSection(canvasElement, '서약')
  await pick(canvasElement, '서약 본체', '세계를 태우는 용투 서약')
}

async function changeOathUpgrade({ canvasElement }: { canvasElement: HTMLElement }) {
  await openSection(canvasElement, '서약, 진의')
  await press(canvasElement, '진의 5단계')
}

async function changeSwitching({ canvasElement }: { canvasElement: HTMLElement }) {
  await openSection(canvasElement, '아바타, 스위칭')
  await press(canvasElement, '스위칭 레벨 최대')
  await press(canvasElement, '유니크 짙편린 부위 수 올리기', 3)
}

async function chooseBestAvatar({ canvasElement }: { canvasElement: HTMLElement }) {
  await openSection(canvasElement, '아바타, 스위칭')
  await toggle(canvasElement, '아바타 프리셋', '종결')
}

async function changeInBulk({ canvasElement }: { canvasElement: HTMLElement }) {
  const buttonByName = (name: string) =>
    waitForElement(() =>
      [...canvasElement.querySelectorAll<HTMLElement>('button')].find(
        ({ textContent }) => textContent === name
      )
    )
  const reinforce = await buttonByName('일괄 적용 (무기 제외)')
  reinforce.click()
  const tune = await buttonByName('풀조율')
  tune.click()
  const bulk = await buttonByName('일괄 변경')
  bulk.click()
  await pause(STEP_SETTLE_MS)
  await toggle(canvasElement, '장비 일괄 변경', '잠식')
  await toggle(canvasElement, '마법부여 일괄 변경', '준종결')
}

async function changeWeaponTune({ canvasElement }: { canvasElement: HTMLElement }) {
  await toggle(canvasElement, '무기 조율', 'II')
}

async function chooseWeapon({ canvasElement }: { canvasElement: HTMLElement }) {
  await choose(canvasElement, '무기')
}

// 딜러 story 캐릭터가 9부위에 짙편린을 등록한 것으로 둔다.
function withNineSwitchingEquipment(detail: Detail): Detail {
  return withSwitchingEquipment(detail, 9)
}

// 딜러 story 캐릭터의 해방 무기를 해방 수치 81의 "억압 - " 아이템으로 바꾼다.
function withPendingRelease(detail: Detail): Detail {
  return withPendingReleaseWeapon(detail, 81)
}

function withCatalog(detail: Detail) {
  const role = detail.card?.role === 'buffer' ? 'buffer' : 'dealer'
  const scope = {
    jobId: detail.character.jobId,
    jobGrowId: detail.character.jobGrowId,
    role,
    mainStat: null
  } as const
  const makeup = { itemId: 'a'.repeat(32), itemRarity: '유니크', status: 'ready' } as const
  const red = { ...makeup, id: 'story-red', itemName: '찬란한 붉은빛 엠블렘' }
  const yellow = { ...makeup, id: 'story-yellow', itemName: '찬란한 노란빛 엠블렘' }
  const green = { ...makeup, id: 'story-green', itemName: '찬란한 녹색빛 엠블렘' }
  const blue = { ...makeup, id: 'story-blue', itemName: '찬란한 푸른빛 엠블렘' }
  const platinum = { ...makeup, id: 'story-platinum', itemName: '플래티넘 엠블렘' }
  const { artifacts } = enchantOptionsSchema.parse({
    slots: [],
    slotItems: [],
    simulatorCatalog: simulatorCatalogOf(simulatorArtifactDefaults())
  }).simulatorCatalog
  const legendary = {
    id: 'story-legendary',
    itemId: null,
    itemName: null,
    itemRarity: '레전더리',
    status: 'pending'
  } as const
  const simulatorCatalog = {
    emblems: {
      붉은빛: [{ ...red, ...scope }],
      노란빛: [{ ...yellow, ...scope }],
      녹색빛: [{ ...green, ...scope }],
      푸른빛: [{ ...blue, ...scope }],
      다색: [
        { ...red, ...scope },
        { ...blue, ...scope }
      ]
    },
    platinum: { normal: [{ ...platinum, ...scope }], buff: [{ ...platinum, ...scope }] },
    artifacts: {
      RED: [...artifacts.RED, legendary],
      BLUE: [...artifacts.BLUE, legendary],
      GREEN: [...artifacts.GREEN, legendary]
    }
  } satisfies SimulatorCatalog

  return [
    ...enchantOptionsHandlers.options({ ...enchantOptionsFixture, simulatorCatalog }),
    ...simulatorStoryHandlers.calculated(detail)
  ]
}

function desktop(width: 1280 | 1440) {
  return { viewport: { value: `web${width}`, isRotated: false } }
}

export const 딜러: Story = {
  ...screenStory('dealer', withCatalog),
  globals: desktop(1440)
}

export const 딜러1280: Story = { ...딜러, globals: desktop(1280) }

export const 프리셋: Story = {
  ...딜러,
  play: async ({ canvasElement }) => {
    const button = await waitForElement(() =>
      [...canvasElement.querySelectorAll<HTMLButtonElement>('button[aria-haspopup="dialog"]')].find(
        (candidate) => candidate.textContent.startsWith('프리셋')
      )
    )
    button.click()
  }
}

function withPresets(detail: Detail) {
  const presets = [18, 19].map((buffLevel, index) => ({
    slotNo: index + 1,
    name: null,
    changes: { ...NO_CHANGES, version: 1, buffLevel },
    updatedAt: '2026-12-01T00:00:00.000Z'
  }))

  return [
    adventureHandlers.unlinked,
    http.get('*/api/account/simulator-presets/:serverId/:characterId', () =>
      HttpResponse.json({ presets })
    ),
    ...withCatalog(detail)
  ]
}

export const 프리셋비교: Story = {
  ...screenStory('dealer', withPresets, undefined, adventureHandlers.member),
  play: async ({ canvas, canvasElement, userEvent }) => {
    await press(canvasElement, '무기 수치 올리기')
    await userEvent.click(await canvas.findByRole('button', { name: '프리셋' }))
    const compare = await waitForElement(() =>
      [...document.querySelectorAll<HTMLElement>('[role="tab"]')].find(
        (tab) => tab.textContent === '비교' && tab.getAttribute('aria-disabled') !== 'true'
      )
    )
    await userEvent.click(compare)
    await waitForElement(() => document.querySelector('[aria-label="프리셋 비교"]') ?? undefined)
    const list = document.querySelector('[aria-label="프리셋 1"]')
    if (list && list.getClientRects().length > 0) {
      throw new Error('비교 탭에 저장 목록이 표시됩니다.')
    }
  }
}

export const 상단점수: Story = {
  ...딜러,
  tags: ['ui-example-simulation-summary'],
  play: async ({ canvasElement }) => {
    await waitForElement(
      () => canvasElement.querySelector('[aria-label="장비 점수"] .stat-value') ?? undefined
    )
    const page = canvasElement.ownerDocument
    page.defaultView?.scrollTo({ top: page.documentElement.scrollHeight, behavior: 'instant' })
    await waitForElement(() => canvasElement.querySelector('.site-simulator-summary') ?? undefined)
  }
}

export const 값바꿈: Story = {
  ...screenStory('dealer', simulatorStoryHandlers.calculated),
  play: changeDealerEquipment
}

export const 슬롯교체: Story = {
  ...screenStory('dealer', simulatorStoryHandlers.calculated),
  play: changeSlotItems
}

export const 등급교체: Story = {
  ...screenStory('dealer', simulatorStoryHandlers.calculated),
  play: changeVariant
}

export const 조율바꿈: Story = {
  ...screenStory('dealer', simulatorStoryHandlers.calculated),
  play: changeTune
}

export const 유일장비: Story = {
  ...screenStory('dealer', simulatorStoryHandlers.calculated),
  play: chooseExalted
}

export const 서약결정조율: Story = {
  ...screenStory('dealer', simulatorStoryHandlers.calculated),
  play: changeOathTune
}

export const 장비세트: Story = {
  ...screenStory('dealer', simulatorStoryHandlers.calculated),
  play: changeEquipmentSet
}

export const 서약세트: Story = {
  ...screenStory('dealer', simulatorStoryHandlers.calculated),
  play: changeOathSet
}

export const 서약등급: Story = {
  ...screenStory('dealer', simulatorStoryHandlers.calculated),
  play: changeOathGrades
}

// 버퍼 story 캐릭터는 영겁의 안개 서약을 낀다.
export const 안개서약교체: Story = {
  ...screenStory('buffer', simulatorStoryHandlers.calculated),
  play: changeMistOath
}

export const 진의: Story = {
  ...screenStory('dealer', simulatorStoryHandlers.calculated),
  play: changeOathUpgrade
}

export const 스위칭: Story = {
  tags: ['ui-example-simulator-switching'],
  ...screenStory('dealer', simulatorStoryHandlers.calculated, withNineSwitchingEquipment),
  play: changeSwitching
}

export const 종결아바타: Story = {
  ...screenStory('dealer', simulatorStoryHandlers.calculated),
  play: chooseBestAvatar
}

export const 일괄변경: Story = {
  ...screenStory('dealer', simulatorStoryHandlers.calculated),
  play: changeInBulk
}

export const 무기조율: Story = {
  ...screenStory('buffer', simulatorStoryHandlers.calculated),
  play: changeWeaponTune
}

export const 무기교체: Story = {
  ...screenStory('dealer', simulatorStoryHandlers.calculated),
  play: chooseWeapon
}

export const 무기해방: Story = {
  ...screenStory('dealer', simulatorStoryHandlers.calculated, withPendingRelease),
  play: chooseWeapon
}

export const 빈부위: Story = {
  ...screenStory('dealer', simulatorStoryHandlers.calculated, withEmptySlots),
  play: chooseWeapon
}

export const 마법부여: Story = {
  ...screenStory('dealer', simulatorStoryHandlers.calculated),
  play: choosePants
}

export const 마법부여받는중: Story = {
  ...screenStory('dealer', withEnchantOptions(enchantOptionsHandlers.loading)),
  play: choosePants
}

export const 마법부여실패: Story = {
  ...screenStory('dealer', withEnchantOptions(enchantOptionsHandlers.failure)),
  play: choosePants
}

export const 휴대폰: Story = {
  ...딜러,
  globals: { viewport: { value: 'phone', isRotated: false } }
}

export const 서약휴대폰: Story = {
  ...휴대폰,
  play: changeOathSet
}

async function expandSockets({ canvasElement }: { canvasElement: HTMLElement }) {
  await openSection(canvasElement, '아바타, 스위칭')
  const button = await waitForElement(() =>
    [...canvasElement.querySelectorAll('button')].find(
      ({ textContent }) => textContent === '부위별 소켓'
    )
  )
  button.click()
  if (!canvasElement.querySelector('[aria-label="편집 구역"]')) {
    button.closest('section')?.scrollIntoView({ block: 'start', behavior: 'instant' })
  }
}

export const 버퍼: Story = {
  ...screenStory('buffer', withCatalog),
  globals: desktop(1440),
  play: expandSockets
}

export const 버퍼1280: Story = { ...버퍼, globals: desktop(1280) }

export const 버퍼휴대폰: Story = {
  ...버퍼,
  globals: 휴대폰.globals
}

export const 모바일오버레이: Story = {
  ...휴대폰,
  play: async ({ canvasElement }) => {
    await toggle(canvasElement, '빠른 편집', '강화, 증폭')
    await press(canvasElement, '상의 수치 올리기', 2)
    await toggle(canvasElement, '빠른 편집', '조율')
    await toggle(canvasElement, '상의 조율', 'III')
  }
}

export const 건너뜀: Story = {
  ...screenStory('dealer', simulatorStoryHandlers.skipped),
  play: changeDealerEquipment
}

export const 엔진없음: Story = screenStory('dealer', simulatorStoryHandlers.noEngine)

export const 받는중: Story = screenStory('dealer', simulatorStoryHandlers.loading)

export const 점수계산중: Story = screenStory('dealer', (detail) => [
  http.post(simulationUrl(detail.character), loadingResponse),
  ...simulatorStoryHandlers.calculated(detail)
])
