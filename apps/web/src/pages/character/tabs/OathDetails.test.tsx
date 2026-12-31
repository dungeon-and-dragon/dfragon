// @vitest-environment jsdom
import type { RequestHandler } from 'msw'
import { act } from 'react'
import { createPortal } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { CharacterDetailView } from '#entities/character'
import { characterDetailFixture } from '#entities/character/api/character-detail.fixture'
import {
  type GameTextTone,
  gameTextToneClasses,
  type OathCatalog,
  useOathCatalog
} from '#entities/catalog'
import { oathCatalogFixture } from '#entities/catalog/api/oath-catalog.fixture'
import { oathCatalogHandlers } from '#entities/catalog/api/oath-catalog.handlers'
import { skillWindowHandlers } from '#entities/catalog/api/skill-window.handlers'
import { server } from '#testing/test-support/msw-server'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import { EquipmentTab } from './EquipmentTab'

// 세트 번호와 고른 선택지 이름은 딜러 fixture의 용투 서약이고, 서약 본체 아이콘은 딜러 서약의 태초 등급으로 고른다.
const OATH_CATALOG: OathCatalog = {
  ...oathCatalogFixture.characterDetail,
  items: [
    ...oathCatalogFixture.characterDetail.items,
    {
      name: '세계를 태우는 용투 서약',
      rarity: '태초',
      icon: 'https://skilltab.test/oath-item/primordial.webp'
    }
  ]
}

let container: HTMLDivElement
let root: Root
let probe: HTMLOutputElement

beforeEach(() => {
  container = document.createElement('div')
  probe = document.createElement('output')
  document.body.append(container, probe)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  vi.restoreAllMocks()
  container.remove()
  probe.remove()
})

// 서약 데이터가 없을 때와 받는 중일 때 화면이 같아, 같은 캐시를 읽는 이 컴포넌트로 응답을 받았는지 본다.
function CatalogStatusProbe(): React.JSX.Element {
  return createPortal(useOathCatalog().status, probe)
}

async function render(
  detail: CharacterDetailView,
  catalog: RequestHandler = oathCatalogHandlers.notUploaded
): Promise<void> {
  server.use(catalog, ...skillWindowHandlers([]))
  await act(async () =>
    root.render(
      <TestQueryClient>
        <CatalogStatusProbe />
        <EquipmentTab detail={detail} />
      </TestQueryClient>
    )
  )
  await vi.waitFor(() => expect(probe.textContent).toBe('success'))
}

function section(name: string): HTMLElement {
  const found = container.querySelector<HTMLElement>(`section[aria-label="${name}"]`)

  if (found === null) {
    throw new Error(`${name} 영역이 없다`)
  }

  return found
}

function hasTone(segment: Element | null | undefined, tone: GameTextTone): boolean {
  const className = gameTextToneClasses[tone]
  if (segment == null || className === '') {
    return false
  }

  return className.split(' ').every((name) => segment.className.split(' ').includes(name))
}

function upgradeTrigger(): HTMLButtonElement {
  const button = section('묵언의 진의').querySelector('button')

  if (button === null) {
    throw new Error('진의 효과 버튼이 없다')
  }

  return button
}

function upgradeSteps(): (string | null)[] {
  return [...section('묵언의 진의').querySelectorAll('[data-oath-step]')].map((cell) =>
    cell.getAttribute('data-choice')
  )
}

function upgradeDialog(): HTMLElement | null {
  return document.querySelector('[role="dialog"]:not([hidden])')
}

function upgradeEffects(): Record<string, string> {
  const dialog = upgradeDialog()

  if (dialog === null) {
    throw new Error('현재 적용 효과 팝업이 열려 있지 않다')
  }

  expect(dialog.textContent).toContain('현재 적용 효과')

  return Object.fromEntries(
    [...dialog.querySelectorAll('dt')].map((term) => [
      term.textContent,
      term.nextElementSibling?.textContent ?? ''
    ])
  )
}

