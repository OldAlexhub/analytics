import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { useApi } from '../lib/api'
import type { Cell, Filter, Report, ReportFilter, Tile as TileDef } from '../lib/types'
import { dateRangeText, prettyDateTime, timeAgo } from '../lib/format'
import { isPinned, remember, togglePin, usePins } from '../lib/prefs'
import { Icon } from '../components/Icon'
import { Tile } from '../components/Tile'
import { DateRangeFilter, SelectFilter } from '../components/Filters'
import { fromToken, resolveDate, NULL_TOKEN } from '../lib/filters'
import { Empty, ErrorNote, Popover, Skeleton, StatusBadge } from '../components/ui'
import { STATUS_TEXT } from '../lib/labels'
import { copyText } from '../lib/download'
import { toast } from '../lib/stores'
import { SourceLayers } from '../components/SourceLayers'

/** Adds the report's filter values to one tile, using the tile's own column for each filter. */
function filtered(tile: TileDef, defs: ReportFilter[], params: URLSearchParams, anchors: Record<string, string | null>) {
  const extra: Filter[] = []
  for (const f of defs) {
    const field = tile.bind?.[f.id]
    if (!field) continue
    if (f.type === 'dateRange') {
      const r = resolveDate(params.get(f.id), anchors[f.id])
      if (r.from || r.to) extra.push({ field, op: 'dateRange', value: [r.from, r.to] })
    } else {
      const values = params.getAll(f.id)
      if (values.length) extra.push({ field, op: 'in', value: values.map(fromToken) })
    }
  }
  return extra.length ? { ...tile.spec, filters: [...(tile.spec.filters || []), ...extra] } : tile.spec
}

