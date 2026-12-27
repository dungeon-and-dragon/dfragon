import type { ItemQuantity, PackageAction, PackageDefinition, PackageScenario } from './types.js'

export function requireSafeInteger(value: number, minimum = 0) {
  if (!Number.isSafeInteger(value) || value < minimum) {
    throw new RangeError('정수 범위를 벗어났습니다.')
  }

  return value
}

export function lookup<T>(table: Readonly<Record<string, T>>, id: string) {
  if (!Object.hasOwn(table, id)) {
    throw new RangeError(`알 수 없는 항목입니다. ${id}`)
  }

  return table[id]
}

function add(stock: Map<string, number>, item: ItemQuantity, times = 1) {
  const total = (stock.get(item.itemId) ?? 0) + requireSafeInteger(item.quantity, 1) * times
  stock.set(item.itemId, requireSafeInteger(total))
}

function quantities(stock: Map<string, number>) {
  return Array.from(stock, ([itemId, quantity]) => ({ itemId, quantity })).filter(
    (item) => item.quantity > 0
  )
}

function actionCount(action: PackageAction, available: number) {
  const count = action.quantity === 'all' ? available : requireSafeInteger(action.quantity, 1)

  if (count > available) {
    throw new RangeError('보유 수량을 초과했습니다.')
  }

  return count
}

export function inventoryByPurchase(
  definition: PackageDefinition,
  scenario: PackageScenario,
  purchases: number
) {
  const held = new Map<string, number>()
  const sold = new Map<string, number>()
  const exchanged = new Map<string, number>()
  const consumed = new Set<string>()

  function grant(item: ItemQuantity, times = 1) {
    lookup(definition.items, item.itemId)
    add(held, item, times)
  }

  function consume(action: PackageAction, itemId: string, unitCost = 1) {
    lookup(definition.items, itemId)
    const balance = held.get(itemId) ?? 0
    const available = Math.floor(balance / requireSafeInteger(unitCost, 1))
    const count = actionCount(action, available)

    if (balance === 0 && consumed.has(itemId)) {
      throw new RangeError('이미 소비한 아이템입니다.')
    }

    if (count > 0) {
      consumed.add(itemId)
      held.set(itemId, balance - count * unitCost)
    }

    return count
  }

  function apply(action: PackageAction) {
    if (action.kind === 'exchange') {
      const { cost, reward, limit } = lookup(definition.exchanges, action.exchangeId)
      const count = consume(action, cost.itemId, cost.quantity)
      const total = requireSafeInteger((exchanged.get(action.exchangeId) ?? 0) + count)

      if (limit !== undefined && total > requireSafeInteger(limit)) {
        throw new RangeError('교환 횟수 제한을 초과했습니다.')
      }

      exchanged.set(action.exchangeId, total)
      grant(reward, count)

      return
    }

    const item = lookup(definition.items, action.itemId)
    const count = consume(action, action.itemId)

    if (action.kind === 'sell' && item.kind === 'tradable') {
      add(sold, { itemId: action.itemId, quantity: 1 }, count)

      return
    }

    if (action.kind === 'open' && item.contents?.length) {
      for (const content of item.contents) {
        grant(content, count)
      }

      return
    }

    throw new RangeError('해당 아이템에 허용되지 않는 동작입니다.')
  }

  for (const action of scenario.actions) {
    if (action.purchase !== undefined && requireSafeInteger(action.purchase, 1) > purchases) {
      throw new RangeError('분석 회차를 벗어난 동작입니다.')
    }
  }

  return Array.from({ length: purchases }, (_, index) => {
    consumed.clear()
    const purchase = index + 1
    grant({ itemId: definition.packageId, quantity: 1 })

    for (const reward of definition.rewards) {
      const start = requireSafeInteger(reward.purchase, 1)

      if (purchase === start || (reward.repeatFromHere && purchase > start)) {
        for (const item of reward.items) {
          grant(item)
        }
      }
    }

    for (const action of scenario.actions) {
      if (action.purchase === undefined || action.purchase === purchase) {
        apply(action)
      }
    }

    const heldItems = quantities(held)
    const soldItems = quantities(sold)

    return { purchase, held: heldItems, sold: soldItems }
  })
}
