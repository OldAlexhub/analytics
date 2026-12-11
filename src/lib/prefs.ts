import { useSyncExternalStore } from 'react'

// Everything personal stays in this browser: theme, pins and recent items.
// Nothing is written to the server or the warehouse.

type Listener = () => void

function createStore<T>(key: string, fallback: T) {
  let value: T = fallback
  try {
    const raw = localStorage.getItem(key)
    if (raw) value = JSON.parse(raw) as T
  } catch { /* private mode or bad data: use the fallback */ }
  const listeners = new Set<Listener>()
  return {
    get: () => value,
    set(next: T) {
      value = next
      try { localStorage.setItem(key, JSON.stringify(next)) } catch { /* full or blocked */ }
      listeners.forEach((fn) => fn())
    },
    subscribe(fn: Listener) {
      listeners.add(fn)
      return () => { listeners.delete(fn) }
    },
  }
}

// ─── Theme ───

export type ThemeChoice = 'light' | 'dark' | 'system'
const themeStore = createStore<ThemeChoice>('compass.theme', 'system')
const media = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null

export function resolvedTheme(choice = themeStore.get()): 'light' | 'dark' {
  if (choice === 'system') return media?.matches ? 'dark' : 'light'
  return choice
}

export function applyTheme() {
  const theme = resolvedTheme()
  document.documentElement.dataset.theme = theme
  document.documentElement.style.colorScheme = theme
}

const themeListeners = new Set<Listener>()
media?.addEventListener('change', () => { applyTheme(); themeListeners.forEach((fn) => fn()) })
themeStore.subscribe(() => { applyTheme(); themeListeners.forEach((fn) => fn()) })

export function setTheme(choice: ThemeChoice) { themeStore.set(choice) }

/** The theme on screen right now ('light' | 'dark'). Charts redraw when it changes. */
export function useTheme() {
  const theme = useSyncExternalStore((fn) => { themeListeners.add(fn); return () => { themeListeners.delete(fn) } }, () => resolvedTheme())
  const choice = useSyncExternalStore(themeStore.subscribe, themeStore.get)
  return { theme, choice }
}

// ─── Pins and recents ───

export interface SavedItem { kind: 'report' | 'table'; id: string; title: string; subtitle?: string; at: number }

const pinStore = createStore<SavedItem[]>('compass.pins', [])
const recentStore = createStore<SavedItem[]>('compass.recent', [])

export function usePins() { return useSyncExternalStore(pinStore.subscribe, pinStore.get) }
export function useRecents() { return useSyncExternalStore(recentStore.subscribe, recentStore.get) }

export function isPinned(kind: SavedItem['kind'], id: string) {
  return pinStore.get().some((p) => p.kind === kind && p.id === id)
}

export function togglePin(item: Omit<SavedItem, 'at'>) {
  const pins = pinStore.get()
  const exists = pins.some((p) => p.kind === item.kind && p.id === item.id)
  pinStore.set(exists ? pins.filter((p) => !(p.kind === item.kind && p.id === item.id)) : [{ ...item, at: Date.now() }, ...pins].slice(0, 24))
}

export function remember(item: Omit<SavedItem, 'at'>) {
  const rest = recentStore.get().filter((p) => !(p.kind === item.kind && p.id === item.id))
  recentStore.set([{ ...item, at: Date.now() }, ...rest].slice(0, 12))
}

// ─── Recent questions ───

const questionStore = createStore<string[]>('compass.questions', [])
export function useRecentQuestions() { return useSyncExternalStore(questionStore.subscribe, questionStore.get) }
export function rememberQuestion(q: string) {
  const text = q.trim()
  if (!text) return
  questionStore.set([text, ...questionStore.get().filter((x) => x.toLowerCase() !== text.toLowerCase())].slice(0, 8))
}
