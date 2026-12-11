import { useSyncExternalStore } from 'react'
import type { QuerySpec, TileType } from './types'

export interface SavedView { id: string; title: string; spec: QuerySpec; chart: TileType; savedAt: string }
let key = 'compass.views'
let views: SavedView[] = []
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((fn) => fn())
const types = new Set(['kpi', 'area', 'column', 'bar', 'stacked', 'table'])
export function isSavedView(value: unknown): value is SavedView {
  if (!value || typeof value !== 'object') return false
  const v = value as SavedView
  return typeof v.id === 'string' && typeof v.title === 'string' && v.title.length > 0 && typeof v.savedAt === 'string' && types.has(v.chart) && !!v.spec && typeof v.spec.table === 'string'
}
function read() {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) || '[]')
    views = Array.isArray(value) ? value.filter(isSavedView) : []
  } catch { views = [] }
  emit()
}
export function setSavedUser(user: string) { key = `compass.views.${encodeURIComponent(user)}`; read() }
window.addEventListener('storage', (e) => { if (e.key === key || e.key === null) read() })
function write(next: SavedView[]) {
  // Report failure instead of telling someone a view was saved when it wasn't.
  localStorage.setItem(key, JSON.stringify(next))
  views = next; emit()
}
export function useSavedViews() { return useSyncExternalStore((fn) => { listeners.add(fn); return () => { listeners.delete(fn) } }, () => views) }
export function saveView(title: string, spec: QuerySpec, chart: TileType, id: string = crypto.randomUUID()) {
  const view = { id, title: title.trim().slice(0, 120), spec, chart, savedAt: new Date().toISOString() }
  write([view, ...views.filter((v) => v.id !== id)])
  return view
}
export function removeView(id: string) { write(views.filter((v) => v.id !== id)) }
export function importViews(value: unknown) {
  const input = (value as { views?: unknown })?.views
  if (!Array.isArray(input) || !input.length || input.length > 500 || !input.every(isSavedView)) throw new Error('Choose a Compass saved views backup with 1–500 valid views.')
  const existing = new Map(views.map((v) => [v.id, v]))
  input.forEach((v) => { if (!existing.has(v.id)) existing.set(v.id, v) })
  write([...existing.values()])
}