it('딜러의 서약, 세트, 결정을 그린다', async () => {
  await render(characterDetailFixture('dealer'))

  expect(container.textContent).not.toContain('655pt')
  expect(container.textContent).toContain('야망의 용투 서약2,780pt최종 데미지 +9%')
  const summary = section('서약 결정')
  expect(summary.textContent).toBe('세계를 태우는 용투 서약태초 3에픽 8')
  expect(summary.textContent).not.toContain('광휘 결정')
  expect(summary.querySelectorAll('img')).toHaveLength(2)
  expect(summary.querySelector('img')?.src).toContain('5573cd49fa3b6248104b8b1319ef5671')
  await act(async () => summary.querySelector('button')?.click())
  const slots = [...document.querySelectorAll('[role="dialog"] li')].map((row) => row.textContent)
  expect(upgradeDialog()?.querySelector('h2')?.textContent).toBe('세계를 태우는 용투 서약')
  expect(upgradeDialog()?.textContent).not.toContain('개 조율')
  expect(slots).toHaveLength(11)
  expect(document.querySelectorAll('[role="dialog"] li img')).toHaveLength(11)
  expect(slots[0]).toBe('용투 : 완전한 광휘 결정III')
  expect(slots[6]).toBe('용투 : 완전한 광휘 결정I')
  expect(slots[7]).toBe('용투 : 완전한 광휘 결정')
  expect(slots.slice(8)).toEqual(Array(3).fill('용투 : 태초의 광휘 결정'))
  expect(container.querySelector('section[aria-label="서약 세트 효과"]')).toBeNull()
  expect(container.querySelector('section[aria-label="서약의 가호"]')).toBeNull()
})

it('진의 9단계를 강화하면 단계 순으로 막대를 채우고 아래에 효과 이름을 표시하지 않는다', async () => {
  await render(characterDetailFixture('dealer'))

  const trigger = upgradeTrigger()
  expect(trigger.getAttribute('aria-label')).toBe('묵언의 진의 9 / 9단계')
  expect(upgradeSteps()).toEqual([
    'cooldown',
    'cooldown',
    'cooldown',
    'finalDamage',
    'speed',
    'speed',
    'speed',
    'speed',
    'speed'
  ])
  expect(trigger.textContent).toBe('묵언의 진의9 / 9단계')
})

it('진의를 배우지 않았으면 아홉 칸을 비우고 팝업에 적용 효과가 없다고 표시한다', async () => {
  await render(characterDetailFixture('buffer'))

  const trigger = upgradeTrigger()
  expect(container.textContent).not.toContain('레어 Ⅱ')
  expect(trigger.getAttribute('aria-label')).toBe('묵언의 진의 0 / 9단계')
  expect(upgradeSteps()).toEqual(Array(9).fill(null))
  expect(trigger.textContent).toBe('묵언의 진의0 / 9단계')

  await act(async () => trigger.click())

  expect(upgradeDialog()?.textContent).toContain('적용 중인 효과가 없습니다.')
})

it('진의 일부를 강화하면 배운 단계만 채우고 응답의 적용 효과를 표시한다', async () => {
  const dealer = characterDetailFixture('dealer')
  const upgrade = dealer.oath?.info?.oathUpgrade

  if (upgrade == null) {
    throw new Error('dealer fixture에 진의가 없다')
  }

  upgrade.options[0].optionName = '깨어난 서약'
  upgrade.options = upgrade.options.slice(0, 7).reverse()
  upgrade.status = [
    { key: '최종 데미지 증가', value: '19.3%' },
    { key: '서약 포인트', value: 70 },
    { key: '모험가 명성', value: 2800 }
  ]
  await render(dealer)

  const trigger = upgradeTrigger()
  expect(trigger.getAttribute('aria-label')).toBe('묵언의 진의 7 / 9단계')
  expect(upgradeSteps()).toEqual([
    'oathPoint',
    'cooldown',
    'cooldown',
    'finalDamage',
    'speed',
    'speed',
    'speed',
    null,
    null
  ])
  expect(trigger.textContent).toBe('묵언의 진의7 / 9단계')

  await act(async () => trigger.click())

  expect(upgradeEffects()).toEqual({
    '최종 데미지 증가': '19.3%',
    '서약 포인트': '+70',
    '모험가 명성': '+2,800'
  })
})

