import assert from 'node:assert/strict'
import test from 'node:test'
import { combinedSetPointsOf, mainSetPointOf, setGradeOf } from '@dfragon/lib/set-points'

test('세트 포인트 구간으로 등급을 정하고 750점 미만은 등급이 없다', () => {
  assert.equal(setGradeOf(2550), '태초')
  assert.equal(setGradeOf(2549), '에픽 Ⅴ')
  assert.equal(setGradeOf(2185), '에픽 Ⅱ')
  assert.equal(setGradeOf(750), '레어 Ⅰ')
  assert.equal(setGradeOf(749), null)
})

test('가장 큰 세트에 세트를 모르는 아이템의 포인트를 더한다', () => {
  const main = mainSetPointOf([
    { setKey: 'a', point: 300 },
    { setKey: 'b', point: 200 },
    { setKey: 'a', point: 100 },
    { setKey: null, point: 45 }
  ])

  assert.deepEqual(main, { setKey: 'a', point: 445 })
  assert.equal(mainSetPointOf([{ setKey: null, point: 45 }]), null)
})

// 운영 응답 표본의 칠흑의 정화 세트 1945점과 발키리 서약 1470점이다. 응답은 장비 2550점(adjustedPoint 605), 서약 865점이다.
test('장비 세트가 태초에 모자란 만큼 서약 포인트를 옮긴다', () => {
  const equipment = [185, 165, 165, 125, 165, 265, 165, 215, 165, 215, 115].map((point) => ({
    setKey: 'pitch',
    point
  }))
  const oath = [
    { setKey: '16209', point: 655 },
    ...Array.from({ length: 8 }, () => ({ setKey: '16209', point: 85 })),
    ...Array.from({ length: 3 }, () => ({ setKey: null, point: 45 }))
  ]

  assert.deepEqual(combinedSetPointsOf(equipment, oath, 0), {
    equipment: { setKey: 'pitch', point: 2550 },
    oath: { setKey: '16209', point: 865 }
  })
})

test('진의의 서약 포인트는 옮긴 뒤의 서약 세트에 더하고, 세트를 아는 서약 아이템이 없으면 서약은 없다', () => {
  const equipment = [{ setKey: 'a', point: 2600 }]

  assert.deepEqual(combinedSetPointsOf(equipment, [{ setKey: '1', point: 1000 }], 50), {
    equipment: { setKey: 'a', point: 2600 },
    oath: { setKey: '1', point: 1050 }
  })
  assert.deepEqual(combinedSetPointsOf(equipment, [{ setKey: null, point: 45 }], 0), {
    equipment: { setKey: 'a', point: 2600 },
    oath: null
  })
})
