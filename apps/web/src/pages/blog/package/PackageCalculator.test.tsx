// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, expect, it, onTestFinished, vi } from 'vitest'
import { PackageCalculator } from './PackageCalculator'
import { AWAKENING_2027_PACKAGE } from './packages-data'

const viewports = [
  { viewport: '데스크톱', mobile: false },
  { viewport: '모바일', mobile: true }
]

beforeEach(() => localStorage.clear())

async function renderCalculator(mobile: boolean) {
  const matchMedia = window.matchMedia.bind(window)
  const media = vi
    .spyOn(window, 'matchMedia')
    .mockImplementation((query) =>
      Object.assign(matchMedia(query), { matches: query === '(width < 768px)' && mobile })
    )
  onTestFinished(() => media.mockRestore())
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  onTestFinished(async () => {
    await act(async () => root.unmount())
    container.remove()
  })
  async function mount(initialSpec = AWAKENING_2027_PACKAGE) {
    await act(async () => root.render(null))
    await act(async () => {
      root.render(
        <PackageCalculator initialSpec={initialSpec}>
          {(sections) => sections.map(({ id, body }) => <section key={id}>{body}</section>)}
        </PackageCalculator>
      )
    })
  }

  await mount()

  if (mobile) {
    const settings = container.querySelector<HTMLButtonElement>('button[aria-label="주또주 설정"]')!
    await act(async () => settings.click())
  }

  const settings = mobile ? document.querySelector('[role="dialog"]')! : container

  return { container, settings, mount }
}

async function clickButton(parent: Element, label: string) {
  const button = [...parent.querySelectorAll('button')].find((item) => item.textContent === label)
  if (!button) {
    throw new Error(`${label} 버튼이 없습니다.`)
  }

  await act(async () => button.click())
}

