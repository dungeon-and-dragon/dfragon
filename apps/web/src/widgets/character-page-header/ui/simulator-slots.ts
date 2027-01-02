import { createContext } from 'react'

export type SimulatorSlots = {
  stats: HTMLElement | null
  actions: HTMLElement | null
  scrolled: boolean
}

export const SimulatorSlotsContext = createContext<SimulatorSlots | null>(null)
