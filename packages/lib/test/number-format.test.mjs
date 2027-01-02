import assert from 'node:assert/strict'
import test from 'node:test'
import { formatNumber, numberFormatter } from '@dfragon/lib/number-format'

test('숫자 값에 쉼표를 넣고 저장된 정밀도를 유지한다', () => {
  assert.equal(formatNumber(-1234567.234567), '-1,234,567.234567')
  assert.equal(formatNumber(1.25e21), '1,250,000,000,000,000,000,000')
  assert.equal(formatNumber(1.25e-8), '0.0000000125')
  assert.equal(formatNumber(Number.MIN_VALUE), `0.${'0'.repeat(323)}5`)
  assert.equal(formatNumber(0.30000000000000004), '0.30000000000000004')
  assert.equal(formatNumber(-0), '-0')
  assert.equal(formatNumber(123456789123456789123456789n), '123,456,789,123,456,789,123,456,789')
})

test('숫자 문자열의 부호, 소수 자리, 정수 자리를 유지한다', () => {
  assert.equal(formatNumber('+9007199254740993.00200'), '+9,007,199,254,740,993.00200')
  assert.equal(formatNumber('-1,234.500'), '-1,234.500')
  assert.equal(formatNumber('0000.01'), '0,000.01')
  assert.equal(formatNumber('-.0050'), '-.0050')
  assert.equal(formatNumber('1234.500%'), '1,234.500%')
  assert.equal(formatNumber('+1234.500%p'), '+1,234.500%p')
})

test('숫자 전체를 나타내지 않는 문자열은 그대로 표시한다', () => {
  for (const value of ['10000골드', '10000\n', '1,23', '1e4', '0xFFFF', '', '10000 %']) {
    assert.equal(formatNumber(value), value)
  }
})

test('Intl 옵션으로 자리와 부호를 조정해도 쉼표를 유지한다', () => {
  assert.equal(numberFormatter().format(1234.56789), '1,234.568')
  assert.equal(numberFormatter({ useGrouping: false }).format(1234), '1,234')
  assert.equal(formatNumber('1234.235%', { maximumFractionDigits: 2 }), '1,234.24%')
  assert.equal(
    formatNumber('9,007,199,254,740,993.235', { maximumFractionDigits: 2, signDisplay: 'always' }),
    '+9,007,199,254,740,993.24'
  )
})
