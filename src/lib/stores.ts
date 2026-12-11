import { useSyncExternalStore } from 'react'

// Small app-wide stores that components share: toasts and the command palette.

function createSignal<T>(initial: T) {
  let value = initial
  const listeners = new Set<() => void>()
  return {
    get: () => value,
    set(next: T) { value = next; listeners.forEach((fn) => fn()) },
    subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn) } },
  }
}

// ─── Toast ───
const toastSignal = createSignal<string | null>(null)
let toastTimer: ReturnType<typeof setTimeout> | undefined
export function toast(text: string) {
  toastSignal.set(text)
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => toastSignal.set(null), 2600)
}
export function useToast() { return useSyncExternalStore(toastSignal.subscribe, toastSignal.get) }

// ─── Command palette ───
const paletteSignal = createSignal<{ open: boolean; seed: string }>({ open: false, seed: '' })
export function openPalette(seed = '') { paletteSignal.set({ open: true, seed }) }
export function closePalette() { paletteSignal.set({ open: false, seed: '' }) }
export function isPaletteOpen() { return paletteSignal.get().open }
export function usePalette() { return useSyncExternalStore(paletteSignal.subscribe, paletteSignal.get) }
