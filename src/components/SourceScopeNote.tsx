import { Link } from 'react-router'
import { exploreLink } from '../lib/api'
import type { QuerySpec, TableLite, TileType } from '../lib/types'
import { dateRangeText } from '../lib/format'
import { Icon } from './Icon'

export function SourceScopeNote({ table, spec, chart }: { table?: Pick<TableLite, 'historicalWindow' | 'currentSourceId'>; spec?: QuerySpec; chart?: TileType }) {
  const window = table?.historicalWindow
  if (!window) return null
  return <div className="note" style={{ marginBottom: 16 }}><Icon name="calendar" size={18} /><span>This is a historical slice: its definition only includes {dateRangeText(window.from, window.to)} ({window.column}). New loads in the underlying feed fall outside this fixed range. {table.currentSourceId ? <Link className="link" to={spec ? exploreLink({ ...spec, table: table.currentSourceId }, chart) : `/data/${encodeURIComponent(table.currentSourceId)}`}>Open the current source</Link> : null}</span></div>
}
