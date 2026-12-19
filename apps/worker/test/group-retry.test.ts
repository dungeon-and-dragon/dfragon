import assert from 'node:assert/strict'
import test from 'node:test'
import { fetchGroupWithRetry } from '../src/application/jobs/group-retry.js'

test('묶음 전체를 네 번 연속 받지 못하면 1분, 2분, 4분을 기다린 뒤 실패한다', async () => {
  const requests: (readonly string[])[] = []
  const pauses: number[] = []

  await assert.rejects(
    fetchGroupWithRetry(
      ['a', 'b'],
      async (targets) => {
        requests.push(targets)

        return targets.map(() => 'unavailable')
      },
      {
        isUnavailable: (result) => result === 'unavailable',
        pause: async (ms) => {
          pauses.push(ms)
        },
        onUnavailable: () => {}
      }
    ),
    { code: 'NEOPLE_GROUP_RETRY_EXHAUSTED' }
  )

  assert.deepEqual(requests, [
    ['a', 'b'],
    ['a', 'b'],
    ['a', 'b'],
    ['a', 'b']
  ])
  assert.deepEqual(pauses, [60_000, 120_000, 240_000])
})

test('묶음 일부를 받지 못하고 key 사용이 멈추면 1분 뒤 받지 못한 대상만 다시 조회한다', async () => {
  const requests: (readonly string[])[] = []
  const pauses: number[] = []
  let keyUnavailable = false

  const results = await fetchGroupWithRetry(
    ['a', 'b', 'c'],
    async (targets) => {
      requests.push(targets)
      keyUnavailable = requests.length === 1

      return targets.map((target) => (keyUnavailable && target === 'b' ? 'unavailable' : target))
    },
    {
      isUnavailable: (result) => result === 'unavailable',
      isKeyUnavailable: () => keyUnavailable,
      pause: async (ms) => {
        pauses.push(ms)
        keyUnavailable = false
      },
      onUnavailable: () => {}
    }
  )

  assert.deepEqual(requests, [['a', 'b', 'c'], ['b']])
  assert.deepEqual(pauses, [60_000])
  assert.deepEqual(results, ['a', 'b', 'c'])
})