async function enterAmount(field: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  if (!setter) {
    throw new Error('입력값을 설정할 수 없습니다.')
  }

  await act(async () => {
    setter.call(field, value)
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

it.each(viewports)(
  '$viewport 충전 설정에서 추가 적립의 결제 한도와 할인액을 반영하고 삭제, 초기화한다',
  async ({ mobile }) => {
    const { container, settings } = await renderCalculator(mobile)
    if (mobile) {
      await clickButton(settings, '결제')
    }

    const summary = container.querySelector('.pkg27-kpi-grid')!
    const editor = settings.querySelector('.pkg27-std-tiers')!.closest('.pkg27-std-body')!
    expect(summary.textContent).toContain('실결제액356,000원')
    await clickButton(settings, '할인 추가')
    const tier = settings
      .querySelector('[aria-label="직접 입력 1 충전 방식"]')!
      .closest('.pkg27-std-tier')!
    await clickButton(tier, '추가 적립')
    expect(tier.textContent).toContain('결제 한도 (원)')
    const [rate, limit] = tier.querySelectorAll('input')
    await enterAmount(rate, '7')
    await enterAmount(limit, '100000')
    expect(tier.textContent).toContain('충전 금액107,000원')
    expect(tier.textContent).toContain('실질 할인 6.54%')
    expect(summary.textContent).toContain('정가 (0%)368,000원')
    expect(summary.textContent).toContain('실결제액349,000원할인 19,000원 (5.16%)')
    expect(container.querySelector('.pkg27-basis')?.textContent).toContain(
      '직접 입력 1 추가 적립 7% (결제 한도 100,000원)'
    )
    expect(container.querySelector('[data-layout="rounds"] tbody tr')?.textContent).toContain(
      '34,393원'
    )
    if (mobile) {
      expect(container.querySelector('[aria-label="주또주 설정"]')?.textContent).toContain(
        '추가 적립 +7,000원'
      )
    } else {
      expect(
        editor.closest('.pkg27-std-panel')?.querySelector('.pkg27-std-toggle')?.textContent
      ).toContain('직접 입력 1 추가 적립 7%, 결제 한도 100,000원')
    }

    await clickButton(tier, '매입 할인')
    expect(tier.textContent).toContain('적용 금액100,000원')
    await clickButton(tier, '삭제')
    expect(summary.textContent).toContain('실결제액356,000원')
    const nexon = editor.querySelector('[aria-label="넥슨캐시 충전 방식"]')!
    await clickButton(nexon, '추가 적립')
    expect(editor.textContent).toContain('충전 금액212,000원')
    await clickButton(editor, '초기화')
    expect(editor.textContent).not.toContain('결제 한도 (원)')
    expect(summary.textContent).toContain('실결제액356,000원')
  }
)

it.each(viewports)('각성의 서 $viewport에서 네이버 본계정 쿠폰만 적용한다', async ({ mobile }) => {
  const { container, settings } = await renderCalculator(mobile)
  const accountButtons = settings.querySelectorAll<HTMLButtonElement>(
    '[aria-label="계정 유형"] button'
  )
  const naverButton = [...accountButtons].find((button) => button.textContent === '네이버 계정')!
  await act(async () => naverButton.click())
  expect(settings.querySelector('[aria-label="참여 ID 수"]')).toBeNull()

  if (mobile) {
    const couponTab = [...settings.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find(
      (tab) => tab.textContent === '쿠폰'
    )!
    await act(async () => couponTab.click())
  }

  const selectAll = [...settings.querySelectorAll<HTMLButtonElement>('button')].find(
    (button) => button.textContent === '모든 쿠폰 선택'
  )!
  await act(async () => selectAll.click())
  const results = container.querySelector('[aria-label="네이버 계정 충전 조건"]')!
  expect(results.querySelector('.pkg27-naver-metrics')?.textContent).toContain('329,400원')
  expect(results.querySelector('.pkg27-naver-metrics')?.textContent).toContain('−38,600원')
  expect(settings.textContent).not.toContain('부계정')
  expect(container.textContent).not.toContain('계정별 전환과 선물')
  expect(container.textContent).not.toContain('선물 배분')
  expect(container.textContent).not.toContain('세라상품권 선물')
  expect(container.textContent).not.toContain('선물 단위')
  const transfers = results.querySelectorAll('[data-label="건별 전환액 (쿠폰 할인)"]')
  expect(transfers).toHaveLength(1)
  expect(transfers[0]?.textContent).toContain('−15,000원')
})

it('다시 열면 충전 할인, 골드 환산과 판매 희망가를 복원하고 초기화한 값은 최신 기본값을 적용한다', async () => {
  const { container, mount } = await renderCalculator(false)
  const salePrice = () =>
    container.querySelector<HTMLInputElement>('input[aria-label$="판매 희망가 (골드)"]')!
  const goldRate = () =>
    container.querySelector<HTMLInputElement>('input[aria-label="100만 골드당 원화 (원)"]')!
  const chargeEditor = () =>
    container.querySelector('.pkg27-std-tiers')!.closest('.pkg27-std-body')!
  const addedTier = () =>
    container.querySelector('[aria-label="직접 입력 1 충전 방식"]')?.closest('.pkg27-std-tier')

  await clickButton(chargeEditor(), '할인 추가')
  await clickButton(addedTier()!, '추가 적립')
  const [rate, limit] = addedTier()!.querySelectorAll('input')
  await enterAmount(rate, '7')
  await enterAmount(limit, '100000')
  await enterAmount(goldRate(), '700')
  await clickButton(container, '판매 희망가')
  await enterAmount(salePrice(), '0')

  const latestSpec = { ...AWAKENING_2027_PACKAGE, rate: 800 }
  await mount(latestSpec)
  await clickButton(container, '판매 희망가 (1)')
  expect(chargeEditor().textContent).toContain('결제 한도 (원)')
  expect(addedTier()?.querySelector('input')?.value).toBe('7')
  expect(addedTier()?.querySelectorAll('input')[1]?.value).toBe('100,000')
  expect(goldRate().value).toBe('700')
  expect(salePrice().value).toBe('0')
  expect(container.querySelector('.pkg27-kpi-grid')?.textContent).toContain('실결제액349,000원')

  await clickButton(chargeEditor(), '초기화')
  await act(async () => goldRate().focus())
  await enterAmount(goldRate(), '')
  await act(async () => goldRate().blur())
  await enterAmount(salePrice(), '')
  await mount(latestSpec)
  await clickButton(container, '판매 희망가')
  expect(addedTier()).toBeUndefined()
  expect(goldRate().value).toBe('800')
  expect(salePrice().value).toBe('')
  expect(container.querySelector('.pkg27-kpi-grid')?.textContent).toContain('실결제액356,000원')
})

it('네이버 계정과 선택한 쿠폰을 복원한다', async () => {
  const { container, mount } = await renderCalculator(false)
  await clickButton(container.querySelector('[aria-label="계정 유형"]')!, '네이버 계정')
  await clickButton(container, '모든 쿠폰 선택')
  await mount()
  const results = container.querySelector('[aria-label="네이버 계정 충전 조건"]')
  expect(results?.querySelector('.pkg27-naver-metrics')?.textContent).toContain('−38,600원')
})

it('브라우저 저장소가 차단돼도 입력한 판매 희망가를 계산기에 적용한다', async () => {
  const denied = () => {
    throw new DOMException('Storage is disabled', 'SecurityError')
  }
  const read = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(denied)
  const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(denied)
  onTestFinished(() => {
    read.mockRestore()
    write.mockRestore()
  })
  const { container } = await renderCalculator(false)
  await clickButton(container, '판매 희망가')
  const salePrice = container.querySelector<HTMLInputElement>(
    'input[aria-label$="판매 희망가 (골드)"]'
  )!
  await enterAmount(salePrice, '25000000')
  expect(salePrice.value).toBe('25,000,000')
  expect(container.querySelector('.pkg27-kpi-grid')?.textContent).toContain('113,500원패키지 판매')
})
