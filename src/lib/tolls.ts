import type { TollNetworkCoverage, TollRow, TollVehicle } from './types'
import { addDays, isoDay } from './format'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export interface DayRange { from: string; to: string }
export interface TollWindow { from: string; to: string }

/** "Nov 24" (with the year when it differs from `year`). */
export function shortDay(day: string, year?: number): string {
  const [y, m, d] = day.split('-').map(Number)
  return `${MONTHS[m - 1]} ${d}${year && y !== year ? `, ${y}` : ''}`
}

export function rangeText(r: DayRange, year?: number): string {
  return r.from === r.to ? shortDay(r.from, year) : `${shortDay(r.from, year)} – ${shortDay(r.to, year)}`
}

/** "18:44:35" -> "6:44:35 PM" */
export function clockText(time: string | null): string {
  if (!time) return '—'
  const [h, m, s] = time.split(':').map(Number)
  if (!Number.isFinite(h)) return time
  return `${h % 12 || 12}:${String(m).padStart(2, '0')}${Number.isFinite(s) ? `:${String(s).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`
}

export function daysIn(from: string, to: string, cap = 40000): string[] {
  const out: string[] = []
  for (let d = from; d <= to && out.length < cap; d = addDays(d, 1)) out.push(d)
  return out
}

/** Consecutive days folded into ranges. */
export function toRanges(days: string[]): DayRange[] {
  const out: DayRange[] = []
  for (const d of [...days].sort()) {
    const last = out.at(-1)
    if (last && addDays(last.to, 1) === d) last.to = d
    else out.push({ from: d, to: d })
  }
  return out
}

export const today = () => isoDay(new Date())

/** The period to show: what the question asked for, else everything there is data for. */
export function startWindow(v: TollVehicle, coverage: Record<string, TollNetworkCoverage>, asked: { from: string | null; to: string | null } | null): TollWindow {
  const end = asked?.to || today()
  if (asked?.from) return { from: asked.from, to: end }
  const firsts = [...v.networks.map((n) => coverage[n]?.days[0]), v.transactions.at(-1)?.date].filter(Boolean) as string[]
  return { from: firsts.sort()[0] || addDays(end, -30), to: end }
}

export interface NetworkCoverage {
  limited: boolean
  network: string
  days: string[]
  loaded: Set<string>
  covered: DayRange[]
  coveredCount: number
  missing: DayRange[]
  feeds: TollNetworkCoverage['feeds']
}

export function summarize(v: TollVehicle, coverage: Record<string, TollNetworkCoverage>, win: TollWindow) {
  const rows = v.transactions.filter((t) => t.date >= win.from && t.date <= win.to)
  const linked = rows.filter((r) => r.match?.status === 'linked')
  const review = rows.filter((r) => r.match?.status !== 'linked')
  const missingAmounts = linked.filter((r) => r.amount == null).length
  const total = linked.reduce((sum, r) => sum + Math.round((r.amount || 0) * 100), 0) / 100
  const days = daysIn(win.from, win.to)
  const networks: NetworkCoverage[] = v.networks.map((network) => {
    const cov = coverage[network]
    const loaded = new Set(cov?.days || [])
    const covered = days.filter((d) => loaded.has(d))
    return { network, days, loaded, covered: toRanges(covered), coveredCount: covered.length, missing: toRanges(days.filter((d) => !loaded.has(d))), feeds: cov?.feeds || [], limited: days.at(-1) !== win.to }
  })
  const byDay = new Map<string, { count: number; amount: number }>()
  for (const r of rows) {
    const e = byDay.get(r.date) || { count: 0, amount: 0 }
    e.count += 1; e.amount += r.amount || 0
    byDay.set(r.date, e)
  }
  return { rows, linked, review, total, missingAmounts, networks, byDay, days }
}

/** The rows as a CSV file, ready to download. */
export function tollsCsv(rows: TollRow[]): string {
  const head = ['Date', 'Time', 'Network', 'Agency', 'Plaza', 'Toll', 'Transaction', 'Transponder or plate', 'Unit', 'Division', 'Source', 'Imported', 'Source table', 'Data layer', 'Layer basis', 'Connection status', 'Connection reason', 'Source VIN', 'Source fleet record', 'Duplicate observations removed']
  const esc = (value: unknown) => {
    if (value === null || value === undefined) return ''
    let s = String(value)
    if (/^[=+\-@\t\r]/.test(s) && typeof value !== 'number') s = `'${s}`
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const lines = [head.join(',')]
  for (const r of rows) {
    lines.push([r.date, clockText(r.time), r.network, r.agency, r.plaza, r.amount, r.number, r.tag, r.unit, r.division,
      r.source === 'daily' ? 'Daily file (not matched yet)' : 'Statement (matched)', r.loaded ? r.loaded.slice(0, 10) : '',
      r.sourceTable?.id || '', r.sourceTable?.dataLayer?.stage || 'Layer unconfirmed', r.sourceTable?.dataLayer?.detail || 'Layer information unavailable',
      r.match?.status === 'linked' ? 'Source-linked' : 'Needs review', r.match?.reason || 'Connection not verified', r.vin || '', r.fleetId || '', r.duplicateCount || 0].map(esc).join(','))
  }
  return `\ufeff${lines.join('\r\n')}`
}
