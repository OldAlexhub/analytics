import { useEffect, useId, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { Icon } from './Icon'
import type { FreshBrief, FreshStatus } from '../lib/types'
import { dateRangeText, prettyDateTime, timeAgo } from '../lib/format'
import { useToast } from '../lib/stores'
import { STATUS_TEXT } from '../lib/labels'

// ─── Popover: opens below its trigger, closes on outside click or Escape ───

export function Popover({ trigger, children, align = 'left', width, className }: {
  trigger: (state: { open: boolean; toggle: () => void }) => ReactNode
  children: (close: () => void) => ReactNode
  align?: 'left' | 'right'
  width?: number
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])
  return (
    <div ref={ref} style={{ position: 'relative', display: 'inline-flex' }} className={className}>
      {trigger({ open, toggle: () => setOpen((o) => !o) })}
      {open ? (
        <div className="popover" style={{ top: 'calc(100% + 6px)', [align]: 0, width }} role="dialog">
          {children(() => setOpen(false))}
        </div>
      ) : null}
    </div>
  )
}

// ─── Dialog ───

export function Dialog({ title, onClose, children, width = 720, icon }: { title: ReactNode; onClose: () => void; children: ReactNode; width?: number; icon?: string }) {
  const dialog = useRef<HTMLDivElement>(null)
  const previousFocus = useRef(document.activeElement as HTMLElement | null)
  const close = useRef(onClose)
  const titleId = useId()
  useEffect(() => { close.current = onClose }, [onClose])
  useEffect(() => {
    const previous = previousFocus.current
    const focusable = () => Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]') || [])
    if (!dialog.current?.contains(document.activeElement)) (focusable()[0] || dialog.current)?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); close.current() }
      if (e.key === 'Tab') {
        const items = focusable(); const first = items[0]; const last = items[items.length - 1]
        if (!first) { e.preventDefault(); return }
        if (e.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { e.preventDefault(); last.focus() }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('keydown', onKey); previous?.focus() }
  }, [])
  return (
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={dialog} className="dialog" style={{ maxWidth: width }} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <div className="dialog-head">
          {icon ? <Icon name={icon} /> : null}
          <h2 id={titleId}>{title}</h2>
          <span className="spacer" />
          <button className="btn btn-ghost btn-icon btn-sm" onClick={onClose} aria-label="Close"><Icon name="x" /></button>
        </div>
        <div className="dialog-body">{children}</div>
      </div>
    </div>
  )
}

export function Toaster() {
  const text = useToast()
  return text ? <div className="toast" role="status"><Icon name="checkCircle" size={16} />{text}</div> : null
}

// ─── Freshness ───

const STATUS_BADGE: Record<FreshStatus, string> = { fresh: 'good', aging: 'warning', stale: 'critical', unknown: '', untracked: '', historical: '' }
const STATUS_ICON: Record<FreshStatus, string> = { fresh: 'checkCircle', aging: 'clock', stale: 'alert', unknown: 'info', untracked: 'info', historical: 'calendar' }

/** Status always travels with an icon and a word, never color alone. */
export function StatusBadge({ status, label }: { status: FreshStatus; label?: string }) {
  return (
    <span className={`badge ${STATUS_BADGE[status]}`}>
      <Icon name={STATUS_ICON[status]} size={12} stroke={2.2} />
      {label ?? STATUS_TEXT[status]}
    </span>
  )
}

export function FreshLine({ fresh, prefix = 'Updated' }: { fresh: FreshBrief | null | undefined; prefix?: string }) {
  if (fresh?.status === 'historical') return <span className="fresh faint"><Icon name="calendar" size={12} />Historical date range</span>
  if (!fresh) return <span className="fresh faint"><span className="dot unknown" />Freshness not checked yet</span>
  if (!fresh.lastLoad) return <span className="fresh"><span className={`dot ${fresh.status}`} />{fresh.status === 'untracked' ? 'No load time recorded' : 'Not checked yet'}</span>
  return (
    <span className="fresh" title={`${STATUS_TEXT[fresh.status]} · last load ${prettyDateTime(fresh.lastLoad)} · ${fresh.cadence}`}>
      <span className={`dot ${fresh.status}`} aria-hidden="true" />
      {prefix} {timeAgo(fresh.lastLoad)}
      <span className="sr-only">({STATUS_TEXT[fresh.status]})</span>
    </span>
  )
}

export function CoverageText({ fresh }: { fresh: FreshBrief | null | undefined }) {
  if (!fresh?.dataFrom && !fresh?.dataTo) return null
  return <span>covers {dateRangeText(fresh.dataFrom, fresh.dataTo)}</span>
}

/** 60 days of loads as tiny columns: one per day, gray when nothing arrived. */
export function LoadSparkline({ history, days = 60, height = 22 }: { history: { date: string; rows: number }[]; days?: number; height?: number }) {
  const byDay = new Map(history.map((h) => [h.date, h.rows]))
  const today = new Date()
  const cells: { date: string; rows: number }[] = []
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    cells.push({ date: key, rows: byDay.get(key) || 0 })
  }
  const max = Math.max(1, ...cells.map((c) => c.rows))
  return (
    <div className="spark" style={{ height }} role="img" aria-label={`Loads on ${history.length} of the last ${days} days`}>
      {cells.map((c) => (
        <span key={c.date} className={c.rows ? '' : 'zero'} style={{ height: c.rows ? `${Math.max(18, (Math.log10(c.rows + 1) / Math.log10(max + 1)) * 100)}%` : '2px' }} title={`${c.date}: ${c.rows ? `${c.rows.toLocaleString()} rows loaded` : 'no load'}`} />
      ))}
    </div>
  )
}

// ─── Small pieces ───

export function LayerBadge({ layer }: { layer: string | null }) {
  if (!layer) return null
  return <span className={`layer${layer === 'Gold' || layer === 'View' ? ' gold' : ''}`} title={LAYER_HELP[layer] || layer}>{layer === 'View' ? 'Curated' : layer}</span>
}
const LAYER_HELP: Record<string, string> = {
  View: 'Curated view, ready for reporting', Gold: 'Business-ready', Silver: 'Cleaned', Bronze: 'Raw, as loaded', Raw: 'Raw file drop', Staging: 'Staging',
}

export function Skeleton({ height = 16, width = '100%', style }: { height?: number | string; width?: number | string; style?: CSSProperties }) {
  return <div className="skeleton" style={{ height, width, ...style }} />
}

export function Empty({ icon = 'search', title, children }: { icon?: string; title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <div className="icon-tile"><Icon name={icon} size={24} /></div>
      <h3>{title}</h3>
      {children ? <div style={{ maxWidth: 460 }}>{children}</div> : null}
    </div>
  )
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="tile-error">
      <Icon name="alert" size={16} />
      <div style={{ flex: 1 }}>{message}</div>
      {onRetry ? <button className="btn btn-sm" onClick={onRetry}><Icon name="refresh" size={14} />Try again</button> : null}
    </div>
  )
}

export function Spinner({ label }: { label?: string }) {
  return <span className="row muted small"><span className="spinner" />{label}</span>
}