it('진의 막대를 누르면 적용 효과 합계가 열리고 Esc나 재클릭으로 닫힌다', async () => {
  await render(characterDetailFixture('dealer'))

  const trigger = upgradeTrigger()
  expect(trigger.getAttribute('aria-expanded')).toBe('false')
  expect(upgradeDialog()).toBeNull()

  await act(async () => trigger.click())

  expect(trigger.getAttribute('aria-expanded')).toBe('true')
  expect(upgradeEffects()).toEqual({
    '최종 데미지 증가': '26.5%',
    '스킬 쿨타임 감소': '22.1%',
    '특수 오브젝트 데미지': '12%',
    공격속도: '20%',
    캐스트속도: '20%',
    이동속도: '20%',
    '모험가 명성': '+3,600',
    버프력: '+7,200'
  })

  await act(async () => {
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  })

  expect(trigger.getAttribute('aria-expanded')).toBe('false')
  expect(upgradeDialog()).toBeNull()

  await act(async () => trigger.click())
  expect(trigger.getAttribute('aria-expanded')).toBe('true')

  await act(async () => trigger.click())
  expect(trigger.getAttribute('aria-expanded')).toBe('false')
  expect(upgradeDialog()).toBeNull()
})

it('진의 막대에 마우스를 올리면 효과가 열리고 영역을 벗어나면 닫힌다', async () => {
  await render(characterDetailFixture('dealer'))

  const trigger = upgradeTrigger()
  await act(async () => {
    trigger.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }))
    trigger.dispatchEvent(new MouseEvent('mouseenter'))
  })

  expect(trigger.getAttribute('aria-expanded')).toBe('true')
  expect(upgradeDialog()?.textContent).toContain('현재 적용 효과')

  await act(async () => {
    trigger.dispatchEvent(
      new MouseEvent('mouseleave', {
        clientX: 500,
        clientY: 500,
        relatedTarget: document.body
      })
    )
  })

  await vi.waitFor(() => expect(trigger.getAttribute('aria-expanded')).toBe('false'))
  expect(upgradeDialog()).toBeNull()
})

it('결정을 일부만 착용해도 조율 여부와 관계없이 슬롯 순서로 표시한다', async () => {
  const dealer = characterDetailFixture('dealer')
  const oath = dealer.oath

  if (oath === null) {
    throw new Error('dealer fixture에 서약이 없다')
  }

  const crystal = oath.crystal.slice(5, 10).reverse()
  await render({ ...dealer, oath: { ...oath, crystal } })

  const summary = section('서약 결정')
  expect(summary.textContent).toBe('세계를 태우는 용투 서약태초 2에픽 3')
  await act(async () => summary.querySelector('button')?.click())
  const slots = [...document.querySelectorAll('[role="dialog"] li')].map((row) => row.textContent)
  expect(slots).toEqual([
    '용투 : 완전한 광휘 결정III',
    '용투 : 완전한 광휘 결정I',
    '용투 : 완전한 광휘 결정',
    '용투 : 태초의 광휘 결정',
    '용투 : 태초의 광휘 결정'
  ])
})

it('조율한 결정이 없어도 유니크, 레전더리, 에픽을 모두 표시한다', async () => {
  await render(characterDetailFixture('buffer'))
  await act(async () => section('서약 결정').querySelector('button')?.click())

  const slots = [...document.querySelectorAll('[role="dialog"] li')].map((row) => row.textContent)
  expect(slots).toHaveLength(11)
  expect(slots.filter((name) => name === '용투 : 희미한 광휘 결정')).toHaveLength(8)
  expect(slots.filter((name) => name === '용투 : 선명한 광휘 결정')).toHaveLength(1)
  expect(slots.filter((name) => name === '용투 : 완전한 광휘 결정')).toHaveLength(2)
})

it('착용한 결정이 없을 때만 빈 상태를 표시한다', async () => {
  const detail = characterDetailFixture('dealer')
  if (detail.oath === null) {
    throw new Error('dealer fixture에 서약이 없다')
  }

  detail.oath.crystal = []
  await render(detail)
  await act(async () => section('서약 결정').querySelector('button')?.click())
  expect(upgradeDialog()?.textContent).toContain('착용한 결정이 없습니다.')
})

