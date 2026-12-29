// @vitest-environment jsdom
import { HttpResponse, http } from 'msw'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { type CharacterDetailView, rarityTextClasses } from '#entities/character'
import { characterDetailFixture } from '#entities/character/api/character-detail.fixture'
import { oathCatalogHandlers } from '#entities/catalog/api/oath-catalog.handlers'
import { server } from '#testing/test-support/msw-server'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import { ITEM_DETAIL_URL } from '#widgets/item-tooltip/api/item-detail.handlers'
import { storyItemDetail } from '#widgets/item-tooltip/api/item-detail.fixture'
import { skillWindowHandlers } from '#entities/catalog/api/skill-window.handlers'
import {
  storyBuffSkillWindowCatalog,
  storySkillWindowCatalog
} from '#pages/character/api/character.fixture'
import { EquipmentTab } from './EquipmentTab'

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  server.use(
    oathCatalogHandlers.notUploaded,
    ...skillWindowHandlers([storySkillWindowCatalog, storyBuffSkillWindowCatalog])
  )
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

async function render(detail: CharacterDetailView): Promise<void> {
  await act(async () =>
    root.render(
      <TestQueryClient>
        <EquipmentTab detail={detail} />
      </TestQueryClient>
    )
  )
}

function rowTexts(): string[][] {
  return [...container.querySelectorAll('tbody tr')].map((row) =>
    [...row.querySelectorAll('td')].map((cell) => cell.textContent ?? '')
  )
}

it('딜러 장비 13칸 뒤에 오라와 크리쳐를 그리고 정밀도는 장비 이름 오른쪽에 둔다', async () => {
  const detail = characterDetailFixture('dealer')
  Object.assign(detail.equipment.equipment[9], {
    tune: [{ level: 2, setPoint: 265 }],
    potency: { value: 90 }
  })
  Object.assign(detail.creature!, { itemName: '[이벤트]운명을 담는 재단사' })
  await render(detail)

  const rows = rowTexts()
  expect(rows).toHaveLength(15)
  expect(rows[0]).toEqual(['무기', '재앙의 송곳니', '+10', '모든 속성 강화 +15'])
  expect(rows[1].slice(0, 3)).toEqual(['칭호', '프로스트의 전설 플래티넘[35Lv]', '-'])
  expect(rows[9]).toEqual([
    '반지',
    '거룩한 희생의 반지II90%',
    '-',
    '최종 데미지 증가 +1%, 모든 속성 강화 +35'
  ])
  expect(rows[12].slice(0, 3)).toEqual(['귀걸이', '강인한 절제의 귀걸이', '+8'])
  expect(rows[13]).toEqual(['오라', '고결한 영혼의 잔상', '-', ''])
  expect(rows[14].slice(0, 2)).toEqual(['크리쳐', '[이벤트]운명을 담는 재단사'])
  expect(container.querySelector('tbody img')?.getAttribute('src')).toBe(
    'https://img-api.neople.co.kr/df/items/89c42c1d02e6749244ce518e9b34e1c7'
  )
  expect(container.textContent).toContain('로열 페어리 세트2,615pt')
  expect(container.textContent).not.toContain('안개 융화')
})

