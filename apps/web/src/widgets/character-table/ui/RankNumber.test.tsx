import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { RankNumber } from './RankNumber'

it('순위 숫자는 여섯 자리까지 천 단위로 구분한다', () => {
  expect(renderToStaticMarkup(<RankNumber rank={123_456} />)).toContain('>123,456<')
})