it('서약이 없으면 장비 표를 유지하고 서약 상세는 숨긴다', async () => {
  await render({ ...characterDetailFixture('dealer'), oath: null })

  expect(container.querySelector('section[aria-label="서약 상세"]')).toBeNull()
  expect(container.querySelector('table')).not.toBeNull()
})

it('장비 탭에 세트 요약을 한 번만 표시하고 세 선택지 중 고른 항목을 표시한다', async () => {
  await render(characterDetailFixture('dealer'), oathCatalogHandlers.catalog(OATH_CATALOG))

  expect(
    container.querySelector('img[src="https://skilltab.test/oath-set/16204.png"]')
  ).not.toBeNull()
  expect(container.textContent).toContain('야망의 용투 서약2,780pt최종 데미지 +9%')
  expect(container.textContent?.match(/야망의 용투 서약/g)).toHaveLength(1)
  expect(container.textContent).toContain('용투 : 세계를 태우는 불꽃')
  const cards = [
    ...section('서약 상세').querySelectorAll<HTMLButtonElement>('button[aria-haspopup=dialog]')
  ]
  expect(container.textContent).not.toContain('모든 속도 +20%')
  await act(async () => cards[0].click())
  expect(cards.slice(0, 3).map((card) => card.getAttribute('aria-current'))).toEqual([
    'true',
    null,
    null
  ])
  expect(
    [...(upgradeDialog()?.querySelectorAll('p > span') ?? [])].map((line) => line.textContent)
  ).toEqual(['[투룡의 불꽃] [장비 발동 옵션]', '모든 속도 +20%', '[용투장의 난 세트] 장착 시'])
  expect(cards[0].textContent).toBe('용투 : 세계를 태우는 불꽃')
  expect(section('서약 결정').querySelector('button')?.textContent).toContain(
    '세계를 태우는 용투 서약'
  )
  expect(
    section('서약 결정')
      .querySelector('button > span:first-child > span:first-child > img')
      ?.getAttribute('src')
  ).toBe('https://skilltab.test/oath-item/primordial.webp')
  expect(section('서약 결정').textContent).toBe('세계를 태우는 용투 서약태초 3에픽 8')
  await act(async () => cards[0].click())
  await act(async () => section('서약 결정').querySelector('button')?.click())
  const title = upgradeDialog()?.querySelector('h2')
  expect(title?.textContent).toBe('세계를 태우는 용투 서약')
  expect(title?.querySelector('img')?.src).toBe('https://skilltab.test/oath-item/primordial.webp')
})

it('고르지 않은 선택지 카드도 문구를 조각의 tone 색으로 그린다', async () => {
  await render(characterDetailFixture('dealer'), oathCatalogHandlers.catalog(OATH_CATALOG))

  const [, rage, shout] = [
    ...section('서약 상세').querySelectorAll<HTMLButtonElement>('button[aria-haspopup=dialog]')
  ]
  await act(async () => rage.click())
  expect(hasTone(upgradeDialog()?.querySelector('p span span'), 'rarity-primordial')).toBe(true)
  await act(async () => rage.click())
  await act(async () => shout.click())
  expect(hasTone(upgradeDialog()?.querySelector('p span span'), 'increase')).toBe(true)
})

it('서약 데이터에 없는 세트는 지금 화면대로 그린다', async () => {
  await render(
    characterDetailFixture('dealer'),
    oathCatalogHandlers.catalog({ ...OATH_CATALOG, sets: [] })
  )

  expect(container.textContent).toContain('야망의 용투 서약2,780pt최종 데미지 +9%')
  expect(container.textContent).not.toContain('용투 : 승리의 함성')
  expect(section('서약 상세').textContent).toContain('용투 : 세계를 태우는 불꽃')
  expect(section('서약 결정').querySelector('button')?.textContent).toContain(
    '세계를 태우는 용투 서약'
  )
})