it('크리쳐 오른쪽 두 칸에 아티팩트를 가로로 나열하고 모바일에서는 세로로 배치한다', async () => {
  const detail = characterDetailFixture('dealer')
  const artifacts = detail.creature!.artifact
  const dotColors = ['bg-fg-danger', 'bg-score-dealer', 'bg-fg-success']

  Object.assign(artifacts[1], { itemName: '기민한 [이벤트]적룡의 날개' })
  await render(detail)

  const row = container.querySelector<HTMLTableRowElement>('tbody tr:last-child')!

  expect(row.cells).toHaveLength(3)
  expect(row.cells[0].textContent).toBe('크리쳐')
  expect(row.cells[2].colSpan).toBe(2)

  const list = row.cells[2].querySelector('ul[aria-label="아티팩트"]')!
  expect([...list.classList]).toEqual(expect.arrayContaining(['flex', 'max-sm:flex-col']))

  const items = [...list.querySelectorAll('li')]

  expect(items.map((item) => item.textContent)).toEqual([
    '타오르는 황혼의 공명',
    '기민한 [이벤트]적룡의 날개',
    '빛을 머금은 이슬'
  ])

  for (const [index, item] of items.entries()) {
    expect(item.querySelector(`.${dotColors[index]}`)).not.toBeNull()
    expect(item.querySelector('img')?.src).toContain(artifacts[index].itemId)
  }

  expect(items[0].querySelector('b')?.classList.contains(rarityTextClasses.unique)).toBe(true)
  expect(items[1].querySelector('b')?.classList.contains(rarityTextClasses.rare)).toBe(true)
  expect(list.querySelector('[tabindex="0"]')).toBeNull()
  expect(artifacts[0].itemName).toBe('[이벤트]타오르는 황혼의 공명')
})

it('이름 있는 아티팩트만 크리쳐 옆에 두고 모두 없으면 오른쪽을 비운다', async () => {
  const detail = characterDetailFixture('dealer')
  const creature = detail.creature!
  const [, blue, green] = creature.artifact
  const empty = { ...green, itemId: null, itemName: null }

  await render({ ...detail, creature: { ...creature, artifact: [empty, blue] } })

  expect(rowTexts().at(-1)).toEqual(['크리쳐', '운명을 담는 재단사', '기민한 적룡의 날개'])
  expect(container.querySelector('tbody tr:last-child .bg-score-dealer')).not.toBeNull()

  await render({ ...detail, creature: { ...creature, artifact: [] } })

  expect(rowTexts().at(-1)).toEqual(['크리쳐', '운명을 담는 재단사', ''])
  expect(container.querySelector('[aria-label="아티팩트"]')).toBeNull()
})

it('크리쳐 없이 장착한 아티팩트를 슬롯 색 점과 등급 색 이름으로 보인다', async () => {
  const detail = characterDetailFixture('dealer')
  const artifacts = detail.creature!.artifact
  await render({
    ...detail,
    equipment: { equipment: [], setItemInfo: [] },
    avatar: [],
    creature: {
      itemId: null,
      itemName: null,
      itemRarity: null,
      artifact: [...artifacts, { ...artifacts[0], itemId: null, itemName: null }]
    },
    oath: null
  })

  expect(rowTexts()).toEqual([
    ['아티팩트', '타오르는 황혼의 공명', '', ''],
    ['아티팩트', '기민한 적룡의 날개', '', ''],
    ['아티팩트', '빛을 머금은 이슬', '', '']
  ])
  const rows = [...container.querySelectorAll('tbody tr')]
  const dotColors = ['bg-fg-danger', 'bg-score-dealer', 'bg-fg-success']
  for (const [index, row] of rows.entries()) {
    const color = dotColors[index]
    expect(row.querySelector(`td:first-child .${color}`)).not.toBeNull()
    expect(row.querySelector(`td:nth-child(2) .${color}`)).not.toBeNull()
  }
  expect(rows[0].querySelector('b')?.classList.contains(rarityTextClasses.unique)).toBe(true)
  expect(rows[1].querySelector('b')?.classList.contains(rarityTextClasses.rare)).toBe(true)
})

it('장비 줄 바로 아래에 서약 세트 이름, 서약 포인트와 최종 데미지 보너스 줄을 둔다', async () => {
  server.use(
    oathCatalogHandlers.catalog({
      version: 'synthetic',
      sets: [
        { setId: 16204, name: '야망의 용투 서약', icon: 'dragon.png', options: [] },
        { setId: 16202, name: '태고의 페어리 서약', icon: 'fairy.png', options: [] }
      ],
      items: []
    })
  )
  await render(characterDetailFixture('dealer'))

  await vi.waitFor(() => {
    expect(container.querySelector<HTMLImageElement>('img[alt="장비"]')?.src).toContain(
      '/fairy.png'
    )
    expect(container.querySelector<HTMLImageElement>('img[alt="서약"]')?.src).toContain(
      '/dragon.png'
    )
  })
  const equipment = container.querySelector('img[alt="장비"]')!
  const summary = equipment.parentElement!.parentElement!
  expect(summary.nextElementSibling?.getAttribute('aria-label')).toBe('서약 상세')
  const strips = [...summary.children].map((strip) => strip.textContent)
  expect(strips).toEqual([
    '로열 페어리 세트2,615pt',
    '야망의 용투 서약2,780pt최종 데미지 +9%',
    '16 / 20'
  ])
})

