import type { Meta, StoryObj } from '@storybook/react-vite'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { StoryScreen } from '#testing/story-support/StoryScreen'
import { CharacterSkillRatesScreen } from './CharacterSimulatorScreen'
import type { RequestHandler } from 'msw'
import type { CharacterDetailView } from '#entities/character'
import { storyCharacterDetail } from '#pages/character/api/character.fixture'
import { skillRatesHandlers } from './api/skill-rates.handlers'
import { NO_CHANGES } from './model/simulator-draft'
import { encodeChanges } from './model/simulator-share'
import { CharacterSkillRatesPage } from './CharacterSimulatorPage'

const meta = {
  component: CharacterSkillRatesPage,
  title: 'Screens/스킬 퍼쿨',
  parameters: { layout: 'fullscreen' }
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

const WAIT_STEP_MS = 50
const WAIT_LIMIT_MS = 3_000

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

async function showSkills(canvas: HTMLElement): Promise<void> {
  const chip = await waitForElement(() =>
    [...canvas.querySelectorAll<HTMLElement>('[aria-label="보기"] button')].find(
      (button) => button.textContent === '스킬'
    )
  )

  chip.click()
}

// 넓은 화면에서는 칸을 누르면 레벨도 오르므로, 더 올릴 수 없는 칸을 눌러 고르기만 한다.
async function selectSkill(canvas: HTMLElement, name: string): Promise<void> {
  const cell = await waitForElement(() =>
    [...canvas.querySelectorAll<HTMLElement>('[aria-label="스킬 창"] button')].find((button) =>
      button.getAttribute('aria-label')?.startsWith(`${name} `)
    )
  )

  cell.click()
}

function skillStory(name: string | null) {
  return async ({ canvasElement }: { canvasElement: HTMLElement }): Promise<void> => {
    await showSkills(canvasElement)

    if (name !== null) {
      await selectSkill(canvasElement, name)
    }
  }
}

// 착용 무기를 레거시 태초 낫으로 바꾼 값이다.
const WEAPON_CHANGED = encodeChanges({
  ...NO_CHANGES,
  equipment: {
    WEAPON: {
      reinforce: 10,
      amplified: false,
      enchantId: null,
      potency: null,
      release: null,
      variantId: '413aebce4d4cc7c7346aa6e32e27a6dd',
      tune: 0
    }
  }
})

// 묶음 fixture의 skillId로, 세례의 불길은 습득 상한까지 올리고 성화와 배우지 않은 스킬은 올리고 참수는 내린 값이다.
const SKILL_CHANGED = encodeChanges({
  ...NO_CHANGES,
  skillLevels: { 2: 1, 3: 46, 4: 37, 5: 11 }
})

// 참수의 개화를 다른 갈래로 바꾸고 강화를 지운 뒤 성화를 강화한 값이다.
const UPGRADES_CHANGED = encodeChanges({
  ...NO_CHANGES,
  skillUpgrades: { evolution: { 4: 1 }, enhancement: { 4: 0, 5: 2 } }
})

// 세례의 불길을 습득 상한까지 올려 남은 SP가 성화 한 레벨 SP보다 적다.
const SP_SHORT = encodeChanges({ ...NO_CHANGES, skillLevels: { 3: 46 } })

const OATH_OPTION_CHANGED = encodeChanges({
  ...NO_CHANGES,
  oath: { ...NO_CHANGES.oath, set: 16202 },
  oathSetOption: '페어리 : 페어리 랜드'
})

const PLATINUM_CHANGED = encodeChanges({
  ...NO_CHANGES,
  avatarPreset: 'best',
  platinumLevels: { title: 75, creature: null, weaponAvatar: 80 }
})

function showControl(
  section: '장비' | '서약' | '아바타, 스위칭',
  label: string
): NonNullable<Story['play']> {
  return async ({ canvasElement }) => {
    const title = await waitForElement(
      () =>
        canvasElement.querySelector<HTMLButtonElement>('[aria-label="칭호 장비 선택"]') ?? undefined
    )
    if (section === '장비') {
      title.click()
    } else {
      const sections = canvasElement.querySelector('[aria-label="편집 구역"]')
      if (sections) {
        const chip = await waitForElement(() =>
          [...sections.querySelectorAll('button')].find((button) => button.textContent === section)
        )
        chip.click()
      }
    }
    const control = await waitForElement(
      () => canvasElement.ownerDocument.querySelector(`[aria-label="${label}"]`) ?? undefined
    )
    control.scrollIntoView({ block: 'center', behavior: 'instant' })
  }
}

// Base UI Tooltip은 trigger의 mouseenter를 직접 듣는다.
function hoverIcon(name: string): NonNullable<Story['play']> {
  return async ({ canvasElement }) => {
    const icon = await waitForElement(
      () => canvasElement.querySelector(`tbody [role="img"][aria-label="${name}"]`) ?? undefined
    )

    icon.scrollIntoView({ block: 'center', behavior: 'instant' })
    icon.parentElement?.dispatchEvent(new MouseEvent('mouseenter'))
  }
}

const PHONE = { viewport: { value: 'phone', isRotated: false } }

function screenStory(
  handlers: (detail: CharacterDetailView) => RequestHandler[],
  savedChanges?: string
): Story {
  const detail = storyCharacterDetail('dealer')
  const { serverId, characterId } = detail.character

  return {
    parameters: { msw: handlers(detail) },
    render: () => (
      <StoryFrame>
        <StoryScreen>
          <CharacterSkillRatesScreen
            serverId={serverId}
            characterId={characterId}
            savedChanges={savedChanges}
          />
        </StoryScreen>
      </StoryFrame>
    )
  }
}

export const 표: Story = {
  ...screenStory(skillRatesHandlers.table),
  play: async ({ canvas }) => {
    const table = await canvas.findByRole('heading', { name: '스킬 퍼쿨', level: 2 })
    table.scrollIntoView({ block: 'center', behavior: 'instant' })
  }
}

export const 장비보기: Story = screenStory(skillRatesHandlers.leveling)

export const 계산내역: Story = {
  ...screenStory(skillRatesHandlers.table),
  play: hoverIcon('세례의 불길')
}

export const 장비바꿈: Story = screenStory(skillRatesHandlers.table, WEAPON_CHANGED)

export const 서약선택지: Story = {
  ...screenStory(skillRatesHandlers.table, OATH_OPTION_CHANGED),
  play: showControl('서약', '서약 세트 선택지')
}

export const 서약선택지휴대폰: Story = { ...서약선택지, globals: PHONE }

export const 플래티넘레벨: Story = {
  ...screenStory(skillRatesHandlers.table, PLATINUM_CHANGED),
  play: showControl('장비', '칭호 플래티넘 레벨')
}

export const 플래티넘레벨휴대폰: Story = { ...플래티넘레벨, globals: PHONE }

export const 무기아바타레벨: Story = {
  ...screenStory(skillRatesHandlers.table, PLATINUM_CHANGED),
  play: showControl('아바타, 스위칭', '레어 무기 아바타 레벨')
}

export const 진의: Story = {
  ...screenStory(skillRatesHandlers.table),
  play: showControl('아바타, 스위칭', '첫 번째 진의 선택지')
}

export const 진의휴대폰: Story = { ...진의, globals: PHONE }

export const 휴대폰: Story = {
  ...screenStory(skillRatesHandlers.table, WEAPON_CHANGED),
  globals: PHONE
}

export const 표없는전직: Story = screenStory(skillRatesHandlers.unsupported)

export const 실패: Story = screenStory(skillRatesHandlers.failed)

export const 받는중: Story = screenStory(skillRatesHandlers.loading)

export const 스킬: Story = {
  ...screenStory(skillRatesHandlers.leveling, SKILL_CHANGED),
  play: skillStory('세례의 불길')
}

export const 스킬개화강화: Story = {
  ...screenStory(skillRatesHandlers.leveling, UPGRADES_CHANGED),
  play: skillStory('참수')
}

export const 스킬개화강화휴대폰: Story = { ...스킬개화강화, globals: PHONE }

export const 스킬상태: Story = {
  ...screenStory(skillRatesHandlers.leveling),
  play: skillStory('배우지 않은 스킬')
}

export const 스킬SP모자람: Story = {
  ...screenStory(skillRatesHandlers.leveling, SP_SHORT),
  play: skillStory('성화')
}

export const 스킬받는중: Story = {
  ...screenStory(skillRatesHandlers.levelingCatalogLoading),
  play: skillStory(null)
}

export const 스킬실패: Story = {
  ...screenStory(skillRatesHandlers.levelingCatalogFailed),
  play: skillStory(null)
}

export const 스킬휴대폰: Story = {
  ...screenStory(skillRatesHandlers.leveling, SKILL_CHANGED),
  globals: PHONE,
  play: skillStory(null)
}

export const 스킬휴대폰시트: Story = {
  ...screenStory(skillRatesHandlers.leveling, SKILL_CHANGED),
  globals: PHONE,
  play: skillStory('세례의 불길')
}

export const 보스데미지: Story = {
  ...screenStory(skillRatesHandlers.boss, WEAPON_CHANGED),
  play: async ({ canvasElement }) => {
    const tab = await waitForElement(() =>
      [...canvasElement.querySelectorAll<HTMLElement>('[aria-label="표 선택"] button')].find(
        (button) => button.textContent === '보스 데미지'
      )
    )
    tab.scrollIntoView({ block: 'center', behavior: 'instant' })
    tab.click()
  }
}

export const 보스데미지휴대폰: Story = { ...보스데미지, globals: PHONE }
