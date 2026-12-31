import type { ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect } from 'vitest'

export function expectIcon(container: Element | null | undefined, icon: ReactElement) {
  const template = document.createElement('template')
  template.innerHTML = renderToStaticMarkup(icon)
  const expected = template.content.querySelector('svg')
  const actual = container?.querySelector('svg')

  expect(actual).toBeInstanceOf(SVGSVGElement)
  expect(actual?.innerHTML).toBe(expected?.innerHTML)
}