it('마법부여는 중요 옵션을 첫 줄에, 나머지 옵션을 다음 줄에 더 작고 흐리게 두고 600px 미만에서는 숨긴다', async () => {
  await render(characterDetailFixture('dealer'))

  const enchantCell = container.querySelectorAll('tbody tr')[3].querySelectorAll('td')[3]
  const [main, minor] = enchantCell.children

  expect([...enchantCell.children].map((line) => line.textContent)).toEqual([
    '최종 데미지 증가 +3%',
    '공격력 +10, 올스탯 +40, 크리티컬 +5%'
  ])
  expect([...main.classList]).toEqual(
    expect.arrayContaining(['block', 'text-xs', 'text-game-enchant'])
  )
  expect([...minor.classList]).toEqual(
    expect.arrayContaining(['block', 'text-2xs', 'text-fg-muted', 'max-sm:hidden'])
  )
})

it('버퍼의 재련과 버프 패시브 스킬 마법부여를 그린다', async () => {
  await render(characterDetailFixture('buffer'))

  const rows = rowTexts()
  expect(rows[0][2]).toBe('재련 8')
  expect(rows[2][3]).toBe('버프 패시브 스킬 +3, 올스탯 +100')
})

it('장비, 세트, 서약, 버프, 크리쳐, 오라가 모두 없으면 표와 위 줄을 그리지 않는다', async () => {
  const detail = characterDetailFixture('dealer')
  await render({
    ...detail,
    equipment: { equipment: [], setItemInfo: [] },
    creature: null,
    avatar: [],
    mistAssimilation: null,
    buff: { equipment: null, avatar: null, creature: null },
    oath: null
  })

  expect(container.querySelector('table')).toBeNull()
  expect(container.children[0].children).toHaveLength(0)
})

it('장비에 마우스를 올리면 그 장비의 itemId로 받은 아이템 정보를 tooltip으로 보인다', async () => {
  const requestedItemIds: string[] = []
  const detail = characterDetailFixture('dealer')

  server.use(
    http.get(ITEM_DETAIL_URL, ({ params }) => {
      const itemId = String(params.itemId)
      requestedItemIds.push(itemId)

      return HttpResponse.json(storyItemDetail(itemId))
    })
  )
  await render(detail)

  const weaponCell = container.querySelectorAll('tbody tr')[0].querySelectorAll('td')[1]
  // Base UI Tooltip은 trigger의 mouseenter를 직접 듣는다.
  await act(async () => {
    weaponCell.firstElementChild!.dispatchEvent(new MouseEvent('mouseenter'))
  })

  await vi.waitFor(() =>
    expect(document.querySelector('.tooltip-item')?.textContent).toContain(
      '제2형 - 수식, 방어의 운검'
    )
  )
  const box = document.querySelector('.tooltip-item')!
  expect(box.querySelector('img')).toBeNull()
  const tooltip = box.textContent
  expect(tooltip).toContain('물리 공격력')
  expect(tooltip).not.toContain('내구도')
  expect(tooltip).not.toContain('모험가 명성')
  expect(requestedItemIds).toEqual([detail.equipment.equipment[0].itemId])
})

