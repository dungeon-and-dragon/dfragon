// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, test, vi } from 'vitest'
import { useAnalysisSections } from './PackageAnalysis'

function Summary() {
  const sections = useAnalysisSections('success')

  return sections[0].body
}

test('할인율에 101을 차례로 입력한 뒤 포커스를 옮기면 중간값 10 대신 편집 전 할인율과 결제액으로 돌아간다', async ({
  onTestFinished
}) => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)

  onTestFinished(async () => {
    await act(async () => root.unmount())
    container.remove()
    vi.unstubAllGlobals()
  })
  await act(async () => root.render(<Summary />))

  const field = container.querySelector<HTMLInputElement>('input[aria-label="1구간 할인율 (%)"]')
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set

  if (!field || !setter) {
    throw new Error('할인율 입력란이 없습니다.')
  }

  await act(async () => field.focus())
  for (const value of ['1', '10', '101']) {
    await act(async () => {
      setter.call(field, value)
      field.dispatchEvent(new Event('input', { bubbles: true }))
    })
  }

  expect(field.value).toBe('101')
  expect(container.textContent).toContain('377,000원')
  await act(async () => field.blur())
  expect(field.value).toBe('7')
  expect(container.textContent).toContain('381,500원')
})
