import type { Bucket, Cell, ResultColumn, ValueFormat } from './types'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const grouped = (digits: number) => new Intl.NumberFormat('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
const g0 = grouped(0)
const g1 = grouped(1)
const g2 = grouped(2)

/** 1,284 / 12.9K / 4.2M: whole numbers up to 10,000, compact above. */
export function compact(n: number): string {
  const abs = Math.abs(n)
  if (abs >= 1e9) return `${g1.format(n / 1e9).replace(/\.0$/, '')}B`
  if (abs >= 1e6) return `${g1.format(n / 1e6).replace(/\.0$/, '')}M`
  if (abs >= 1e4) return `${g1.format(n / 1e3).replace(/\.0$/, '')}K`
  return Number.isInteger(n) ? g0.format(n) : abs < 100 ? g2.format(n) : g0.format(n)
}

/** Exact, for tables and tooltips. */
export function formatNumber(value: Cell | undefined, format?: ValueFormat): string {
  if (value === null || value === undefined || value === '') return '—'
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) return String(value)
  if (format === 'currency') return `${n < 0 ? '−' : ''}$${g2.format(Math.abs(n))}`
  if (format === 'percent') return `${g1.format(Math.abs(n) <= 1 ? n * 100 : n)}%`
  if (Number.isInteger(n)) return g0.format(n)
  return Math.abs(n) >= 1000 ? g0.format(n) : g2.format(n)
}

/** Short, for stat tiles and axis ticks. */
export function formatShort(value: Cell | undefined, format?: ValueFormat): string {
  if (value === null || value === undefined || value === '') return '—'
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) return String(value)
  if (format === 'currency') return `${n < 0 ? '−' : ''}$${compact(Math.abs(n))}`
  if (format === 'percent') return `${g1.format(Math.abs(n) <= 1 ? n * 100 : n)}%`
  return compact(n)
}

function parseDay(text: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(text)
  if (!m) return null
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
}

/** "Oct 5, 2026" */
export function prettyDate(value: string | null | undefined): string {
  if (!value) return '—'
  const d = /^\d{4}-\d{2}-\d{2}$/.test(value) ? parseDay(value) : new Date(value)
  if (!d || Number.isNaN(d.getTime())) return value
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`
}

/** "Nov 8, 2026, 4:43 PM" in the viewer's time zone. */
export function prettyDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return value
  return `${prettyDate(value)}, ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`
}

/** "just now", "5 min ago", "3 hours ago", "yesterday", "9 days ago", "Nov 8" */
export function timeAgo(value: string | null | undefined, now = Date.now()): string {
  if (!value) return 'never'
  const t = Date.parse(value)
  if (Number.isNaN(t)) return value
  const minutes = Math.round((now - t) / 60000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`
  const days = Math.round(hours / 24)
  if (days === 1) return 'yesterday'
  if (days < 45) return `${days} days ago`
  const d = new Date(t)
  return `${MONTHS[d.getMonth()]} ${d.getDate()}${d.getFullYear() !== new Date(now).getFullYear() ? `, ${d.getFullYear()}` : ''}`
}

export function dateRangeText(from: string | null | undefined, to: string | null | undefined): string {
  if (!from && !to) return ''
  if (from && to) {
    const a = parseDay(from); const b = parseDay(to)
    if (a && b && a.getFullYear() === b.getFullYear()) return `${MONTHS[a.getMonth()]} ${a.getDate()} – ${prettyDate(to)}`
    return `${prettyDate(from)} – ${prettyDate(to)}`
  }
  return from ? `since ${prettyDate(from)}` : `until ${prettyDate(to)}`
}

/** A date-bucket value as people say it: "Oct 5", "Week of Oct 5", "Oct 2026", "Q4 2026". */
export function bucketText(value: Cell, bucket: Bucket | null | undefined, short = false): string {
  if (value === null || value === undefined) return 'Not set'
  const text = String(value)
  if (bucket === 'dayOfWeek') return text.replace(/^\d+\s+/, '')
  if (bucket === 'hour') {
    const h = Number(value)
    return Number.isFinite(h) ? `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? 'AM' : 'PM'}` : text
  }
  const d = parseDay(text)
  if (!d) return text
  switch (bucket) {
    case 'week': return short ? `${MONTHS[d.getMonth()]} ${d.getDate()}` : `Week of ${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`
    case 'month': return short ? `${MONTHS[d.getMonth()]} ${String(d.getFullYear()).slice(2)}` : `${MONTHS[d.getMonth()]} ${d.getFullYear()}`
    case 'quarter': return `Q${Math.floor(d.getMonth() / 3) + 1} ${d.getFullYear()}`
    case 'year': return String(d.getFullYear())
    default: return short ? `${MONTHS[d.getMonth()]} ${d.getDate()}` : prettyDate(text)
  }
}

/** Any cell, formatted for its column. */
export function formatCell(value: Cell | undefined, column: ResultColumn): string {
  if (value === null || value === undefined || value === '') return column.role === 'dimension' ? 'Not set' : '—'
  if (column.bucket) return bucketText(value, column.bucket)
  if (column.kind === 'time') {
    const m = /^(\d{1,2}):(\d{2})/.exec(String(value))
    if (m) { const h = Number(m[1]); return `${h % 12 === 0 ? 12 : h % 12}:${m[2]} ${h < 12 ? 'AM' : 'PM'}` }
    return String(value)
  }
  if (column.kind === 'boolean' || typeof value === 'boolean') return value === true || value === 1 || value === '1' ? 'Yes' : 'No'
  if (column.format === 'date' || column.kind === 'date') {
    const text = String(value)
    return /T\d{2}:\d{2}/.test(text) && !/T00:00:00(\.000)?Z?$/.test(text) ? prettyDateTime(text) : prettyDate(text.slice(0, 10))
  }
  if (column.role === 'measure' || column.kind === 'number') return typeof value === 'number' ? formatNumber(value, column.format) : String(value)
  return String(value)
}

export const plural = (n: number, one: string, many = `${one}s`) => `${formatNumber(n)} ${n === 1 ? one : many}`

export function greeting(now = new Date()) {
  const h = now.getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

export function isoDay(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function addDays(day: string, days: number) {
  const d = parseDay(day) || new Date()
  d.setDate(d.getDate() + days)
  return isoDay(d)
}