it('무기, 칭호, 유일 장비, 크리쳐, 오라만 Tab으로 focus해 tooltip을 열 수 있고, 다른 장비와 itemId가 없는 칭호는 열 수 없다', async () => {
  const detail = characterDetailFixture('dealer')
  Object.assign(detail.equipment.equipment[12], { exaltedInfo: {} })
  await render(detail)

  const focusable = [...container.querySelectorAll('tbody tr')]
    .filter(
      (row) => row.querySelectorAll('td')[1].firstElementChild!.getAttribute('tabindex') === '0'
    )
    .map((row) => row.querySelector('td')!.textContent)
  expect(focusable).toEqual(['무기', '칭호', '귀걸이', '오라', '크리쳐'])

  Object.assign(detail.equipment.equipment[1], { itemId: null })
  await render(detail)

  const [titleItem, jacketItem] = [...container.querySelectorAll('tbody tr')]
    .slice(1, 3)
    .map((row) => row.querySelectorAll('td')[1].firstElementChild!)

  expect(titleItem.hasAttribute('tabindex')).toBe(false)

  for (const item of [titleItem, jacketItem]) {
    await act(async () => {
      item.dispatchEvent(new MouseEvent('mouseenter'))
    })
  }

  expect(document.querySelector('.tooltip-item')).toBeNull()
})

it('유일 장비에 focus하면 아이템 정보 tooltip을 연다', async () => {
  server.use(
    http.get(ITEM_DETAIL_URL, ({ params }) =>
      HttpResponse.json(storyItemDetail(String(params.itemId)))
    )
  )
  const detail = characterDetailFixture('dealer')
  Object.assign(detail.equipment.equipment[12], { exaltedInfo: {} })
  await render(detail)

  const earringItem = container.querySelectorAll('tbody tr')[12].querySelectorAll('td')[1]
    .firstElementChild as HTMLElement
  await act(async () => {
    earringItem.focus()
  })

  await vi.waitFor(() =>
    expect(document.querySelector('.tooltip-item')?.textContent).toContain(
      '제2형 - 수식, 방어의 운검'
    )
  )
})

it('장비 탭 크리쳐에 focus하면 크리쳐 itemId로 아이템 상세 tooltip을 연다', async () => {
  const requestedItemIds: string[] = []
  const detail = characterDetailFixture('dealer')
  server.use(
    http.get(ITEM_DETAIL_URL, ({ params }) => {
      const itemId = String(params.itemId)
      requestedItemIds.push(itemId)

      return HttpResponse.json({ ...storyItemDetail(itemId), name: detail.creature!.itemName })
    })
  )
  await render(detail)

  const creatureRow = [...container.querySelectorAll('tbody tr')].find(
    (row) => row.querySelector('td')?.textContent === '크리쳐'
  )
  const trigger = creatureRow?.querySelector<HTMLElement>('td:nth-child(2) [tabindex="0"]')
  await act(async () => {
    trigger?.focus()
  })

  await vi.waitFor(() =>
    expect(document.querySelector('.tooltip-item')?.textContent).toContain('운명을 담는 재단사')
  )
  expect(requestedItemIds).toEqual([detail.creature!.itemId])
})

it('버퍼의 버튼과 팝업에는 현재 레벨만 표시하고 세 부위의 상승량을 합산한다', async () => {
  const detail = characterDetailFixture('buffer')
  const skill = detail.buff.equipment!.skillInfo!

  skill.option!.level = 32
  skill.maxLevel = 30
  await render(detail)

  const trigger = container.querySelector<HTMLButtonElement>('button[aria-label="러블리 템포 32"]')!

  expect(trigger.textContent).toBe('32')
  await vi.waitFor(() =>
    expect(trigger.querySelector<HTMLElement>('[style]')?.style.backgroundImage).toContain(
      'skills-archer.png'
    )
  )
  expect(trigger.querySelector<HTMLElement>('[style]')?.style.backgroundPosition).toBe(
    '-364px -56px'
  )
  await act(async () => trigger.click())
  const dialog = document.querySelector('[role="dialog"]')!

  expect(dialog.textContent).toContain('러블리 템포32')
  expect(dialog.textContent).not.toContain('32 /')
  expect(dialog.textContent).not.toContain('짙편린')
  expect(dialog.textContent).not.toContain('모험가의 의지')
  expect(dialog.textContent).toContain('+3 / +6')
  expect(
    [...dialog.querySelectorAll('[data-state]')].map((tile) => [
      tile.textContent,
      tile.getAttribute('data-state')
    ])
  ).toEqual([
    ['칭호+2/ +3', 'warn'],
    ['아바타 상의+1/ +2', 'warn'],
    ['아바타 하의+0/ +1', 'danger']
  ])
})

