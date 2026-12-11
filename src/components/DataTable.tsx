import { useState } from 'react'
import type { Cell, ResultColumn, Row } from '../lib/types'
import { formatCell } from '../lib/format'

const isRight = (c: ResultColumn) => c.role === 'measure' || c.kind === 'number'

function compare(a: Cell, b: Cell) {
  if (a === b) return 0
  if (a === null || a === undefined || a === '') return 1
  if (b === null || b === undefined || b === '') return -1
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' })
}

export function DataTable({ columns, rows, maxHeight = 420, onRowClick, flush = false, limit = 1000 }: {
  columns: ResultColumn[]
  rows: Row[]
  maxHeight?: number | string
  onRowClick?: (row: Row) => void
  flush?: boolean
  limit?: number
}) {
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null)
  const sorted = sort ? [...rows].sort((a, b) => {
    const r = compare(a[sort.key], b[sort.key])
    // keep blanks last in both directions
    if (a[sort.key] === null || b[sort.key] === null) return r
    return r * sort.dir
  }) : rows
  const shown = sorted.slice(0, limit)
  const toggle = (key: string) => setSort((s) => (!s || s.key !== key ? { key, dir: -1 } : s.dir === -1 ? { key, dir: 1 } : null))

  if (!rows.length) return <div className="empty" style={{ padding: 28 }}><span className="muted">No rows match.</span></div>

  return (
    <div className={`table-wrap${flush ? ' flush' : ''}`} style={{ maxHeight }}>
      <table className="data">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} className={`sortable${isRight(c) ? ' r' : ''}`} onClick={() => toggle(c.key)} aria-sort={sort?.key === c.key ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'} title="Sort">
                {c.label}
                {sort?.key === c.key ? <span className="arrow">{sort.dir === 1 ? '↑' : '↓'}</span> : null}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {shown.map((row, i) => (
            <tr key={i} className={onRowClick ? 'clickable' : undefined} onClick={onRowClick ? () => onRowClick(row) : undefined}>
              {columns.map((c) => {
                const v = row[c.key]
                const text = formatCell(v, c)
                return <td key={c.key} className={`${isRight(c) ? 'r' : ''}${v === null || v === undefined || v === '' ? ' null' : ''}`} title={text.length > 40 ? text : undefined}>{text}</td>
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
