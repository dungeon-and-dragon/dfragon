import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { PostMarkdown } from '../src/post-markdown'

it('Markdown 표의 헤더, 본문과 열 정렬을 렌더링한다', () => {
  const source = [
    '## 가격 비교',
    '',
    '| **장비** | 가격 | 등급 | 비고 |',
    '| :--- | ---: | :---: | --- |',
    '| 장갑 | `100` | *희귀* | 단품 |',
    '| 반지 | `200` | *유니크* | 세트 |'
  ].join('\n')
  const container = document.createElement('div')
  container.innerHTML = renderToStaticMarkup(<PostMarkdown source={source} />)
  const headers = [...container.querySelectorAll<HTMLTableCellElement>('table thead th')]
  const rows = [...container.querySelectorAll<HTMLTableRowElement>('table tbody tr')]

  expect(headers.map((cell) => [cell.textContent, cell.scope, cell.style.textAlign])).toEqual([
    ['장비', 'col', 'left'],
    ['가격', 'col', 'right'],
    ['등급', 'col', 'center'],
    ['비고', 'col', '']
  ])
  expect(rows.map((row) => [...row.cells].map((cell) => cell.textContent))).toEqual([
    ['장갑', '100', '희귀', '단품'],
    ['반지', '200', '유니크', '세트']
  ])
  expect(rows.map((row) => [...row.cells].map((cell) => cell.style.textAlign))).toEqual([
    ['left', 'right', 'center', ''],
    ['left', 'right', 'center', '']
  ])
  expect(container.querySelector('thead strong')?.textContent).toBe('장비')
  expect(container.querySelector('tbody code')?.textContent).toBe('100')
  expect(container.querySelector('tbody em')?.textContent).toBe('희귀')
})

it('표 안에도 게시글의 링크 정책과 HTML 이스케이프를 적용한다', () => {
  const source = [
    '| [도구](/simulator) | [문서](file:///example.txt) |',
    '| --- | --- |',
    '| <em>텍스트</em> | [출처](https://example.com) |'
  ].join('\n')
  const container = document.createElement('div')
  container.innerHTML = renderToStaticMarkup(<PostMarkdown source={source} />)
  const links = [...container.querySelectorAll('table a')]

  expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
    ['도구', '/simulator'],
    ['출처', 'https://example.com']
  ])
  expect(container.querySelector('thead th:last-child')?.textContent).toBe('문서')
  expect(container.querySelector('tbody td')?.textContent).toBe('<em>텍스트</em>')
  expect(container.querySelector('tbody em')).toBeNull()
})