export default function ReportPage() {
  const { id = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const report = useApi<Report>(`/reports/${encodeURIComponent(id)}`)
  const [refresh, setRefresh] = useState(0)
  usePins()
  const r = report.data

  useEffect(() => {
    if (!r) return
    document.title = `${r.title} · Compass Analytics`
    remember({ kind: 'report', id: r.id, title: r.title, subtitle: r.category })
  }, [r])

  if (report.error) return <div className="page"><ErrorNote message={report.error} onRetry={report.reload} /></div>
  if (!r) {
    return (
      <div className="page">
        <Skeleton height={34} width={320} />
        <Skeleton height={18} width={520} style={{ marginTop: 10, marginBottom: 24 }} />
        <div className="grid-12">{[0, 1, 2, 3].map((i) => <Skeleton key={i} height={110} style={{ gridColumn: 'span 3', borderRadius: 14 }} />)}<Skeleton height={300} style={{ gridColumn: 'span 12', borderRadius: 14 }} /></div>
      </div>
    )
  }

  const defs = r.filters || []
  // Date presets count back from the newest data in the filter's own table.
  const anchors: Record<string, string | null> = {}
  for (const f of defs) anchors[f.id] = r.freshness.sources.find((s) => s.id === f.table)?.dataTo ?? null
  const setFilter = (fid: string, values: string[] | string | null) => {
    const next = new URLSearchParams(params)
    next.delete(fid)
    if (Array.isArray(values)) values.forEach((v) => next.append(fid, v))
    else if (values) next.set(fid, values)
    setParams(next, { replace: true })
  }
  const activeCount = defs.filter((f) => params.getAll(f.id).length).length
  const pinned = isPinned('report', r.id)
  const fresh = r.freshness
  const multi = fresh.sources.length > 1

  // Clicking a bar filters the report when that chart is split by a filter's column.
  const pickFor = (tile: TileDef) => {
    const group = tile.spec.groupBy?.[0]
    if (!group || group.bucket || tile.spec.groupBy!.length > 1) return undefined
    const f = defs.find((d) => d.type === 'select' && tile.bind?.[d.id] === group.field)
    if (!f) return undefined
    return {
      hint: `Click a bar to filter by ${f.label.toLowerCase()}`,
      pick: (value: Cell) => {
        const token = value === null || value === '' ? NULL_TOKEN : String(value)
        const current = params.getAll(f.id)
        setFilter(f.id, current.includes(token) ? current.filter((v) => v !== token) : [...current, token])
      },
    }
  }

  return (
    <div className="page">
      <div className="crumbs"><Link to="/reports">Reports</Link><Icon name="chevronRight" size={12} /><Link to={`/reports?category=${r.category}`}>{r.category}</Link></div>
      <div className="page-head" style={{ marginBottom: 14 }}>
        <div style={{ flex: 1, minWidth: 280 }}>
          <h1>{r.title}</h1>
          <p>{r.description}</p>
        </div>
        <div className="row">
          <button className="btn" onClick={async () => toast(await copyText(window.location.href) ? 'Report link and filters copied' : 'Could not copy. Copy the address from your browser.')}><Icon name="link" size={16} />Share view</button>
          <button className="btn" onClick={() => window.print()}><Icon name="download" size={16} />Print / PDF</button>
          <button className={`btn${pinned ? ' on' : ''}`} onClick={() => togglePin({ kind: 'report', id: r.id, title: r.title, subtitle: r.category })}><Icon name="pin" size={16} />{pinned ? 'Pinned' : 'Pin'}</button>
          <button className="btn" onClick={() => { setRefresh(Date.now()); report.reload() }} title="Fetch the latest numbers"><Icon name="refresh" size={16} />Refresh</button>
        </div>
      </div>

      {r.note ? <div className="note" style={{ marginBottom: 16 }}><Icon name="info" size={18} /><span>{r.note}</span></div> : null}
      {r.partial ? <div className="note warn" style={{ marginBottom: 16 }}><Icon name="alert" size={18} /><span>{r.readyTileCount} of {r.tiles.length} charts are ready. Some sources or fields are unavailable; affected charts are identified below.</span></div> : null}
      <div className="fresh-banner">
        <StatusBadge status={fresh.status} />
        {fresh.lastUpdated ? (
          <span>Data last updated <b title={prettyDateTime(fresh.lastUpdated)}>{timeAgo(fresh.lastUpdated)}</b> ({prettyDateTime(fresh.lastUpdated)})</span>
        ) : <span>Load times are not recorded for this data</span>}
        {!multi && fresh.sources[0]?.cadence ? <span>· Loads: {fresh.sources[0].cadence.toLowerCase()}</span> : null}
        {!multi && fresh.sources[0]?.dataFrom ? <span>· Covers {dateRangeText(fresh.sources[0].dataFrom, fresh.sources[0].dataTo)}</span> : null}
        <span className="spacer" />
        <Popover align="right" width={420} trigger={({ toggle }) => (
          <button className="btn btn-ghost btn-sm" onClick={toggle}><Icon name="database" size={14} />{fresh.sources.length} source{fresh.sources.length === 1 ? '' : 's'}</button>
        )}>
          {() => (
            <div>
              <div className="menu-label">Where these numbers come from</div>
              {fresh.sources.map((s) => (
                <Link key={s.id} to={`/data/${encodeURIComponent(s.id)}`} className="menu-item" style={{ alignItems: 'flex-start' }}>
                  <span className={`dot ${s.status || 'unknown'}`} style={{ marginTop: 6 }} />
                  <span style={{ minWidth: 0 }}>
                    <span style={{ fontWeight: 600, display: 'block' }}>{s.label}</span>
                    <span className="faint small" style={{ display: 'block' }}>
                      {s.lastLoad ? `Updated ${timeAgo(s.lastLoad)}` : STATUS_TEXT[s.status || 'unknown']}{s.cadence ? ` · ${s.cadence.toLowerCase()}` : ''}{s.dataFrom ? ` · covers ${dateRangeText(s.dataFrom, s.dataTo)}` : ''}
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          )}
        </Popover>
      </div>

      <SourceLayers sources={fresh.sources} />
      {defs.length ? (
        <div className="filterbar">
          {defs.map((f) => f.type === 'dateRange'
            ? <DateRangeFilter key={f.id} label={f.label} value={params.get(f.id)} anchor={anchors[f.id]} onChange={(v) => setFilter(f.id, v)} />
            : <SelectFilter key={f.id} label={f.label} table={f.table} column={f.column} values={params.getAll(f.id)} onChange={(v) => setFilter(f.id, v)} />)}
          {activeCount ? <button className="btn btn-ghost btn-sm" onClick={() => setParams({}, { replace: true })}><Icon name="x" size={14} />Clear filters</button> : null}
        </div>
      ) : null}

      {!r.available ? (
        <Empty icon="alert" title="The data for this report is not in the warehouse">It needs {r.missing?.join(', ') || 'tables'} that could not be found. They may have been renamed or not loaded yet.</Empty>
      ) : (
        <div className="grid-12">
          {r.tiles.map((tile) => {
            const pick = pickFor(tile)
            return (
              <Tile
                key={tile.id}
                id={`${r.id}:${tile.id}`}
                className={`span-${tile.size}`}
                title={tile.title}
                type={tile.type}
                spec={tile.error ? null : filtered(tile, defs, params, anchors)}
                error={tile.error}
                onPick={pick?.pick}
                pickHint={pick?.hint}
                refresh={refresh}
              />
            )
          })}
        </div>
      )}
    </div>
  )
}
