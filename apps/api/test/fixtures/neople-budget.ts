import { createNeopleBudget, type NeopleBudgetStore } from '@dfragon/neople'

export function testNeopleBudget(overrides: Partial<NeopleBudgetStore> = {}) {
  let sequence = 0
  const budget = createNeopleBudget({
    async acquire() {
      const token = String(++sequence)

      return { decision: 'granted', token }
    },
    record: async () => true,
    report: async () => true,
    ...overrides
  })

  return { budget, close: budget.close }
}
