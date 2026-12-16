import { create } from 'zustand'

export interface DebugLogEntry {
  timestamp: string
  message:   string
}

interface DebugState {
  logs: DebugLogEntry[]
  addLog: (message: string) => void
  clearLogs: () => void
}

const MAX_LOGS = 300

export const useDebugStore = create<DebugState>((set) => ({
  logs: [],
  addLog: (message: string) => set((state) => {
    const entry: DebugLogEntry = {
      timestamp: new Date().toISOString(),
      message,
    }
    const next = [...state.logs, entry]
    // Keep only the most recent MAX_LOGS entries to avoid unbounded memory growth
    return { logs: next.length > MAX_LOGS ? next.slice(-MAX_LOGS) : next }
  }),
  clearLogs: () => set({ logs: [] }),
}))

// Convenience function usable outside React components
export const debugLog = (message: string) => {
  useDebugStore.getState().addLog(message)
  console.log('[debug]', message)
}