it('세트가 없는 서약도 서약 본체에 서약 데이터의 아이콘을 둔다', async () => {
  const buffer = characterDetailFixture('buffer')
  const oath = buffer.oath
  if (oath === null) {
    throw new Error('buffer fixture에 서약이 없다')
  }
  const withoutSet = { ...buffer, oath: { ...oath, setInfo: null } }
  const catalog: OathCatalog = {
    ...OATH_CATALOG,
    items: [
      {
        name: '영겁의 안개 서약',
        rarity: '에픽',
        icon: 'https://skilltab.test/oath-item/mist-epic.webp'
      }
    ]
  }

  await render(withoutSet, oathCatalogHandlers.catalog(catalog))

  expect(section('서약 결정').querySelector('button')?.textContent).toContain('영겁의 안개 서약')
  expect(
    section('서약 결정')
      .querySelector('button > span:first-child > span:first-child > img')
      ?.getAttribute('src')
  ).toBe('https://skilltab.test/oath-item/mist-epic.webp')
})

it('서약 데이터가 없으면 서약 본체에 아이콘을 두지 않는다', async () => {
  const buffer = characterDetailFixture('buffer')
  const oath = buffer.oath
  if (oath === null) {
    throw new Error('buffer fixture에 서약이 없다')
  }

  await render({ ...buffer, oath: { ...oath, setInfo: null } })

  await act(async () => section('서약 결정').querySelector('button')?.click())
  expect(upgradeDialog()?.querySelector('h2')?.textContent).toBe('영겁의 안개 서약')
  expect(
    section('서약 결정').querySelector('button > span:first-child > span:first-child > img')
  ).toBeNull()
})

function mockMobileWidth(): void {
  const matchMedia = window.matchMedia.bind(window)
  vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
    Object.assign(matchMedia(query), { matches: query === '(width < 768px)' })
  )
}

async function closeSheet(): Promise<void> {
  const close = upgradeDialog()?.querySelector<HTMLButtonElement>('button[aria-label="닫기"]')
  expect(close).toBeTruthy()
  await act(async () => close?.click())
  await vi.waitFor(() => expect(upgradeDialog()).toBeNull())
}

it('모바일에서는 시트에서 다른 서약 옵션을 비교해도 착용한 옵션이 유지된다', async () => {
  mockMobileWidth()
  await render(characterDetailFixture('dealer'), oathCatalogHandlers.catalog(OATH_CATALOG))
  const [equipped, rage] = section('서약 상세').querySelectorAll('button')
  await act(async () => rage.click())
  const sheet = upgradeDialog()
  expect(sheet?.querySelector('h2 span > span:not([aria-hidden])')?.textContent).toBe(
    '용투 : 용의 분노'
  )
  expect(sheet?.querySelector('div:not([inert]) > p')?.textContent).toBe('분노')
  expect(sheet?.querySelectorAll('[inert] p')).toHaveLength(2)
  const body = sheet?.querySelector('div:not([inert]) > p')?.parentElement
  if (!body) {
    throw new Error('선택한 서약 설명이 없다')
  }

  body.scrollTop = 30
  expect(body.scrollTop).toBe(30)
  const choices = sheet?.querySelectorAll<HTMLButtonElement>('button[aria-pressed]')
  expect(choices).toHaveLength(3)
  await act(async () => choices?.[2].click())
  expect(sheet?.querySelector('h2 span > span:not([aria-hidden])')?.textContent).toBe(
    '용투 : 승리의 함성'
  )
  expect(sheet?.querySelector('div:not([inert]) > p')?.textContent).toBe('[함성]')
  expect(sheet?.querySelector('div:not([inert]) > p')?.parentElement?.scrollTop).toBe(0)
  expect(choices?.[2].getAttribute('aria-pressed')).toBe('true')
  await closeSheet()
  expect(equipped.getAttribute('aria-current')).toBe('true')
  await act(async () => equipped.click())
  expect(upgradeDialog()?.querySelector('div:not([inert]) > p')?.textContent).toContain(
    '모든 속도 +20%'
  )
})

it('모바일에서 결정과 진의 시트를 각각 열고 닫는다', async () => {
  mockMobileWidth()
  await render(characterDetailFixture('dealer'))
  await act(async () => section('서약 결정').querySelector('button')?.click())
  expect(upgradeDialog()?.querySelectorAll('li')).toHaveLength(11)
  await closeSheet()
  await act(async () => upgradeTrigger().click())
  expect(upgradeEffects()['최종 데미지 증가']).toBe('26.5%')
  await closeSheet()
})
