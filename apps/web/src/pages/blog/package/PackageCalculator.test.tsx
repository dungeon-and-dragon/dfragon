// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, onTestFinished, vi } from 'vitest'
import { PackageCalculator } from './PackageCalculator'
import { AWAKENING_2027_PACKAGE } from './packages-data'

it.each([
  { viewport: '데스크톱', mobile: false },
  { viewport: '모바일', mobile: true }
])('각성의 서 $viewport 계산기는 단일 네이버 계정의 쿠폰만 적용한다', async ({ mobile }) => {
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
  await act(async () => {
    root.render(
      <PackageCalculator initialSpec={AWAKENING_2027_PACKAGE}>
        {(sections) => sections.map(({ id, body }) => <section key={id}>{body}</section>)}
      </PackageCalculator>
    )
  })

  if (mobile) {
    const settings = container.querySelector<HTMLButtonElement>('button[aria-label="주또주 설정"]')!
    await act(async () => settings.click())
  }

  const settings = mobile ? document.querySelector('[role="dialog"]')! : container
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
