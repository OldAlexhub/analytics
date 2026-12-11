import { addDays, dateRangeText, isoDay } from './format'

// ─── Date range ───
// Presets count back from the newest data, not from today: these feeds can
// lag by weeks, and "last 7 days" of nothing helps nobody.

export const DATE_PRESETS = [
  { id: 'all', label: 'All dates' },
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
  { id: '90d', label: 'Last 90 days' },
  { id: 'month', label: 'Month to date' },
  { id: 'lastMonth', label: 'Previous month' },
  { id: 'ytd', label: 'Year to date' },
] as const

export function resolveDate(value: string | null, anchor: string | null): { from: string | null; to: string | null; label: string } {
  const end = anchor || isoDay(new Date())
  const [y, m] = end.split('-').map(Number)
  switch (value) {
    case null: case '': case 'all': return { from: null, to: null, label: 'All dates' }
    case '7d': return { from: addDays(end, -6), to: end, label: 'Last 7 days' }
    case '30d': return { from: addDays(end, -29), to: end, label: 'Last 30 days' }
    case '90d': return { from: addDays(end, -89), to: end, label: 'Last 90 days' }
    case 'month': return { from: `${end.slice(0, 7)}-01`, to: end, label: 'Month to date' }
    case 'lastMonth': return { from: isoDay(new Date(y, m - 2, 1)), to: isoDay(new Date(y, m - 1, 0)), label: 'Previous month' }
    case 'ytd': return { from: `${y}-01-01`, to: end, label: 'Year to date' }
    default: {
      const [from, to] = value.split('..')
      return { from: from || null, to: to || null, label: dateRangeText(from || null, to || null) || 'Custom' }
    }
  }
}

// A blank value travels in links as this token.
export const NULL_TOKEN = '__none__'
export const fromToken = (t: string): string | null => (t === NULL_TOKEN ? null : t)
