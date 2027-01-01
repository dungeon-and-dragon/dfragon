import { hashKey } from '@tanstack/react-query'
import { type BulkChange, changeInBulk } from './simulator-bulk'
import {
  type SimulatorAction,
  type SimulatorChanges,
  type SimulatorRow,
  simulatorReducer
} from './simulator-draft'
import type { SimulatorOath } from './simulator-oath'
import { type RestoreContext, revalidateChanges } from './simulator-share'

export type SimulatorHistory = Readonly<{
  changes: SimulatorChanges
  previous: readonly SimulatorChanges[]
}>

export type SimulatorHistoryAction =
  | SimulatorAction
  | Readonly<{ type: 'bulk'; bulk: BulkChange; rows: readonly SimulatorRow[]; oath: SimulatorOath }>
  | Readonly<{ type: 'loadPreset'; changes: SimulatorChanges; context: RestoreContext }>
  | Readonly<{ type: 'refresh'; context: RestoreContext }>
  | Readonly<{ type: 'undo' }>

export function simulatorHistoryReducer(
  history: SimulatorHistory,
  action: SimulatorHistoryAction
): SimulatorHistory {
  const { changes, previous } = history
  let next: SimulatorChanges

  switch (action.type) {
    case 'undo': {
      const last = previous.at(-1)

      if (last === undefined) {
        return history
      }

      return { changes: last, previous: previous.slice(0, -1) }
    }
    case 'refresh':
      return { changes: revalidateChanges(action.context, changes), previous: [] }
    case 'loadPreset':
      next = revalidateChanges(action.context, action.changes)
      break
    case 'bulk':
      next = changeInBulk(changes, action.bulk, action)
      break
    default:
      next = simulatorReducer(changes, action)
  }

  if (next === changes || hashKey([next]) === hashKey([changes])) {
    return history
  }

  return { changes: next, previous: [...previous, changes] }
}