it('딜러의 버프 버튼에서 등급별 수를 확인하고 팝업의 부위를 선택한다', async () => {
  const detail = characterDetailFixture('dealer')
  const equipment = detail.buff.equipment!
  equipment.equipment = [
    {
      ...detail.equipment.equipment[0],
      enchant: null,
      itemRarity: '유니크',
      itemName: '짙은 심연의 편린 배틀액스 : 광적인 믿음'
    },
    {
      ...detail.equipment.equipment[1],
      slotId: 'RING',
      enchant: null,
      itemRarity: '레전더리',
      itemName: '극한의 심연의 편린 반지 : 광적인 믿음'
    }
  ]
  await render({ ...detail, oath: null, equipment: { equipment: [], setItemInfo: [] } })
  const trigger = container.querySelector<HTMLButtonElement>(
    'button[aria-label="광적인 믿음 16 / 20"]'
  )!
  expect(trigger.textContent).toBe('16 / 2011')
  expect(trigger.getAttribute('aria-description')).toBe('레전더리 1, 유니크 1')
  await act(async () => trigger.click())
  const bars = document.querySelector('section[aria-label="짙편린"]')!
  const slots = bars.querySelectorAll('button')
  expect(slots).toHaveLength(12)
  expect(bars.textContent).toContain('2 / 12부위')
  expect(bars.textContent).toContain('미장착10')
  expect(bars.textContent).toContain('짙은 심연의 편린 배틀액스')
  await act(async () => slots[8].click())
  expect(bars.textContent).toContain('극한의 심연의 편린 반지 : 광적인 믿음반지, 레전더리')
  await act(async () => slots[4].focus())
  expect(bars.textContent).toContain('신발, 미장착')

  const leveling = document.querySelector('section[aria-label="스킬 레벨"]')!

  expect(leveling.textContent).toContain('+1 / +7')
  expect(leveling.textContent).toContain('크리쳐+0/ +1')
})

it('버퍼의 크리쳐 상세를 받지 못해도 세 부위 합계를 표시한다', async () => {
  const detail = characterDetailFixture('buffer')
  const creature = characterDetailFixture('dealer').buff.creature!.creature[0]

  creature.itemDetail = { status: 'unavailable', data: null }
  detail.buff.creature!.creature = [creature]
  await render(detail)

  const trigger = container.querySelector<HTMLButtonElement>('button[aria-label="러블리 템포 30"]')!

  await act(async () => trigger.click())
  const section = document.querySelector('section[aria-label="스킬 레벨"]')!

  expect(section.textContent).toContain('+3 / +6')
  expect(section.textContent).not.toContain('크리쳐')
})

it('칭호 상세를 받지 못하면 장착한 칭호와 합계를 0으로 단정하지 않는다', async () => {
  const detail = characterDetailFixture('buffer')
  detail.buff.equipment!.equipment[0].itemDetail = { status: 'unavailable', data: null }
  await render(detail)
  const trigger = container.querySelector<HTMLButtonElement>('button[aria-label="러블리 템포 30"]')!
  await act(async () => trigger.click())
  const section = document.querySelector('section[aria-label="스킬 레벨"]')!
  expect(section.textContent).toContain('- / +6')
  expect(section.querySelector('[data-state=unknown]')?.textContent).toBe('칭호-/ +3')
  expect(section.querySelector('[data-state=danger]')?.textContent).toBe('아바타 하의+0/ +1')
})
