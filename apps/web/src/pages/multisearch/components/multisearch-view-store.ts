import { create } from 'zustand'

export const useMultisearchViewStore = create<{
  manualEntry: boolean
  openManualEntry: () => void
  resetManualEntry: () => void
}>()((set) => ({
  manualEntry: false,
  openManualEntry: () => set({ manualEntry: true }),
  resetManualEntry: () => set({ manualEntry: false })
}))

export function resetMultisearchManualEntry(): void {
  useMultisearchViewStore.getState().resetManualEntry()
}
