import { createNeopleBudget } from '@dfragon/neople'

export function sharedKey() {
  let restingUntil = 0
  let rejected = false
  let sequence = 0

  function available() {
    return !rejected && Date.now() >= restingUntil
  }

  return createNeopleBudget({
    async acquire() {
      if (rejected) {
        return { decision: 'keyRejected' }
      }

      if (!available()) {
        return { decision: 'rateLimited' }
      }

      const token = String(++sequence)

      return { decision: 'granted', token }
    },
    async record(_token, event) {
      return event !== 'confirm' || available()
    },
    async report({ reason }) {
      if (reason === 'keyRejected') {
        rejected = true
      } else {
        restingUntil = Date.now() + 60_000
      }

      return true
    }
  })
}

export function testConnection() {
  const budget = sharedKey()

  return { budget, close: budget.close }
}
