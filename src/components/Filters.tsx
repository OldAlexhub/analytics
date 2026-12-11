import { useState } from 'react'
import { useApi } from '../lib/api'
import { dateRangeText, formatNumber, prettyDate } from '../lib/format'
import { DATE_PRESETS, NULL_TOKEN, resolveDate } from '../lib/filters'
import type { Cell } from '../lib/types'
import { Icon } from './Icon'
import { Popover, Spinner } from './ui'

export function DateRangeFilter({ label, value, anchor, onChange }: { label: string; value: string | null; anchor: string | null; onChange: (v: string | null) => void }) {
  const current = resolveDate(value, anchor)
  const isSet = Boolean(value && value !== 'all')
  const [from, setFrom] = useState(current.from || '')
  const [to, setTo] = useState(current.to || '')
  return (
    <Popover width={280} trigger={({ toggle }) => (
      <button className={`filter-btn${isSet ? ' set' : ''}`} onClick={toggle}>
        <Icon name="calendar" size={15} />
        <span>{label}:</span>
        <b>{current.label}</b>
        <Icon name="chevronDown" size={14} />
      </button>
    )}>
      {(close) => (
        <div>
          {anchor ? <div className="menu-label">Counting back from the newest data, {prettyDate(anchor)}</div> : null}
          {DATE_PRESETS.map((p) => {
            const on = (value || 'all') === p.id
            const r = resolveDate(p.id, anchor)
            return (
              <button key={p.id} className="menu-item" onClick={() => { onChange(p.id === 'all' ? null : p.id); close() }}>
                <span style={{ width: 16, display: 'inline-flex' }}>{on ? <Icon name="check" size={16} stroke={2.6} /> : null}</span>
                <span style={{ fontWeight: on ? 600 : 400 }}>{p.label}</span>
                {r.from ? <span className="faint tiny" style={{ marginLeft: 'auto' }}>{dateRangeText(r.from, r.to)}</span> : null}
              </button>
            )
          })}
          <div className="menu-sep" />
          <div style={{ padding: '6px 8px 8px' }}>
            <div className="menu-label" style={{ padding: '0 0 6px' }}>Custom range</div>
            <div className="row">
              <input type="date" className="input input-sm" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From" />
              <input type="date" className="input input-sm" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To" />
            </div>
            <button className="btn btn-sm btn-primary" style={{ width: '100%', marginTop: 8 }} disabled={!from && !to} onClick={() => { onChange(`${from}..${to}`); close() }}>Apply</button>
          </div>
        </div>
      )}
    </Popover>
  )
}

// ─── Pick values from a column ───

const show = (v: Cell) => (v === null || v === '' ? 'Not set' : String(v))

export function SelectFilter({ label, table, column, values, onChange }: { label: string; table: string; column: string; values: string[]; onChange: (v: string[]) => void }) {
  return (
    <Popover width={320} trigger={({ toggle }) => (
      <button className={`filter-btn${values.length ? ' set' : ''}`} onClick={toggle}>
        <Icon name="filter" size={14} />
        <span>{label}:</span>
        <b>{values.length === 0 ? 'All' : values.length === 1 ? (values[0] === NULL_TOKEN ? 'Not set' : values[0]) : `${values.length} selected`}</b>
        <Icon name="chevronDown" size={14} />
      </button>
    )}>
      {() => <ValuePicker table={table} column={column} values={values} onChange={onChange} />}
    </Popover>
  )
}

function ValuePicker({ table, column, values, onChange }: { table: string; column: string; values: string[]; onChange: (v: string[]) => void }) {
  const [q, setQ] = useState('')
  const options = useApi<{ values: { value: Cell; count: number }[] }>(`/tables/${encodeURIComponent(table)}/values?column=${encodeURIComponent(column)}`, { maxAgeMs: 10 * 60_000 })
  const list = (options.data?.values || []).filter((o) => !q || show(o.value).toLowerCase().includes(q.toLowerCase()))
  const token = (v: Cell) => (v === null || v === '' ? NULL_TOKEN : String(v))
  const toggle = (v: Cell) => {
    const t = token(v)
    onChange(values.includes(t) ? values.filter((x) => x !== t) : [...values, t])
  }
  return (
    <div>
      <div className="input-icon">
        <Icon name="search" size={15} />
        <input className="input input-sm" autoFocus placeholder="Find a value" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="option-list">
        {options.loading && !options.data ? <div style={{ padding: 12 }}><Spinner label="Loading values…" /></div> : null}
        {options.error ? <div className="muted small" style={{ padding: 10 }}>{options.error}</div> : null}
        {list.map((o) => (
          <label key={token(o.value)} className="option">
            <input type="checkbox" checked={values.includes(token(o.value))} onChange={() => toggle(o.value)} />
            <span className={o.value === null ? 'faint' : undefined}>{show(o.value)}</span>
            <span className="count">{formatNumber(o.count)}</span>
          </label>
        ))}
        {options.data && !list.length ? <div className="muted small" style={{ padding: 10 }}>No values match.</div> : null}
      </div>
      <div className="row" style={{ paddingTop: 8, borderTop: '1px solid var(--line)', marginTop: 6 }}>
        <span className="faint tiny">{values.length ? `${values.length} selected` : 'Showing everything'}</span>
        <span className="spacer" />
        <button className="btn btn-ghost btn-sm" disabled={!values.length} onClick={() => onChange([])}>Clear</button>
      </div>
    </div>
  )
}

